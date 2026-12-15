import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkRateLimit, rateLimitedBody } from "../_shared/rateLimit.ts";
import { memberShareOf } from "../_shared/auth.ts";
import { parseReport, needsModelPass, type ParsedReport, type ReportPart } from "../_shared/fieldReport.ts";

/**
 * worker-send-report — one report from site, however many parts it carries.
 *
 * Replaces the "pick exactly one of four" flow. A worker writes, speaks or
 * photographs what happened and ticks only what applies; this endpoint reads
 * the rest and writes every row it implies in one go, all linked to one
 * `field_reports` row so the builder gets ONE card with one action per part.
 *
 * Voice is transcribed here rather than stored raw. Storing the audio meant
 * the builder received a sound file with no text and no translation — the one
 * thing a Polish voice note must not be.
 *
 * Nothing here is irreversible: hours and purchases arrive unapproved and wait
 * for the builder. A misreading costs a correction, never money.
 *
 * verify_jwt = false, like its worker siblings: the token in the link is the
 * gate, not a JWT. That is exactly why the rate limit passes trustJwt = false
 * — on an unverified endpoint any caller can mint a fresh `sub` per request,
 * so an authenticated tier would be a tier anyone could grant themselves.
 * The cap therefore keys on IP for everyone.
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const RATE_LIMIT_SCOPE = "worker-send-report";
/** Photos in one report: the sheet suggests one and lets him add a few; the server takes no more. */
const MAX_PHOTOS = 5;
// One tier in practice: with trustJwt = false every caller counts as anon.
const RATE_LIMIT_TIERS = { anon: 120, authenticated: 120 };

const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:5002",
  "http://localhost:3000",
  "https://app.renofine.com",
  "https://renofine.com",
];

// Statuses a worker report may move. A decision the PM already made
// ('completed', 'awaiting_review', 'cancelled') is never undone from the field.
const TRANSITIONABLE_STATUSES = new Set(["planned", "to_do", "waiting", "in_progress"]);

const TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";
const PARSE_MODEL = "gpt-4o-mini";

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function jsonResponse(data: unknown, status: number, req: Request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

/** Speech to text. Empty string on any failure — the report still goes through. */
async function transcribe(audio: File, language: string | null): Promise<string> {
  if (!OPENAI_API_KEY) return "";
  try {
    const form = new FormData();
    form.append("model", TRANSCRIBE_MODEL);
    form.append("file", audio, audio.name || "voice.webm");
    form.append("response_format", "json");
    if (language) form.append("language", language);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: form,
    });
    if (!res.ok) {
      console.error("Transcription failed:", res.status, await res.text());
      return "";
    }
    const data = await res.json();
    return typeof data?.text === "string" ? data.text.trim() : "";
  } catch (err) {
    console.error("Transcription error:", err);
    return "";
  }
}

/**
 * The one model call, made only when the text plainly carries more than the
 * regex found. Returns null on anything unexpected — the regex result stands.
 */
async function modelParse(text: string): Promise<ReportPart[] | null> {
  if (!OPENAI_API_KEY) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: PARSE_MODEL,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You read a construction worker\'s message, in any language, and list only the parts that are clearly there. ' +
              'Reply as JSON: {"parts":[{"kind":"hours"|"progress"|"purchase","value":number,"name":string}]}. ' +
              'hours = hours worked (multiply by crew size if stated). progress = percent complete 0-100. ' +
              'purchase = material asked for, value is the quantity, name is the product. ' +
              'Omit anything you are not sure about. Never invent numbers. Reply {"parts":[]} if nothing is clear.',
          },
          { role: "user", content: text.slice(0, 800) },
        ],
      }),
    });
    if (!res.ok) {
      console.error("Parse model failed:", res.status);
      return null;
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content;
    if (typeof raw !== "string") return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.parts)) return null;

    const out: ReportPart[] = [];
    for (const p of parsed.parts) {
      const kind = p?.kind;
      const value = typeof p?.value === "number" ? p.value : null;
      if (kind === "hours" && value != null && value > 0 && value <= 24) {
        out.push({ kind: "hours", value, reason: "read from the message" });
      } else if (kind === "progress" && value != null && value >= 0 && value <= 100) {
        out.push({ kind: "progress", value, reason: "read from the message" });
      } else if (kind === "purchase" && typeof p?.name === "string" && p.name.trim()) {
        out.push({
          kind: "purchase",
          value: value != null && value > 0 ? value : undefined,
          name: String(p.name).slice(0, 200).trim(),
          reason: "read from the message",
        });
      }
    }
    return out;
  } catch (err) {
    console.error("Parse model error:", err);
    return null;
  }
}

