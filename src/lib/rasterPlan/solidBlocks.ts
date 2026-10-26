/**
 * Solid blocks in a picture's walls: a chimney drawn black on a broker's plan (Killinge's living
 * room corner) is ink far thicker than any wall (BACKLOG library-stairs-and-recurring-objects-2026-10-19,
 * beslut E del 2). Every wall pixel lies within half a wall's thickness of the paper; a block's
 * middle lies much further in. The walls' half-thickness is the commonest depth along the ink's
 * middle lines.
 *
 * Pure: no DOM, no Node APIs.
 */

/** A block is at least this many wall half-thicknesses deep in the middle. */
const DEPTH = 2;
/** …and this share of its box is ink: a solid fill, not a knot of pen strokes or a photo's grain. */
const SOLID = 0.85;
/** …and black on average: a broker's chimney is filled black, a sketch's dark wash is not. */
const BLACK = 80;
/** A hob may be drawn grey with its rings lighter (Treor's averages 87): read in a kitchen only (fixtureShapes.ts). */
export const HOB_BLACK = 100;

export interface SolidBlock {
  /** Box, px. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Mean grey over the box, 0–255. */
  tone: number;
}

/** Chamfer distance (in tenths of a pixel) from each ink pixel to the nearest paper. */
function depthOf(ink: Uint8Array, W: number, H: number): Uint16Array {
  const d = new Uint16Array(W * H);
  const BIG = 65000;
  for (let i = 0; i < W * H; i++) d[i] = ink[i] ? BIG : 0;
  const relax = (i: number, j: number, w: number) => {
    if (d[j] + w < d[i]) d[i] = d[j] + w;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!d[i]) continue;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { d[i] = 10; continue; }
    relax(i, i - 1, 10); relax(i, i - W, 10); relax(i, i - W - 1, 14); relax(i, i - W + 1, 14);
  }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) {
    const i = y * W + x;
    if (!d[i]) continue;
    relax(i, i + 1, 10); relax(i, i + W, 10); relax(i, i + W + 1, 14); relax(i, i + W - 1, 14);
  }
  return d;
}

/** `black`: the darkest mean grey a block may have; a hob's lighter rings are asked for with HOB_BLACK. */
export function solidBlocks(ink: Uint8Array, gray: Uint8Array, W: number, H: number, black = BLACK): SolidBlock[] {
  const d = depthOf(ink, W, H);
  // The walls' half-thickness: the commonest depth among the ink's middle-line pixels (no deeper neighbour).
  const hist = new Map<number, number>();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, v = d[i];
    if (v < 20) continue;
    if (d[i - 1] > v || d[i + 1] > v || d[i - W] > v || d[i + W] > v) continue;
    const b = Math.round(v / 10);
    hist.set(b, (hist.get(b) ?? 0) + 1);
  }
  let half = 0, most = 0;
  for (const [b, n] of hist) if (n > most) { most = n; half = b; }
  if (!half) return [];
  const core = DEPTH * half * 10;
  const seen = new Uint8Array(W * H);
  const out: SolidBlock[] = [];
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || d[i] < core) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, reach = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % W, y = (j / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      reach = Math.max(reach, d[j]);
      for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < W * H && !seen[k] && d[k] >= core) { seen[k] = 1; stack.push(k); }
    }
    // The core lies a depth in from every side: the block is the core grown back out by it.
    const r = Math.round(core / 10);
    const box = { x0: Math.max(0, x0 - r), y0: Math.max(0, y0 - r), x1: Math.min(W - 1, x1 + r), y1: Math.min(H - 1, y1 + r) };
    let inked = 0, tone = 0;
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
      inked += ink[y * W + x];
      tone += gray[y * W + x];
    }
    const n = (box.x1 - box.x0 + 1) * (box.y1 - box.y0 + 1);
    if (inked >= SOLID * n && tone <= black * n) out.push({ ...box, tone: tone / n });
  }
  return out;
}
