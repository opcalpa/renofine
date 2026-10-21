/**
 * Who gets the planner's one reminder (guest-can-draw steg 6): Carl 14 okt,
 * "länken direkt + EN påminnelse efter 7 dagar utan återbesök. Servicemejl om
 * ritningen de bad oss spara, inget mer."
 *
 * Pure (no Deno, no network), so the unit tests run it as it ships. The
 * database hands over every visitor who gave their e-mail in the planner and
 * has not had the reminder; this file decides who is due today.
 */

export interface ReminderCandidate {
  userId: string;
  email: string | null;
  /** Their drawing: the newest project they own. Null = nothing to remind about. */
  projectId: string | null;
  /** When they gave the address ("Mejla mig länken"). ISO. */
  emailGivenAt: string;
  /** The last time they were in the app (sign-in or a session refresh). ISO or null. */
  lastSeenAt: string | null;
  reminderSentAt: string | null;
}

const DAY = 24 * 60 * 60 * 1000;
/** Seven days without coming back. */
export const QUIET_DAYS = 7;
/** After a month the reminder is no longer a reminder, so none is sent. */
export const LAST_DAY = 30;
/** One run never sends more than this; the rest go the next day. */
export const MAX_PER_RUN = 50;

const at = (iso: string | null): number => (iso ? Date.parse(iso) : NaN);

/** Why a candidate is not due, or null when the reminder goes out. */
export function notDueBecause(c: ReminderCandidate, now: Date): string | null {
  if (c.reminderSentAt) return 'already-sent';
  if (!c.email || !c.email.includes('@')) return 'no-email';
  if (!c.projectId) return 'no-drawing';
  const given = at(c.emailGivenAt);
  if (!Number.isFinite(given)) return 'no-date';
  const age = now.getTime() - given;
  if (age < QUIET_DAYS * DAY) return 'too-soon';
  if (age > LAST_DAY * DAY) return 'too-late';
  // Coming back counts from the moment they gave the address, never before it.
  const seen = Math.max(given, Number.isFinite(at(c.lastSeenAt)) ? at(c.lastSeenAt) : given);
  if (now.getTime() - seen < QUIET_DAYS * DAY) return 'came-back';
  return null;
}

/** The visitors due a reminder now, oldest address first, at most MAX_PER_RUN. */
export function pickReminders(candidates: ReminderCandidate[], now: Date): ReminderCandidate[] {
  return candidates
    .filter((c) => notDueBecause(c, now) === null)
    .sort((a, b) => at(a.emailGivenAt) - at(b.emailGivenAt))
    .slice(0, MAX_PER_RUN);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

/** The reminder itself: Swedish, everyday words, one button. */
export function reminderEmail(link: string): { subject: string; html: string; text: string } {
  const subject = 'Din ritning finns kvar hos oss';
  const lines = [
    'Din ritning finns kvar hos oss. Här är länken.',
    'Knappen öppnar ritningen direkt, utan lösenord, från vilken dator eller telefon som helst.',
    'Har knappen slutat fungera: gå till app.renofine.com, välj Glömt lösenord och skriv den här adressen, så får du en ny länk.',
    'Det här är det enda mejlet vi skickar om ritningen. Vill du inte ha den kvar kan du ignorera det.',
  ];
  const safe = escapeHtml(link);
  const html = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #1f2a24;">
  <p style="font-size: 18px; font-weight: 600; margin: 0 0 16px;">${lines[0]}</p>
  <p style="font-size: 15px; line-height: 1.6; margin: 0 0 24px;">${lines[1]}</p>
  <p style="margin: 0 0 32px;"><a href="${safe}" style="display: inline-block; background: #2f6b4f; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-size: 15px;">Öppna min ritning</a></p>
  <p style="font-size: 13px; line-height: 1.5; color: #6b7570; margin: 0 0 12px;">${lines[2]}</p>
  <p style="font-size: 13px; line-height: 1.5; color: #6b7570; margin: 0;">${lines[3]}</p>
  <p style="font-size: 13px; color: #6b7570; margin: 24px 0 0;">Renofine</p>
</div>`;
  const text = [lines[0], '', lines[1], '', link, '', lines[2], '', lines[3], '', 'Renofine'].join('\n');
  return { subject, html, text };
}
