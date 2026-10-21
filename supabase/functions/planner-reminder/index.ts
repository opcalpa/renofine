/**
 * planner-reminder (guest-can-draw steg 6): the one reminder a visitor gets
 * after giving their e-mail in the planner — seven days without coming back,
 * "Din ritning finns kvar hos oss. Här är länken." Nothing else is ever sent.
 *
 * Called once a day by pg_cron (migration 20261022010000_planner_reminder.sql)
 * with the shared secret in `x-reminder-secret`; no user calls it. Who is due
 * is decided in `select.ts` (pure, unit-tested). Each reminder is claimed in
 * the table BEFORE it is sent, so it can never go twice; a failed send gives
 * the claim back for the next day.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { pickReminders, reminderEmail, type ReminderCandidate } from "./select.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const SECRET = Deno.env.get("PLANNER_REMINDER_SECRET");
const APP_URL = Deno.env.get("APP_URL") ?? "https://app.renofine.com";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Same length and every byte equal, without stopping at the first difference. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface CandidateRow {
  user_id: string;
  email: string | null;
  project_id: string | null;
  email_given_at: string;
  last_seen_at: string | null;
  reminder_sent_at: string | null;
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RESEND_API_KEY || !SECRET) {
    console.error("planner-reminder: missing env", {
      url: !!SUPABASE_URL,
      role: !!SUPABASE_SERVICE_ROLE_KEY,
      resend: !!RESEND_API_KEY,
      secret: !!SECRET,
    });
    return json({ error: "not configured" }, 500);
  }
  if (!sameSecret(req.headers.get("x-reminder-secret") ?? "", SECRET)) return json({ error: "forbidden" }, 403);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await admin.rpc("planner_reminder_candidates");
  if (error) {
    console.error("planner-reminder: candidates failed", error.message);
    return json({ error: "candidates failed" }, 500);
  }
  const candidates: ReminderCandidate[] = ((data ?? []) as CandidateRow[]).map((r) => ({
    userId: r.user_id,
    email: r.email,
    projectId: r.project_id,
    emailGivenAt: r.email_given_at,
    lastSeenAt: r.last_seen_at,
    reminderSentAt: r.reminder_sent_at,
  }));
  const due = pickReminders(candidates, new Date());

  let sent = 0;
  let failed = 0;
  for (const c of due) {
    // Claim first: only the run that flips the row from NULL may send.
    const { data: claimed } = await admin
      .from("planner_reminders")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("user_id", c.userId)
      .is("reminder_sent_at", null)
      .select("user_id");
    if (!claimed?.length) continue;

    const release = () => admin.from("planner_reminders").update({ reminder_sent_at: null }).eq("user_id", c.userId);
    try {
      const redirectTo = `${APP_URL}/projects/${c.projectId}?tab=spaceplanner&subtab=floorplan`;
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: c.email!,
        options: { redirectTo },
      });
      if (linkError || !link?.properties?.action_link) throw new Error(linkError?.message ?? "no link");
      const { subject, html, text } = reminderEmail(link.properties.action_link);
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${RESEND_API_KEY}` },
        body: JSON.stringify({ from: "Renofine <hello@renofine.com>", to: [c.email], subject, html, text }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
      sent++;
    } catch (e) {
      failed++;
      console.error("planner-reminder: send failed", c.userId, (e as Error).message);
      await release();
    }
  }
  return json({ candidates: candidates.length, due: due.length, sent, failed });
});
