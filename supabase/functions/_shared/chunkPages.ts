/**
 * Splits a document's pages into the pieces "Fråga dina projektdokument" searches.
 *
 * WHY this shape (docs/rag-projektdokument-2026-11.md § 3): chunking is more often
 * the problem than the model. A piece never crosses a page, so every answer can
 * cite "sida 14". Pieces break at blank lines or headings, stay under ~2 500
 * characters, and overlap by ~300 so a sentence split at a boundary is whole in
 * one of them. A line that looks like a table row (mostly digits) is never cut.
 *
 * `embedText` carries a context prefix (file · folder · page) that is embedded but
 * never shown: it is how "köksfläkten" finds a manual whose page only says
 * "produkten".
 *
 * Pure: no Deno or browser APIs, so tests/unit can run it under Node.
 */

export interface PageText {
  page: number;
  text: string;
}

export interface Chunk {
  page: number;
  chunkIndex: number;
  content: string;
  embedText: string;
}

export const MAX_CHARS = 2500;
export const OVERLAP_CHARS = 300;
export const MIN_CHARS = 80;

function normalise(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Paragraphs: blank-line separated blocks, with a heading-looking line starting a new block. */
function paragraphs(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n\n+/)) {
    let current: string[] = [];
    for (const line of block.split('\n')) {
      const looksLikeHeading = /^(\d+(\.\d+)*\.?\s+\S|[A-ZÅÄÖ][A-ZÅÄÖ0-9 ,&/-]{3,60}$)/.test(line);
      if (looksLikeHeading && current.length) {
        out.push(current.join('\n'));
        current = [];
      }
      current.push(line);
    }
    if (current.length) out.push(current.join('\n'));
  }
  return out.filter((p) => p.trim().length > 0);
}

/** Splits an over-long paragraph at line ends, then at sentence ends, never inside a line. */
function splitLong(paragraph: string): string[] {
  if (paragraph.length <= MAX_CHARS) return [paragraph];
  const units = paragraph.includes('\n')
    ? paragraph.split('\n')
    : paragraph.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  let buf = '';
  for (const unit of units) {
    if (unit.length > MAX_CHARS) {
      if (buf) { out.push(buf); buf = ''; }
      for (let i = 0; i < unit.length; i += MAX_CHARS) out.push(unit.slice(i, i + MAX_CHARS));
      continue;
    }
    const joined = buf ? `${buf}${paragraph.includes('\n') ? '\n' : ' '}${unit}` : unit;
    if (joined.length > MAX_CHARS) {
      out.push(buf);
      buf = unit;
    } else {
      buf = joined;
    }
  }
  if (buf) out.push(buf);
  return out;
}

/** The last ~OVERLAP_CHARS of a piece, started at a line or word boundary. */
function tail(text: string): string {
  if (text.length <= OVERLAP_CHARS) return text;
  const cut = text.slice(-OVERLAP_CHARS);
  const nl = cut.indexOf('\n');
  if (nl >= 0 && nl < OVERLAP_CHARS / 2) return cut.slice(nl + 1);
  const sp = cut.indexOf(' ');
  return sp >= 0 ? cut.slice(sp + 1) : cut;
}

function chunkPage(text: string): string[] {
  const pieces = paragraphs(normalise(text)).flatMap(splitLong);
  const out: string[] = [];
  let buf = '';
  for (const piece of pieces) {
    const joined = buf ? `${buf}\n\n${piece}` : piece;
    if (joined.length <= MAX_CHARS) {
      buf = joined;
      continue;
    }
    out.push(buf);
    const overlap = tail(buf);
    buf = overlap.length + 2 + piece.length <= MAX_CHARS ? `${overlap}\n\n${piece}` : piece;
  }
  if (buf) out.push(buf);
  // A piece too short to mean anything joins the one before it (or after, if it is first).
  const merged: string[] = [];
  for (const piece of out) {
    if (piece.length < MIN_CHARS && merged.length && merged[merged.length - 1].length + piece.length + 2 <= MAX_CHARS + MIN_CHARS) {
      merged[merged.length - 1] += `\n\n${piece}`;
    } else {
      merged.push(piece);
    }
  }
  if (merged.length > 1 && merged[0].length < MIN_CHARS) {
    merged[1] = `${merged[0]}\n\n${merged[1]}`;
    merged.shift();
  }
  return merged;
}

/** "Kök/Fläkt bruksanvisning.pdf" → "Fläkt bruksanvisning.pdf · Kök · sida 14". */
export function contextPrefix(fileName: string, folder: string, page: number): string {
  const parts = [fileName];
  if (folder && folder !== '/') parts.push(folder);
  parts.push(`sida ${page}`);
  return parts.join(' · ');
}

/**
 * `documentLine` is one sentence describing the whole document (type, sender, what it is
 * about, everyday words), written once at index time. It goes in front of every piece's
 * embedded text, so a page that is only numbers still says it is "an electrician's invoice
 * for stage one". Measured 2026-11-03 on Carl's own documents: invoices named
 * "Faktura3307.pdf" ranked 22nd for "vad fakturerade elektrikern" without it.
 */
export function chunkPages(pages: PageText[], fileName: string, folder: string, documentLine = ''): Chunk[] {
  const chunks: Chunk[] = [];
  for (const { page, text } of pages) {
    const pieces = chunkPage(text);
    pieces.forEach((content, chunkIndex) => {
      if (!content.trim()) return;
      chunks.push({
        page,
        chunkIndex,
        content,
        embedText: `${documentLine ? `${documentLine}\n` : ''}${contextPrefix(fileName, folder, page)}\n\n${content}`,
      });
    });
  }
  return chunks;
}