function numOrNull(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * What the worker asked to be ordered.
 *
 * `purchaseItems` is a JSON list — several things can be needed in one breath.
 * The single `purchaseName` form is still read so a page loaded before this
 * shipped (the worker view is a link people keep open on site all day) does
 * not silently lose its order.
 */
const MAX_PURCHASE_ITEMS = 20;

function readPurchases(form: FormData): Array<{ quantity: number | null; name: string }> {
  const raw = form.get("purchaseItems");
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((it) => ({
            quantity: numOrNull(it?.quantity),
            name: String(it?.name ?? "").slice(0, 200).trim(),
          }))
          .filter((it) => it.name.length > 0)
          .slice(0, MAX_PURCHASE_ITEMS);
      }
    } catch (e) {
      console.error("purchaseItems parse error:", e);
    }
  }
  const legacy = form.get("purchaseName");
  if (legacy) {
    const name = String(legacy).slice(0, 200).trim();
    if (name) return [{ quantity: numOrNull(form.get("purchaseQuantity")), name }];
  }
  return [];
}

interface PurchaseAuthor {
  projectId: string;
  authorProfileId: string;
  tokenId: string | null;
}

/**
 * Several things needed on the same day are ONE request with several lines,
 * not several requests. That is how the builder actually orders, and it keeps
 * one errand from filling the inbox with three cards.
 */
async function requestPurchase(
  sb: SupabaseClient,
  author: PurchaseAuthor,
  reportId: string,
  taskId: string | null,
  purchaseParts: ReportPart[],
): Promise<boolean> {
  if (purchaseParts.length === 0) return true;
  const { data: po, error: poError } = await sb
    .from("purchase_orders")
    .insert({
      project_id: author.projectId,
      status: "requested",
      total: 0,
      source: "manual",
      created_by_user_id: author.authorProfileId,
      notes: [...new Set(purchaseParts.map((p) => p.reason))].join("; "),
    })
    .select("id")
    .single();
  if (poError || !po) {
    console.error("PO insert error:", poError);
    return false;
  }
  const { error: matError } = await sb.from("materials").insert(
    purchaseParts.map((p) => ({
      project_id: author.projectId,
      purchase_order_id: po.id,
      task_id: taskId,
      name: p.name,
      quantity: p.value ?? 1,
      // No unit unless the worker said one. "5 st × worków fugi" invents
      // a Swedish word inside a Polish sentence; "5 × worków fugi" does not.
      unit: null,
      status: "submitted",
      created_by_user_id: author.authorProfileId,
      submitted_by_worker_token_id: author.tokenId,
      exclude_from_budget: false,
      report_id: reportId,
    }))
  );
  if (matError) {
    console.error("Material insert error:", matError);
    // The PO must not survive without its lines — materials_po_invariant_check.
    await sb.from("purchase_orders").delete().eq("id", po.id);
    return false;
  }
  return true;
}

/**
 * The worker's yes to a suggestion on the receipt, attached to the report it
 * came from. Only the report's own author may confirm it, and a task must be
 * one the author is assigned to.
 */
