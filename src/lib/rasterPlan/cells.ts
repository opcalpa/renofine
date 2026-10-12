/**
 * Square a sketch's grown rooms to the sketch's own long lines.
 *
 * Seeded growth (seeds.ts) finds WHICH floor belongs to which room, but its
 * edges are where the growth happened to stop: a step where two rooms met on
 * open floor, a notch where a bed stands in a corner. A drawn plan has its
 * edges on drawn lines. So: cut the sheet into cells along every long
 * axis-aligned ink line, give each cell to the room that owns most of it, give
 * a closed pocket behind furniture to the one room around it, and draw each
 * room as the union of its cells. Edges then lie on lines the hand drew.
 *
 * Pure: no DOM, no Node APIs. Pixels in, pixels out.
 */

import { traceOutline, type Point } from '../vectorPlan/rooms.ts';
import type { Segment } from '../vectorPlan/segments.ts';

const OUTSIDE = -1;

export interface CellOptions {
  /** Lines this close (px) are one cut. */
  merge: number;
  /** A cell thinner than this (px) is never taken as a pocket: it is a wall's body. */
  thin: number;
}

/** Sorted cut positions along one axis, near-duplicates merged. */
function cuts(values: number[], size: number, merge: number): number[] {
  const v = [...values].sort((a, b) => a - b);
  const out: number[] = [0];
  let group: number[] = [];
  const flush = () => {
    if (!group.length) return;
    const c = Math.round(group.reduce((s, x) => s + x, 0) / group.length);
    if (c - out[out.length - 1] >= merge && size - c >= merge) out.push(c);
    group = [];
  };
  for (const x of v) {
    if (group.length && x - group[group.length - 1] > merge) flush();
    group.push(x);
  }
  flush();
  out.push(size);
  return out;
}

export interface SquaredRooms {
  /** Per room, its outline on the cut grid, or null where it owns no cell. */
  outlines: (Point[] | null)[];
  /** Per pixel, the room whose cell it lies in (room index + 1), or 0. */
  claimedBy: Int32Array;
}

/**
 * Each room squared to the cut grid. `labels`: 0 ink/unclaimed, -1 outside,
 * else room index + 1.
 */
export function squareRoomsToLines(
  labels: Int32Array,
  ink: Uint8Array,
  W: number,
  H: number,
  roomCount: number,
  segments: Segment[],
  opts: CellOptions
): SquaredRooms {
  const xs = cuts(segments.filter((s) => Math.abs(s.x2 - s.x1) < Math.abs(s.y2 - s.y1)).map((s) => (s.x1 + s.x2) / 2), W, opts.merge);
  const ys = cuts(segments.filter((s) => Math.abs(s.x2 - s.x1) >= Math.abs(s.y2 - s.y1)).map((s) => (s.y1 + s.y2) / 2), H, opts.merge);
  const gw = xs.length - 1, gh = ys.length - 1, G = gw * gh;
  const colOf = new Int32Array(W), rowOf = new Int32Array(H);
  for (let c = 0; c < gw; c++) for (let x = xs[c]; x < xs[c + 1]; x++) colOf[x] = c;
  for (let r = 0; r < gh; r++) for (let y = ys[r]; y < ys[r + 1]; y++) rowOf[y] = r;

  // Per cell: pixels per room, outside, ink, blank.
  const K = roomCount + 3, OUT = roomCount + 1, INK = roomCount + 2, BLANK = 0;
  const count = new Int32Array(G * K);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, l = labels[i];
    const k = l === OUTSIDE ? OUT : l > 0 ? l : ink[i] ? INK : BLANK;
    count[(rowOf[y] * gw + colOf[x]) * K + k]++;
  }

  const owner = new Int32Array(G); // 0 none, else room index + 1
  const thinCell = (c: number) => xs[(c % gw) + 1] - xs[c % gw] < opts.thin || ys[((c / gw) | 0) + 1] - ys[(c / gw) | 0] < opts.thin;
  for (let c = 0; c < G; c++) {
    const base = c * K;
    let area = 0;
    for (let k = 0; k < K; k++) area += count[base + k];
    let best = 0, bestN = 0;
    for (let r = 1; r <= roomCount; r++) if (count[base + r] > bestN) { bestN = count[base + r]; best = r; }
    if (best && bestN * 2 >= area - count[base + INK]) owner[c] = best;
  }

  // A pocket the growth never reached — floor walled in by a bed and a
  // wardrobe — is a cell with no room in it and nothing from outside, whose
  // neighbours are one room. One pass: chains of pockets are a closet, not floor.
  const pockets: [number, number][] = [];
  for (let c = 0; c < G; c++) {
    if (owner[c] || thinCell(c)) continue;
    const base = c * K;
    if (count[base + OUT]) continue;
    let rooms = 0;
    for (let r = 1; r <= roomCount; r++) rooms += count[base + r];
    if (rooms) continue;
    const gx = c % gw, gy = (c / gw) | 0;
    const around = new Set<number>();
    let open = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + dx, ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) { around.add(-1); continue; }
      const n = ny * gw + nx;
      if (owner[n]) around.add(owner[n]);
      else if (!thinCell(n)) open++;
    }
    if (around.size === 1 && !around.has(-1) && open <= 1) pockets.push([c, [...around][0]]);
  }
  for (const [c, r] of pockets) owner[c] = r;

  const outlines: (Point[] | null)[] = [];
  const kept = new Int32Array(G);
  for (let r = 1; r <= roomCount; r++) {
    const comp = largestComponent(owner, gw, gh, r);
    if (!comp) { outlines.push(null); continue; }
    for (let c = 0; c < G; c++) if (comp[c]) kept[c] = r;
    const loop = traceOutline(comp, gw, gh, 1);
    outlines.push(loop.length >= 3 ? loop.map((p) => ({ x: xs[p.x], y: ys[p.y] })) : null);
  }
  const claimedBy = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) claimedBy[y * W + x] = kept[rowOf[y] * gw + colOf[x]];
  return { outlines, claimedBy };
}

function largestComponent(owner: Int32Array, gw: number, gh: number, id: number): Int32Array | null {
  const comp = new Int32Array(gw * gh);
  let best = 0, bestSize = 0, next = 0;
  for (let s = 0; s < gw * gh; s++) {
    if (owner[s] !== id || comp[s]) continue;
    const c = ++next;
    let size = 0;
    const st = [s];
    comp[s] = c;
    while (st.length) {
      const i = st.pop()!;
      size++;
      const x = i % gw, y = (i / gw) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1]) {
        if (j >= 0 && owner[j] === id && !comp[j]) { comp[j] = c; st.push(j); }
      }
    }
    if (size > bestSize) { bestSize = size; best = c; }
  }
  if (!best) return null;
  for (let i = 0; i < comp.length; i++) comp[i] = comp[i] === best ? 1 : 0;
  return comp;
}
