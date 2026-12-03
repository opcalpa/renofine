/**
 * Agentic layer — apply accepted proposals to the DB.
 *
 * Maps each accepted AgentProposal to an existing write path, mirroring the
 * inline insert shapes used across the app. Every applied change:
 *   - is reversible (returns an UndoOp for one-tap undo), and
 *   - writes an activity_log row (actor "renaida") for auditability.
 *
 * See .claude/briefs/voice-capture-plan.md.
 */
import { supabase } from "@/integrations/supabase/client";
import { createRequestPurchase } from "@/lib/createRequestPurchase";
import { importPurchaseOrder } from "./importPurchaseOrder";
import { takeSketch } from "./sketchRegistry";
import { createPlanToRead } from "@/services/planFromDrawing";
import { deletePlanFromDB } from "@/components/floormap/utils/plans";
import type { ActionableProposal, AgentProposal, UndoOp } from "./types";
import { isActionable } from "./types";
import { fullRoomKey } from "@/lib/roomMatch";
import { TASK_COSTS_EMBED, flattenTaskCosts } from "@/lib/taskCosts";

export interface CreatedRef {
  type: "task" | "purchase" | "room" | "time";
  id: string;
  title: string;
  /** Which accepted proposal produced this object — lets the receipt link its bullet. */
  proposalId?: string;
}

export interface ApplyResult {
  applied: AgentProposal[];
  failed: { proposal: AgentProposal; error: string }[];
  /** Reverse-order list of undo operations for the applied changes. */
  undo: UndoOp[];
  /** Objects this batch created — lets the confirmation link straight to them. */
  created: CreatedRef[];
  /** Existing objects this batch changed — for "open & edit" links next to Undo. */
  modified: CreatedRef[];
  /** Persisted undo-stack row for this batch — lets undo survive a reload. */
  undoStackId?: string | null;
  /** Set when an open_feature proposal was applied — the caller navigates here. */
  navigateTo?: string;
  /**
   * Purchases that were written but whose receipt image did not reach Files —
   * an upload that failed, or bytes that were never in this browser. The order
   * exists, so these are not `failed`; they are named so nobody believes the
   * paper is on file when it is not.
   */
  receiptsNotSaved?: AgentProposal[];
}

/** A persisted, still-revertable Renaida batch (renaida_undo_stack row). */
export interface RestorableUndo {
  id: string;
  label: string;
  ops: UndoOp[];
  createdAt: string;
}

/** Newest un-undone batch Renaida applied for this user in this project (<48h). */
export async function fetchLatestUndoable(projectId: string): Promise<RestorableUndo | null> {
  const cutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const { data } = await supabase
    .from("renaida_undo_stack")
    .select("id,label,ops,created_at")
    .eq("project_id", projectId)
    .is("undone_at", null)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || !Array.isArray(data.ops)) return null;
  return { id: data.id, label: data.label, ops: data.ops as unknown as UndoOp[], createdAt: data.created_at };
}

interface ChecklistGroup {
  id?: string;
  title?: string;
  items?: { id?: string; title?: string; completed?: boolean }[];
}

async function getProfileId(): Promise<string> {
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) throw new Error("Inte inloggad");
  const { data: profile } = await supabase
    .from("profiles").select("id").eq("user_id", user.id).single();
  if (!profile) throw new Error("Profil hittades inte");
  return profile.id;
}

/** Best-effort audit trail; never fails the apply. */
function logActivity(
  projectId: string,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  entityName: string,
  changes: Record<string, unknown>,
): void {
  void supabase.from("activity_log").insert({
    project_id: projectId,
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    entity_name: entityName,
    changes,
  }).then(() => {}, () => {});
}

/** Created objects carry the user's original words in their description —
 *  the curated title says WHAT, the transcript preserves exactly what was said. */
function withTranscript(description: string | null | undefined, sourceText?: string): string | null {
  const src = sourceText?.trim();
  if (!src) return description?.trim() || null;
  return [description?.trim(), `”${src}”`].filter(Boolean).join("\n\n");
}