async function confirmSuggestion(
  sb: SupabaseClient,
  req: Request,
  author: PurchaseAuthor & { assignedTaskIds: string[] | null; canCreatePurchases: boolean },
  reportId: string,
  confirm: { purchases: Array<{ quantity: number | null; name: string }>; doneTaskId: string | null },
): Promise<Response> {
  let reportQuery = sb
    .from("field_reports")
    .select("id, task_id, retracted_at")
    .eq("id", reportId)
    .eq("project_id", author.projectId);
  reportQuery = author.tokenId
    ? reportQuery.eq("worker_token_id", author.tokenId)
    : reportQuery.is("worker_token_id", null);
  const { data: report } = await reportQuery.maybeSingle();
  if (!report || report.retracted_at) return jsonResponse({ error: "Report not found" }, 404, req);
  if (!author.tokenId) {
    const { data: own } = await sb
      .from("comments")
      .select("id")
      .eq("report_id", reportId)
      .eq("created_by_user_id", author.authorProfileId)
      .maybeSingle();
    if (!own) return jsonResponse({ error: "Report not found" }, 404, req);
  }

  let taskStatus: string | null = null;
  const doneTaskId = confirm.doneTaskId;
  if (doneTaskId) {
    if (author.assignedTaskIds !== null && !author.assignedTaskIds.includes(doneTaskId)) {
      return jsonResponse({ error: "Task not assigned" }, 403, req);
    }
    const { data: taskRow } = await sb
      .from("tasks")
      .select("status, progress, project_id")
      .eq("id", doneTaskId)
      .single();
    if (!taskRow || taskRow.project_id !== author.projectId) {
      return jsonResponse({ error: "Task not found" }, 404, req);
    }
    const update: Record<string, unknown> = { progress: 100, updated_at: new Date().toISOString() };
    if (TRANSITIONABLE_STATUSES.has(taskRow.status)) {
      update.status = "awaiting_review";
      taskStatus = "awaiting_review";
    }
    const { error: taskError } = await sb.from("tasks").update(update).eq("id", doneTaskId);
    if (taskError) {
      console.error("Task update error:", taskError);
      return jsonResponse({ error: "Failed to update task" }, 500, req);
    }
    // The report and its words now belong to the task, as if it had been
    // chosen before sending — so Undo and the builder's inbox read it right.
    await sb
      .from("field_reports")
      .update({
        task_id: doneTaskId,
        task_prev_status: update.status ? taskRow.status : null,
        task_prev_progress: taskRow.progress,
      })
      .eq("id", reportId);
    await sb
      .from("comments")
      .update({ intent: "klart", task_id: doneTaskId, entity_type: "task", entity_id: doneTaskId })
      .eq("report_id", reportId)
      .is("parent_comment_id", null);
  }

  if (confirm.purchases.length > 0) {
    if (!author.canCreatePurchases) return jsonResponse({ error: "Purchases not allowed" }, 403, req);
    const ok = await requestPurchase(
      sb,
      author,
      reportId,
      doneTaskId ?? report.task_id,
      confirm.purchases.map((p) => ({
        kind: "purchase" as const,
        name: p.name,
        value: p.quantity ?? 1,
        reason: "confirmed by the worker on the receipt",
      })),
    );
    if (!ok) return jsonResponse({ error: "Failed to request purchase" }, 500, req);
  }

  return jsonResponse({ success: true, reportId, taskStatus }, 200, req);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  try {
    const rl = await checkRateLimit(req, RATE_LIMIT_SCOPE, RATE_LIMIT_TIERS, false);
    if (!rl.allowed) return jsonResponse(rateLimitedBody({ parts: [] }), 429, req);

    const form = await req.formData();
    const token = String(form.get("token") ?? "");
    const projectIdInput = String(form.get("projectId") ?? "");
    // The owner of a 2–5 person firm stands on the site too, and used to get a
    // WORSE tool than their own worker: an eight-tap dialog instead of two taps
    // and a sentence. Either a link token or a signed-in user may report here.
    if (!token && !projectIdInput) {
      return jsonResponse({ error: "Token or projectId is required" }, 400, req);
    }

    let text = String(form.get("text") ?? "").trim();
    const rawTaskId = (form.get("taskId") as string) || null;
    // Up to MAX_PHOTOS photos, each under the field "photo" (one report, one line in the thread).
    const photoFiles = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_PHOTOS);
    const voiceFile = form.get("voice") as File | null;
    // Sent from "Fråga": a question owes an answer whether or not it has a question mark (beslut 18 nov § 9).
    const asked = String(form.get("ask") ?? "") === "true";

    // What the worker ticked. Always believed — a person who ticked "Klart"
    // said so, and no parser gets to disagree.
    const explicit = {
      done: String(form.get("done") ?? "") === "true",
      progress: numOrNull(form.get("progress")),
      hours: numOrNull(form.get("hours")),
      purchases: readPurchases(form),
    };

    // The worker answering the receipt: "yes, order that" or "this task is
    // the one that is done". It adds to a report already sent, never a new one.
    const confirmReportId = (form.get("confirmReportId") as string) || null;

    if (
      !confirmReportId &&
      !text && photoFiles.length === 0 && !voiceFile && !explicit.done &&
      explicit.progress == null && explicit.hours == null && explicit.purchases.length === 0
    ) {
      return jsonResponse({ error: "Nothing to send" }, 400, req);
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    /**
     * Who is reporting.
     *
     * `tokenId` set  => a link worker: hours are attributed to the token, and
     *                   they wait for the builder's yes.
     * `tokenId` null => a signed-in member: hours are attributed to their
     *                   profile (which is what payroll export reads), and the
     *                   project owner does not queue up to approve themselves.
     */
    interface Author {
      tokenId: string | null;
      projectId: string;
      assignedTaskIds: string[] | null;   // null = every task in the project
      authorProfileId: string;
      displayName: string;
      language: string | null;
      canCreatePurchases: boolean;
      isProjectOwner: boolean;
    }
    let author: Author;

    if (token) {
      const { data: tokenRecord } = await sb
        .from("worker_access_tokens")
        .select("id, project_id, assigned_task_ids, created_by_user_id, worker_name, worker_language, can_create_purchases")
        .eq("token", token)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString())
        .single();
      if (!tokenRecord) return jsonResponse({ error: "Invalid or expired token" }, 403, req);
      author = {
        tokenId: tokenRecord.id,
        projectId: tokenRecord.project_id,
        assignedTaskIds: tokenRecord.assigned_task_ids || [],
        authorProfileId: tokenRecord.created_by_user_id,
        displayName: `${tokenRecord.worker_name} (worker)`,
        language: tokenRecord.worker_language,
        canCreatePurchases: tokenRecord.can_create_purchases !== false,
        isProjectOwner: false,
      };
    } else {
      // verify_jwt = false on this function, so the platform has NOT checked the
      // signature: `sub` may not be believed. Ask the auth server instead.
      const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      if (!bearer) return jsonResponse({ error: "Not signed in" }, 401, req);
      const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { Authorization: `Bearer ${bearer}`, apikey: SUPABASE_ANON_KEY },
      });
      if (!userRes.ok) return jsonResponse({ error: "Not signed in" }, 401, req);
      const authUser = await userRes.json();
      if (!authUser?.id) return jsonResponse({ error: "Not signed in" }, 401, req);
      // A guest through a plan link is an anonymous user: they may look at the drawing, never report.
      if (authUser.is_anonymous === true) return jsonResponse({ error: "Sign in required" }, 401, req);

      const { data: profile, error: profileErr } = await sb
        .from("profiles")
        .select("id, name, language_preference")
        .eq("user_id", authUser.id)
        .single();
      // A signed-in user with no profile row is a different failure from a bad
      // token, and saying "Not signed in" for both hid a wrong column name
      // behind an auth error.
      if (profileErr) {
        console.error("Profile lookup failed:", profileErr);
        return jsonResponse({ error: "Profile lookup failed" }, 500, req);
      }
      if (!profile) return jsonResponse({ error: "No profile for this account" }, 403, req);

      // Access is re-checked here, never taken from the client.
      const { data: project } = await sb
        .from("projects")
        .select("id, owner_id")
        .eq("id", projectIdInput)
        .single();
      if (!project) return jsonResponse({ error: "Project not found" }, 404, req);

      const isOwner = project.owner_id === profile.id;
      // A share from a plan link (plan_link_id set) is not membership: memberShareOf skips it.
      const share = isOwner ? null : await memberShareOf(profile.id, project.id);
      if (!isOwner && !share) return jsonResponse({ error: "No access to project" }, 403, req);

      author = {
        tokenId: null,
        projectId: project.id,
        assignedTaskIds: null,
        authorProfileId: profile.id,
        displayName: profile.name || "Okänd",
        language: profile.language_preference ?? null,
        canCreatePurchases:
          isOwner || share?.role_type === "co_owner" || share?.can_create_purchase_requests === true,
        isProjectOwner: isOwner,
      };
    }

    if (confirmReportId) {
      return await confirmSuggestion(sb, req, author, confirmReportId, {
        purchases: explicit.purchases,
        doneTaskId: explicit.done ? rawTaskId : null,
      });
    }

    const assignedIds: string[] = author.assignedTaskIds ?? [];
    let taskId: string | null = author.assignedTaskIds === null
      ? (rawTaskId || null)                       // a member may report on any task
      : (rawTaskId && assignedIds.includes(rawTaskId) ? rawTaskId : null);
    // With exactly one assignment there is nothing to choose, so the report
    // belongs to it. Without this a report lands on the project and moves nothing.
    if (!taskId && assignedIds.length === 1) taskId = assignedIds[0];

    // ---- Voice becomes text, and goes through the same reading as typing ----
    let voiceUrl: string | null = null;
    if (voiceFile) {
      const ext = (voiceFile.name?.split(".").pop() || "webm").toLowerCase();
      const path = `projects/${author.projectId}/voice/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await sb.storage
        .from("project-files")
        .upload(path, new Uint8Array(await voiceFile.arrayBuffer()), {
          contentType: voiceFile.type || "audio/webm",
          upsert: false,
        });
      if (upErr) console.error("Voice upload error:", upErr);
      else voiceUrl = path;

      if (!text) {
        text = await transcribe(voiceFile, author.language || null);
      }
    }

    // ---- Read the report ----
    let parsed: ParsedReport = parseReport(text, explicit);
    if (needsModelPass(text, parsed)) {
      const extra = await modelParse(text);
      if (extra && extra.length > 0) {
        // Purchases come from ONE source per report. The model read the whole
        // message; the regex only reads clause by clause, so where they overlap
        // the model wins outright — merging them listed "5 säckar fog" and
        // "fog ×5" as two errands. What the worker TICKED always survives:
        // that is their own hand, not a reading of it.
        const ticked = parsed.parts.filter(
          (p) => p.kind === "purchase" && p.reason === "ticked by the worker"
        );
        const modelBuys = extra.filter((p) => p.kind === "purchase");
        const replaceBuys = ticked.length === 0 && modelBuys.length > 0;

        const kinds = new Set(parsed.parts.map((p) => p.kind));
        const merged = replaceBuys
          ? parsed.parts.filter((p) => p.kind !== "purchase")
          : [...parsed.parts];

        for (const p of extra) {
          if (p.kind === "purchase") {
            // Never a second opinion on top of the worker's own list.
            if (ticked.length > 0) continue;
            merged.push(p);
            continue;
          }
          if (!kinds.has(p.kind)) {
            merged.push(p);
            kinds.add(p.kind);
          }
        }
        parsed = { parts: merged, source: "model" };
      }
    }

    // A purchase is only ever created when the worker is allowed to ask for one.
    if (author.canCreatePurchases === false) {
      parsed = { ...parsed, parts: parsed.parts.filter((p) => p.kind !== "purchase") };
    }

    // Only what the worker ticked costs money. A purchase read out of free
    // text is offered back on the receipt: "förlåt, 2 säckar lim, inte 3" was
    // read as a second order and the firm got 5 sacks (nattprov 3 nov).
    // "Klart" in the text with no task finishes nothing; the receipt asks
    // which task, instead of filing a completion that belongs to no work.
    const isTicked = (p: ReportPart) => p.reason === "ticked by the worker";
    parsed = {
      ...parsed,
      parts: parsed.parts.map((p) =>
        (p.kind === "purchase" && !isTicked(p)) || (p.kind === "done" && !isTicked(p) && !taskId)
          ? { ...p, suggested: true }
          : p
      ),
    };

    const part = (kind: string) => parsed.parts.find((p) => p.kind === kind && !p.suggested);

    // ---- The report row everything else hangs on ----
    const { data: report, error: reportError } = await sb
      .from("field_reports")
      .insert({
        project_id: author.projectId,
        worker_token_id: author.tokenId,
        task_id: taskId,
        raw_text: text || null,
        voice_url: voiceUrl,
        parsed,
      })
      .select("id")
      .single();

    if (reportError || !report) {
      console.error("Field report insert error:", reportError);
      return jsonResponse({ error: "Failed to save report" }, 500, req);
    }
    const reportId = report.id;

    // ---- Photo ----
    const photoRows: { id: string; url: string; caption: string | null }[] = [];
    for (const photoFile of photoFiles) {
      const ext = (photoFile.name?.split(".").pop() || "jpg").toLowerCase();
      const path = `projects/${author.projectId}/${taskId ? "task" : "project"}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await sb.storage
        .from("project-files")
        .upload(path, new Uint8Array(await photoFile.arrayBuffer()), {
          contentType: photoFile.type || "image/jpeg",
          upsert: false,
        });
      if (upErr) {
        console.error("Photo upload error:", upErr);
        continue;
      }
      const { data: inserted, error: photoErr } = await sb
        .from("photos")
        .insert({
          url: path,
          linked_to_type: taskId ? "task" : "project",
          linked_to_id: taskId || author.projectId,
          uploaded_by_user_id: author.authorProfileId,
          caption: author.displayName,
          // Only a completion claim documents finished work. Anything else is
          // context for what is being said, never proof the job is done.
          kind: part("done") ? "after" : "during",
          source: "worker",
          mime_type: photoFile.type || "image/jpeg",
        })
        .select("id, url, caption")
        .single();
      if (photoErr) console.error("Photo insert error:", photoErr);
      else photoRows.push(inserted);
    }
    const photoRow = photoRows[0] ?? null;

    // ---- The words, as a comment ----
    const questionPart = asked || !!part("question");
    const intent = questionPart ? "fraga" : part("done") ? "klart" : part("purchase") ? "behover" : "info";
    const content = text || (voiceUrl ? "🎤" : photoRow ? "📷" : "");

    const { data: comment, error: commentError } = await sb
      .from("comments")
      .insert({
        content,
        entity_type: taskId ? "task" : "project",
        entity_id: taskId || author.projectId,
        task_id: taskId,
        project_id: author.projectId,
        created_by_user_id: author.authorProfileId,
        author_display_name: author.displayName,
        intent,
        // Only a question is owed an answer; everything else arrives settled.
        is_resolved: !questionPart,
        // The field talks to the BUILDER, not to the builder's customer.
        visible_to_client: false,
        report_id: reportId,
        images: photoRows.length ? photoRows.map((r) => ({ id: r.id, url: r.url, caption: r.caption })) : undefined,
      })
      .select("id")
      .single();

    if (commentError) console.error("Comment insert error:", commentError);

    // ---- Hours: unapproved, waiting for the builder, like a purchase ----
    const hoursPart = part("hours");
    if (hoursPart?.value) {
      const { error: timeError } = await sb.from("time_entries").insert({
        project_id: author.projectId,
        task_id: taskId,
        // A link worker IS their token — crediting the owner would put the
        // worker's day on the owner's name. A signed-in member is credited to
        // their profile, which is what the payroll export reads.
        user_id: author.tokenId ? null : author.authorProfileId,
        worker_token_id: author.tokenId,
        date: new Date().toISOString().slice(0, 10),
        hours: hoursPart.value,
        description: hoursPart.reason,
        // Nobody queues up to approve themselves.
        approved: author.isProjectOwner,
        report_id: reportId,
      });
      if (timeError) console.error("Time entry insert error:", timeError);
    }

    // ---- Purchase: request PO + material, same invariant as everywhere ----
    // Several things needed on the same day are ONE request with several
    // lines, not several requests. That is how the builder actually orders,
    // and it keeps one errand from filling the inbox with three cards.
    const purchaseParts = parsed.parts.filter((p) => p.kind === "purchase" && p.name && !p.suggested);
    await requestPurchase(sb, author, reportId, taskId, purchaseParts);

    // ---- Progress and status ----
    let taskStatus: string | null = null;
    if (taskId) {
      const progressPart = part("progress");
      const donePart = part("done");
      const update: Record<string, unknown> = {};
      if (progressPart?.value != null) update.progress = progressPart.value;
      // "Klart", or 100 %, hands the work off for review — the same signal a
      // completion photo has always sent.
      const handsOff = !!donePart || (progressPart?.value ?? 0) >= 100;
      if (handsOff) update.progress = 100;

      if (Object.keys(update).length > 0) {
        const { data: taskRow } = await sb
          .from("tasks")
          .select("status, progress")
          .eq("id", taskId)
          .single();
        if (handsOff && taskRow && TRANSITIONABLE_STATUSES.has(taskRow.status)) {
          update.status = "awaiting_review";
          taskStatus = "awaiting_review";
        }
        update.updated_at = new Date().toISOString();
        const { error: taskError } = await sb.from("tasks").update(update).eq("id", taskId);
        if (taskError) {
          console.error("Task update error:", taskError);
        } else if (taskRow) {
          // Remember what we overwrote — Undo has ten seconds to put it back,
          // and a status it has to guess is a status it will get wrong.
          await sb
            .from("field_reports")
            .update({
              task_prev_status: update.status ? taskRow.status : null,
              task_prev_progress: update.progress != null ? taskRow.progress : null,
            })
            .eq("id", reportId);
        }
      }
    }

    // The receipt the worker sees: what we understood, in their own words'
    // order. They can change it; nothing that costs money has happened yet.
    return jsonResponse(
      {
        success: true,
        reportId,
        commentId: comment?.id ?? null,
        text,
        // What happened, and apart from it what is only offered. A receipt
        // that cannot tell them apart would say "Skickat: 2 × lim" for an
        // order that was never placed.
        parts: parsed.parts.filter((p) => !p.suggested),
        suggestions: parsed.parts.filter((p) => p.suggested),
        taskStatus,
      },
      200,
      req
    );
  } catch (error) {
    console.error("worker-send-report error:", error);
    return jsonResponse({ error: (error as Error).message }, 500, req);
  }
});
