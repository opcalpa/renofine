// Everything a user typed (project name, message, company name) goes through here before it lands in an email.
// Nattprov 2026-11-03: a project named with an <a> tag became a red "Logga in här" button from hello@renofine.com.
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// A display name in the From header: no angle brackets, quotes or line breaks.
export function safeSenderName(value: unknown, fallback = "Renofine"): string {
  const cleaned = String(value ?? "").replace(/[<>"\r\n]/g, "").trim();
  return cleaned || fallback;
}
