/** The text under a quick-send photo: numbered lines match the pins on the photo. */

/** Adds line "n " for a new pin, unless the text already has a line starting with that number. */
export function withPinLine(text: string, n: number): string {
  const lines = text.split("\n");
  if (lines.some((line) => new RegExp(`^\\s*${n}[\\s.:)]`).test(line))) return text;
  const trimmed = text.replace(/\s+$/, "");
  return trimmed ? `${trimmed}\n${n} ` : `${n} `;
}

/** The job's title: the first line with words, without its pin number, cut at 60 characters. */
export function jobTitleFromText(text: string, fallback: string): string {
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^\s*\d+[\s.:)]*/, "").trim();
    if (line) return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
  }
  return fallback;
}
