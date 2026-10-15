/**
 * The scale the sheet says it is in. A title block prints it as text — "Skala
 * 1:50", "SCALE 1:100", or an American architect's 1/4" = 1'-0" (1:48) — and
 * when the PDF stores that text, it beats any guess from the geometry: the
 * US set's A-101 read as 1:20 from its rooms but is 1:48 (2026-10-15).
 *
 * Every scale written on the page is returned; a sheet can hold a plan at
 * 1/4" and a key plan at 1/8". The geometry picks among them.
 */

// "1:100/A3" (scale for that paper size) counts; "1:100/2" (a ratio of ratios) does not.
const METRIC = /(?:^|[^\d/.,])1\s*:\s*(\d{1,4})(?!\d)(?!\/(?![A-Ea-e]\d))/g;
// 1/4" = 1'-0", 3/16"=1', 1 1/2" = 1'-0", 1" = 10'-0"
const IMPERIAL = /(\d+(?:\s+\d+\/\d+)?|\d+\/\d+)\s*(?:"|''|”|″|in\b\.?)\s*=\s*(\d+)\s*(?:'|’|′|ft\b\.?)\s*(?:-?\s*(\d+)\s*(?:"|”|″))?/gi;

const MIN_SCALE = 5;
const MAX_SCALE = 1000;

function inches(s: string): number {
  const [whole, frac] = s.trim().includes(' ') ? s.trim().split(/\s+/) : s.includes('/') ? ['0', s] : [s, ''];
  const [n, d] = frac ? frac.split('/').map(Number) : [0, 1];
  return Number(whole) + (d ? n / d : 0);
}

export function scalesFromText(texts: string[]): number[] {
  const found = new Set<number>();
  for (const text of texts) {
    for (const m of text.matchAll(METRIC)) found.add(Number(m[1]));
    for (const m of text.matchAll(IMPERIAL)) {
      const paper = inches(m[1]);
      const real = Number(m[2]) * 12 + Number(m[3] ?? 0);
      if (paper > 0) found.add(Math.round(real / paper));
    }
  }
  return [...found].filter((s) => s >= MIN_SCALE && s <= MAX_SCALE).sort((a, b) => a - b);
}