async function applyOne(
  proposal: ActionableProposal,
  projectId: string,
  profileId: string,
  createdRoomsByName: Map<string, string>,
  sourceText?: string,
): Promise<UndoOp> {
  const { action } = proposal;

  switch (action.type) {
    case "create_room": {
      // The person reviewed the import and said this room IS one the project
      // already has. Write nothing — just make the batch's tasks find it.
      if (action.mergeIntoRoomId) {
        createdRoomsByName.set(fullRoomKey(action.name), action.mergeIntoRoomId);
        return { kind: "noop" };
      }

      const { data, error } = await supabase.from("rooms").insert({
        project_id: projectId,
        name: action.name,
      }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Kunde inte skapa rum");

      createdRoomsByName.set(fullRoomKey(action.name), data.id);
      logActivity(projectId, profileId, "renaida_room_create", "room", data.id, action.name, { name: action.name });
      return { kind: "delete_room", roomId: data.id };
    }

    case "update_task":
    case "set_progress": {
      const taskId = action.taskId;
      const { data: prev } = await supabase
        .from("tasks").select(`status,progress,title,description,due_date,start_date,finish_date,budget,priority,hourly_rate,estimated_hours,${TASK_COSTS_EMBED}`).eq("id", taskId).single();

      // Honest refusal (Carl-kön C9): on tasks whose cost is BUILT FROM PARTS
      // (hours × rate / subcontractor), tasks.budget isn't shown anywhere — a
      // silent write there looks like nothing happened. Refuse with guidance
      // instead of writing an invisible number. USER_FACING_ prefix → Renaida
      // shows this text verbatim instead of the generic failure line.
      const prevCosts = prev ? flattenTaskCosts(prev as unknown as Record<string, unknown>) as { subcontractor_cost: number | null } : null;

      if (action.type === "update_task" && "budget" in action.changes) {
        const brokenDown =
          (prev?.hourly_rate != null && prev?.estimated_hours != null) ||
          prevCosts?.subcontractor_cost != null;
        if (brokenDown) {
          throw new Error(
            "USER_FACING_Det här arbetets kostnad är nedbruten i delar (timmar, timpris, underentreprenad). Ändra delarna i arbetsrutan istället — om jag skriver en klumpsumma syns den ingenstans.",
          );
        }
      }

      const changes = action.type === "set_progress"
        ? { progress: action.progress, ...((action.status ?? (action.progress >= 100 ? "awaiting_review" : undefined)) ? { status: action.status ?? "awaiting_review" } : {}) }
        // The task modal shows finish_date as "Slutdatum" while reminders read
        // due_date — a deadline the user can't SEE isn't a deadline, so write both.
        : ("due_date" in action.changes
            ? (() => {
                const due = action.changes.due_date;
                const extra: Record<string, unknown> = { finish_date: due };
                // tasks_dates_check requires finish >= start: a deadline before the
                // planned start pulls the start with it (you can't start after it).
                if (due && !("start_date" in action.changes) && prev?.start_date && prev.start_date > due) {
                  extra.start_date = due;
                }
                return { ...action.changes, ...extra };
              })()
            : action.changes);

      const { error } = await supabase.from("tasks").update(changes).eq("id", taskId);
      if (error) throw new Error(error.message);

      logActivity(projectId, profileId, "renaida_task_update", "task", taskId, prev?.title ?? "", { before: prev, after: changes });
      return { kind: "task_fields", taskId, before: prev ?? {}, after: changes as Record<string, unknown> };
    }

    case "create_task": {
      // roomName: room named by the router that didn't exist at routing time —
      // resolve against rooms created earlier in this same batch.
      // Rooms created (or merged into) earlier in this same batch are keyed by
      // the roomMatch key, so `Badrum 1` on the task finds the `Badrum` row.
      const resolvedRoomId = action.roomId
        ?? (action.roomName ? createdRoomsByName.get(fullRoomKey(action.roomName)) : undefined);
      const { data, error } = await supabase.from("tasks").insert({
        project_id: projectId,
        room_id: resolvedRoomId ?? null,
        // The app writes BOTH fields (TaskEditDialog reads room_ids[] first) —
        // loop round 7: panel showed "Inget rum" when only room_id was set.
        room_ids: resolvedRoomId ? [resolvedRoomId] : [],
        title: action.title,
        description: withTranscript(action.description, sourceText),
        // Work reported as already finished lands where set_progress 100 puts it:
        // done, waiting for the owner's review.
        status: action.done ? "awaiting_review" : "to_do",
        ...(action.done ? { progress: 100 } : {}),
        priority: "medium",
        created_by_user_id: profileId,
      }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Kunde inte skapa uppgift");

      logActivity(projectId, profileId, "renaida_task_create", "task", data.id, action.title, { title: action.title });
      return { kind: "delete_task", taskId: data.id };
    }

    case "create_purchase": {
      // Visible order: a request-PO + linked material (respects the PO invariant),
      // not an orphan planned material. Price unknown from voice → total 0.
      const description = withTranscript([action.quantity, action.unit].filter(Boolean).join(" ") || null, sourceText);
      const { purchaseOrderId, materialId } = await createRequestPurchase({
        projectId,
        createdByUserId: profileId,
        material: {
          name: action.item,
          price_total: 0,
          quantity: action.quantity ?? 1,
          unit: action.unit ?? "st",
          room_id: action.roomId ?? null,
          description,
        },
      });

      logActivity(projectId, profileId, "renaida_purchase_request", "purchase_order", purchaseOrderId, action.item, { item: action.item, quantity: action.quantity, unit: action.unit });
      return { kind: "delete_purchase", purchaseOrderId, materialId };
    }

    case "import_purchase": {
      // Single source: the same write powers Renaida-led project birth (folder
      // ingest, Fas C inc 3). See importPurchaseOrder for the PO-invariant/ROT
      // semantics that used to live inline here.
      // A room created from the purchase row's own picker arrives as a NAME —
      // the room does not exist until this batch makes it. Resolve it the same
      // way create_task does, or the room is created and the purchase lands in
      // none (the order writer reads only roomId).
      const roomId = action.roomId
        ?? (action.roomName ? createdRoomsByName.get(fullRoomKey(action.roomName)) ?? null : null);
      const { purchaseOrderId, materialIds, filePath } = await importPurchaseOrder(
        projectId, profileId, roomId === action.roomId ? action : { ...action, roomId },
      );
      return { kind: "delete_import_purchase", purchaseOrderId, materialIds, filePath };
    }

    case "log_time": {
      const date = action.date ?? new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase.from("time_entries").insert({
        project_id: projectId,
        task_id: action.taskId ?? null,
        user_id: profileId,
        date,
        hours: action.hours,
        description: action.description ?? null,
      }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Kunde inte logga tid");

      logActivity(projectId, profileId, "renaida_log_time", "time_entry", data.id, `${action.hours}h`, { hours: action.hours, taskId: action.taskId, date });
      return { kind: "delete_time", timeEntryId: data.id };
    }

    case "toggle_checklist": {
      const { data: task } = await supabase
        .from("tasks").select("checklists,progress,title").eq("id", action.taskId).single();
      const before = { checklists: task?.checklists ?? null, progress: task?.progress ?? null };
      const checklists = (task?.checklists as ChecklistGroup[] | null) ?? [];
      const want = action.completed ?? true;
      const needle = action.itemText.toLowerCase();
      let found = false;
      for (const cl of checklists) {
        for (const item of cl.items ?? []) {
          if (!found && (item.title ?? "").toLowerCase().includes(needle)) {
            item.completed = want;
            found = true;
          }
        }
      }
      if (!found) throw new Error("Hittade ingen checklistpunkt som matchar");

      // Recompute task progress from checklist completion (mirrors worker-toggle-checklist).
      let total = 0, done = 0;
      for (const cl of checklists) for (const item of cl.items ?? []) { total++; if (item.completed) done++; }
      const progress = total > 0 ? Math.round((done / total) * 100) : (task?.progress ?? 0);

      const { error } = await supabase.from("tasks").update({ checklists, progress }).eq("id", action.taskId);
      if (error) throw new Error(error.message);

      logActivity(projectId, profileId, "renaida_checklist", "task", action.taskId, task?.title ?? "", { itemText: action.itemText, completed: want });
      return { kind: "checklist_restore", taskId: action.taskId, before };
    }

    case "create_checklist": {
      const { data: task } = await supabase
        .from("tasks").select("checklists,progress,title").eq("id", action.taskId).single();
      const before = { checklists: task?.checklists ?? null, progress: task?.progress ?? null };
      const checklists = (((task?.checklists as ChecklistGroup[] | null) ?? [])).slice();
      const newItems = action.items.map((title) => ({ id: crypto.randomUUID(), title, completed: false }));
      // "Lägg till en punkt…" on a task with exactly one list means that list —
      // append instead of stacking a second group. Explicit title → new group.
      if (checklists.length === 1 && !action.title?.trim()) {
        checklists[0] = { ...checklists[0], items: [...(checklists[0].items ?? []), ...newItems] };
      } else {
        checklists.push({
          id: crypto.randomUUID(),
          title: action.title?.trim() || "Checklista",
          items: newItems,
        });
      }
      // Progress is intentionally untouched — adding instructions shouldn't move
      // the task backwards; the checklist-driven recompute kicks in on first toggle.
      const { error } = await supabase.from("tasks").update({ checklists }).eq("id", action.taskId);
      if (error) throw new Error(error.message);

      logActivity(projectId, profileId, "renaida_checklist_create", "task", action.taskId, task?.title ?? "", { items: action.items.length });
      return { kind: "checklist_restore", taskId: action.taskId, before };
    }

    case "remove_checklist_item": {
      const { data: task } = await supabase
        .from("tasks").select("checklists,progress,title").eq("id", action.taskId).single();
      const before = { checklists: task?.checklists ?? null, progress: task?.progress ?? null };
      const checklists = (((task?.checklists as ChecklistGroup[] | null) ?? [])).slice();
      const needle = action.itemText.toLowerCase();
      let removed = false;
      for (const cl of checklists) {
        const idx = (cl.items ?? []).findIndex((it) => (it.title ?? "").toLowerCase().includes(needle));
        if (idx >= 0) {
          cl.items = [...(cl.items ?? [])];
          cl.items.splice(idx, 1);
          removed = true;
          break;
        }
      }
      if (!removed) throw new Error("Hittade ingen checklistpunkt som matchar");

      let total = 0, done = 0;
      for (const cl of checklists) for (const item of cl.items ?? []) { total++; if (item.completed) done++; }
      const progress = total > 0 ? Math.round((done / total) * 100) : (task?.progress ?? 0);

      const { error } = await supabase.from("tasks").update({ checklists, progress }).eq("id", action.taskId);
      if (error) throw new Error(error.message);

      logActivity(projectId, profileId, "renaida_checklist", "task", action.taskId, task?.title ?? "", { itemText: action.itemText, removed: true });
      return { kind: "checklist_restore", taskId: action.taskId, before };
    }

    case "assign_task": {
      // Same write path as TaskEditDialog's assignee select:
      // tasks.assigned_to_stakeholder_id = a project member's profile id.
      const { data: prev } = await supabase
        .from("tasks").select("assigned_to_stakeholder_id,title").eq("id", action.taskId).single();

      const { error } = await supabase.from("tasks")
        .update({ assigned_to_stakeholder_id: action.assigneeProfileId })
        .eq("id", action.taskId);
      if (error) throw new Error(error.message);

      const assigneeName = action.assigneeName ?? "";
      logActivity(projectId, profileId, "renaida_task_assign", "task", action.taskId,
        assigneeName ? `${prev?.title ?? ""} → ${assigneeName}` : prev?.title ?? "",
        { assigneeProfileId: action.assigneeProfileId, assigneeName, before: prev?.assigned_to_stakeholder_id ?? null });
      return { kind: "task_assignee", taskId: action.taskId, before: { assigned_to_stakeholder_id: prev?.assigned_to_stakeholder_id ?? null } };
    }

    case "add_note": {
      const { data, error } = await supabase.from("comments").insert({
        content: action.text,
        project_id: projectId,
        task_id: action.target === "task" ? action.targetId : null,
        // A room note is read by the room's panel through entity_type/entity_id
        // (RoomDetailFormV2); without them it only showed up project-wide.
        ...(action.target === "room" ? { entity_type: "room", entity_id: action.targetId } : {}),
        created_by_user_id: profileId,
        author_display_name: "Renaida",
        visible_to_client: false,
      }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Kunde inte spara kommentar");

      logActivity(projectId, profileId, "renaida_comment", "comment", data.id, action.text.slice(0, 60), { target: action.target, targetId: action.targetId });
      return { kind: "delete_comment", commentId: data.id };
    }

    case "set_default_rate": {
      // E3: profiles is the canonical store for the builder's satser — Renaida
      // updates it there (never a private copy). Undo restores the old value.
      const FIELD_MAP = {
        hourly_rate: "default_hourly_rate",
        markup_percent: "default_markup_percent",
        material_markup_percent: "default_material_markup_percent",
      } as const;
      const column = FIELD_MAP[action.field];
      if (!column) throw new Error("Okänt satsfält");

      const { data: prev, error: prevErr } = await supabase
        .from("profiles")
        .select(column)
        .eq("id", profileId)
        .single();
      if (prevErr) throw new Error(prevErr.message);
      const before = ((prev as Record<string, unknown>)?.[column] as number | null) ?? null;

      const { error } = await supabase
        .from("profiles")
        .update({ [column]: action.value })
        .eq("id", profileId);
      if (error) throw new Error(error.message);

      logActivity(projectId, profileId, "renaida_set_rate", "profile", profileId, `${action.field}=${action.value}`, { field: action.field, value: action.value, before });
      return { kind: "profile_rate", profileId, field: column, before };
    }

    case "create_plan_sketch": {
      // Skiva 4: an ingested drawing becomes a real, editable plan — the same
      // three helpers project birth uses (one engine, two doors).
      const sketch = takeSketch(action.sketchKey);
      if (!sketch) throw new Error("Ritningen finns inte kvar — släpp mappen igen");

      // The plan reads the drawing when it is opened, through "Ladda upp en ritning".
      const plan = await createPlanToRead(projectId, action.planName, { name: sketch.fileName, file: sketch.file });
      if (!plan) throw new Error("Kunde inte skapa planritningen");

      logActivity(projectId, profileId, "renaida_plan_sketch", "project", projectId, action.planName, {
        plan_id: plan.id,
        rooms: action.roomCount,
      });
      return { kind: "delete_plan", planId: plan.id };
    }
  }
}

export async function applyProposals(
  accepted: AgentProposal[],
  projectId: string,
  sourceText?: string,
): Promise<ApplyResult> {
  const result: ApplyResult = { applied: [], failed: [], undo: [], created: [], modified: [] };
  const actionable = accepted.filter(isActionable);
  if (actionable.length === 0) return result;

  let profileId: string;
  try {
    profileId = await getProfileId();
  } catch (e) {
    const error = e instanceof Error ? e.message : "Okänt fel";
    return { applied: [], failed: accepted.map((proposal) => ({ proposal, error })), undo: [], created: [], modified: [] };
  }

  // open_feature proposals only NAVIGATE — they write nothing and have no undo,
  // so handle them outside the DB apply loop. (Carl 2026-07-12) Carry projectId
  // so the opened builder is pre-linked to this project; ÄTA is a quote with the
  // is_ata flag (K5). (Homeowners never get open_feature — router-gated.)
  const FEATURE_PATHS: Record<string, string> = {
    new_quote: `/quotes/new?projectId=${projectId}`,
    new_invoice: `/invoices/new?projectId=${projectId}`,
    new_ata: `/quotes/new?projectId=${projectId}&is_ata=true`,
  };
  for (const proposal of actionable) {
    if (proposal.action.type === "open_feature") {
      result.applied.push(proposal);
      if (!result.navigateTo) result.navigateTo = FEATURE_PATHS[proposal.action.feature];
    }
  }
  const dbActionable = actionable.filter((p) => p.action.type !== "open_feature");

  // Rooms first so create_task roomName references resolve within the batch.
  const ordered = [
    ...dbActionable.filter((p) => p.action.type === "create_room"),
    ...dbActionable.filter((p) => p.action.type !== "create_room"),
  ];
  const createdRoomsByName = new Map<string, string>();
  const failedRoomNames = new Set<string>();
  const modifiedTaskIds = new Set<string>();

  for (const proposal of ordered) {
    // Don't orphan a task onto a room whose creation failed earlier in THIS batch.
    // Rooms are applied first, so failedRoomNames is complete by the time tasks run.
    if (
      proposal.action.type === "create_task" &&
      !proposal.action.roomId &&
      proposal.action.roomName &&
      failedRoomNames.has(proposal.action.roomName.trim().toLowerCase())
    ) {
      result.failed.push({
        proposal,
        error: `Rummet "${proposal.action.roomName}" kunde inte skapas — hoppade över arbetet för att inte lämna det utan rum.`,
      });
      continue;
    }

    try {
      const undo = await applyOne(proposal, projectId, profileId, createdRoomsByName, sourceText);
      result.applied.push(proposal);
      result.undo.unshift(undo); // reverse order for undo
      // Created objects → refs for "open it" links in the confirmation
      if (undo.kind === "delete_task" && proposal.action.type === "create_task") {
        result.created.push({ type: "task", id: undo.taskId, title: proposal.action.title, proposalId: proposal.id });
      } else if (undo.kind === "delete_purchase" && proposal.action.type === "create_purchase") {
        result.created.push({ type: "purchase", id: undo.purchaseOrderId, title: proposal.action.item, proposalId: proposal.id });
      } else if (undo.kind === "delete_room" && proposal.action.type === "create_room") {
        result.created.push({ type: "room", id: undo.roomId, title: proposal.action.name, proposalId: proposal.id });
      } else if (undo.kind === "delete_import_purchase" && proposal.action.type === "import_purchase") {
        result.created.push({ type: "purchase", id: undo.purchaseOrderId, title: proposal.action.vendorName, proposalId: proposal.id });
        if (!undo.filePath && proposal.action.attachmentKey) {
          (result.receiptsNotSaved ??= []).push(proposal);
        }
      } else if (undo.kind === "delete_time" && proposal.action.type === "log_time") {
        // Time entries are created objects too — without this ref the receipt
        // bullet ("Loggar fem timmar…") had nothing to link to (Carl 14 aug)
        result.created.push({ type: "time", id: undo.timeEntryId, title: proposal.summary, proposalId: proposal.id });
      }
      // Changed-in-place tasks → refs for "open & edit" links next to Undo
      switch (undo.kind) {
        case "task_fields":
        case "checklist_restore":
        case "task_assignee":
          modifiedTaskIds.add(undo.taskId);
          break;
        case "delete_time":
          if (proposal.action.type === "log_time" && proposal.action.taskId) modifiedTaskIds.add(proposal.action.taskId);
          break;
        case "delete_comment":
          if (proposal.action.type === "add_note" && proposal.action.target === "task" && proposal.action.targetId) {
            modifiedTaskIds.add(proposal.action.targetId);
          }
          break;
      }
    } catch (e) {
      if (proposal.action.type === "create_room") {
        failedRoomNames.add(proposal.action.name.trim().toLowerCase());
      }
      result.failed.push({ proposal, error: e instanceof Error ? e.message : "Okänt fel" });
    }
  }

  if (modifiedTaskIds.size > 0) {
    const { data } = await supabase
      .from("tasks").select("id,title").in("id", [...modifiedTaskIds]);
    result.modified = (data ?? []).map((t) => ({ type: "task" as const, id: t.id, title: t.title ?? "" }));
  }

  // Persist the batch's reversal ops so undo survives a reload (loop round 15:
  // a receipt import couldn't be reverted after navigation). Best-effort — a
  // failed insert must never fail the apply itself.
  if (result.undo.length > 0) {
    try {
      const first = result.applied[0]?.summary?.trim() || "Renaida-ändring";
      const label = (result.applied.length > 1 ? `${first} (+${result.applied.length - 1})` : first).slice(0, 200);
      const { data: stackRow } = await supabase
        .from("renaida_undo_stack")
        .insert({
          profile_id: profileId,
          project_id: projectId,
          label,
          ops: JSON.parse(JSON.stringify(result.undo)),
        })
        .select("id")
        .single();
      result.undoStackId = stackRow?.id ?? null;
    } catch {
      result.undoStackId = null;
    }
  }
  return result;
}

/**
 * Reverse applied changes (one-tap undo). Best-effort per op.
 * When projectId is given, an honest "Renaida reverted her changes" receipt
 * row is logged — the original receipt rows stay (audit history), this row
 * marks them as undone instead of leaving them misleading.
 */
export interface UndoOutcome {
  total: number;
  reverted: number;
  failed: number;
}

export async function undoProposals(undo: UndoOp[], projectId?: string, undoStackId?: string | null): Promise<UndoOutcome> {
  let reverted = 0;
  let failed = 0;
  for (const op of undo) {
    try {
      switch (op.kind) {
        case "task_fields": {
          // Only what Renaida wrote, and only where it still stands: undo offered two days later used to write the
          // whole snapshot back, over a rename, a reported progress or a date set since (nattsvep).
          const restore = await taskFieldsToRestore(op);
          if (Object.keys(restore).length) await supabase.from("tasks").update(restore).eq("id", op.taskId);
          break;
        }
        case "noop":
          // A merged room wrote nothing, so there is nothing to undo.
          break;
        case "delete_task":
          await supabase.from("tasks").delete().eq("id", op.taskId);
          break;
        case "delete_room":
          // Undo runs in reverse order, so tasks created into this room in the
          // same batch are deleted before the room itself.
          await supabase.from("rooms").delete().eq("id", op.roomId);
          break;
        case "delete_purchase":
          await supabase.from("materials").delete().eq("id", op.materialId);
          await supabase.from("purchase_orders").delete().eq("id", op.purchaseOrderId);
          break;
        case "delete_plan":
          await deletePlanFromDB(op.planId);
          break;
        case "delete_import_purchase":
          if (op.materialIds.length) {
            await supabase.from("photos").delete().in("linked_to_id", op.materialIds).eq("linked_to_type", "material");
            await supabase.from("materials").delete().in("id", op.materialIds);
          }
          await supabase.from("purchase_orders").delete().eq("id", op.purchaseOrderId);
          if (op.filePath) {
            await supabase.from("task_file_links").delete().eq("file_path", op.filePath);
            await supabase.storage.from("project-files").remove([op.filePath]);
          }
          break;
        case "delete_comment":
          await supabase.from("comments").delete().eq("id", op.commentId);
          break;
        case "delete_time":
          await supabase.from("time_entries").delete().eq("id", op.timeEntryId);
          break;
        case "checklist_restore":
          await supabase.from("tasks").update({
            checklists: op.before.checklists as never,
            progress: op.before.progress,
          }).eq("id", op.taskId);
          break;
        case "task_assignee":
          await supabase.from("tasks").update({
            assigned_to_stakeholder_id: op.before.assigned_to_stakeholder_id,
          }).eq("id", op.taskId);
          break;
        case "profile_rate":
          await supabase.from("profiles").update({
            [op.field]: op.before,
          }).eq("id", op.profileId);
          break;
      }
      reverted++;
    } catch {
      failed++;
    }
  }

  if (projectId && undo.length > 0) {
    const { data: { user } } = await supabase.auth.getUser();
    // Without an account the caller has already explained why (Renaida checks before undo);
    // skip only the activity row so the outcome still reaches the caller.
    const { data: profile } = user
      ? await supabase.from("profiles").select("id").eq("user_id", user.id).single()
      : { data: null };
    if (profile) {
      // entityIds lets the feed suppress the DB-trigger "deleted" rows for the
      // entities this undo removed — one clean "Renaida ångrade" row instead of
      // a noisy "Carl tog bort …" + undo-row pair.
      const entityIds = undo.flatMap((op) => {
        switch (op.kind) {
          case "delete_task": return [op.taskId];
          case "delete_room": return [op.roomId];
          case "delete_purchase": return [op.purchaseOrderId, op.materialId];
          case "delete_import_purchase": return [op.purchaseOrderId, ...op.materialIds];
          case "delete_comment": return [op.commentId];
          case "delete_time": return [op.timeEntryId];
          default: return [];
        }
      });
      logActivity(projectId, profile.id, "renaida_undo", "project", projectId, "", { ops: undo.length, entityIds });
    }
  }

  // Spend the persisted batch only when FULLY reverted — a partial undo stays
  // available so the user can retry the rest (deletes/field-restores are idempotent).
  if (undoStackId && failed === 0) {
    void supabase
      .from("renaida_undo_stack")
      .update({ undone_at: new Date().toISOString() })
      .eq("id", undoStackId)
      .then(() => {}, () => {});
  }
  return { total: undo.length, reverted, failed };
}

/**
 * The fields an undo of a task change may write back: those Renaida wrote (`after`) that still hold its value, each
 * to what it was before. An op saved before `after` was recorded restores nothing rather than guess.
 */
export async function taskFieldsToRestore(op: Extract<UndoOp, { kind: "task_fields" }>): Promise<Record<string, unknown>> {
  if (!op.after) return {};
  const keys = Object.keys(op.after);
  if (!keys.length) return {};
  const { data } = await supabase.from("tasks").select(keys.join(", ")).eq("id", op.taskId).maybeSingle();
  if (!data) return {};
  return restorableFields(op.after, op.before as Record<string, unknown>, data as unknown as Record<string, unknown>);
}

/** Pure: of the fields written, those still as written, each back to its value before. */
export function restorableFields(
  after: Record<string, unknown>,
  before: Record<string, unknown>,
  now: Record<string, unknown>,
): Record<string, unknown> {
  const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) === String(b));
  const out: Record<string, unknown> = {};
  for (const [key, written] of Object.entries(after)) {
    if (same(now[key], written)) out[key] = before[key] ?? null;
  }
  return out;
}
