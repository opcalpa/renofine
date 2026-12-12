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
  opts: CellOptions,
  /** Cuts added where a cell straddles the outside (see `outsideCuts`); set by the second pass. */
  extra?: { xs: number[]; ys: number[] },
  /** Lines too short to be read as long lines that still part two rooms: the wall's line in an opening between two wall ends. */
  also: { xs: number[]; ys: number[] } = { xs: [], ys: [] },
): SquaredRooms {
  // A wall's line is a cut of its own only where no long line already cuts within a wall's thickness of it: beside
  // one, the long line is the wall's face and stays where it is (Treor's door lost its wall when the two were averaged).
  const withExtra = (base: number[], more: number[] = [], lines: number[] = []) =>
    [...new Set([...base, ...more, ...lines.map(Math.round).filter((v) => base.every((b) => Math.abs(b - v) >= opts.thin))])].sort((a, b) => a - b);
  const xs = withExtra(cuts(segments.filter((s) => Math.abs(s.x2 - s.x1) < Math.abs(s.y2 - s.y1)).map((s) => (s.x1 + s.x2) / 2), W, opts.merge), extra?.xs, also.xs);
  const ys = withExtra(cuts(segments.filter((s) => Math.abs(s.x2 - s.x1) >= Math.abs(s.y2 - s.y1)).map((s) => (s.y1 + s.y2) / 2), H, opts.merge), extra?.ys, also.ys);
  const gw = xs.length - 1, gh = ys.length - 1, G = gw * gh;
  const colOf = new Int32Array(W), rowOf = new Int32Array(H);
  for (let c = 0; c < gw; c++) for (let x = xs[c]; x < xs[c + 1]; x++) colOf[x] = c;
  for (let r = 0; r < gh; r++) for (let y = ys[r]; y < ys[r + 1]; y++) rowOf[y] = r;

  // Per cell: pixels per room, outside, ink, blank.
  const K = roomCount + 3, OUT = roomCount + 1, INK = roomCount + 2, BLANK = 0;
  const count = new Int32Array(G * K);
  // Per cell, the box of its outside pixels.
  const outBox = new Int32Array(G * 4).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, l = labels[i];
    const k = l === OUTSIDE ? OUT : l > 0 ? l : ink[i] ? INK : BLANK;
    const c = rowOf[y] * gw + colOf[x];
    count[c * K + k]++;
    if (k !== OUT) continue;
    const b = c * 4;
    if (outBox[b] < 0) { outBox[b] = x; outBox[b + 1] = y; outBox[b + 2] = x; outBox[b + 3] = y; continue; }
    outBox[b] = Math.min(outBox[b], x); outBox[b + 1] = Math.min(outBox[b + 1], y);
    outBox[b + 2] = Math.max(outBox[b + 2], x); outBox[b + 3] = Math.max(outBox[b + 3], y);
  }
  if (!extra) {
    const more = outsideCuts(count, outBox, ink, W, xs, ys, K, OUT, INK, roomCount, opts.merge);
    if (more.xs.length || more.ys.length) return squareRoomsToLines(labels, ink, W, H, roomCount, segments, opts, more, also);
  }

  const owner = new Int32Array(G); // 0 none, else room index + 1
  const solid = new Uint8Array(G);
  const thinCell = (c: number) => xs[(c % gw) + 1] - xs[c % gw] < opts.thin || ys[((c / gw) | 0) + 1] - ys[(c / gw) | 0] < opts.thin;
  for (let c = 0; c < G; c++) {
    const base = c * K;
    let area = 0;
    for (let k = 0; k < K; k++) area += count[base + k];
    let best = 0, bestN = 0;
    for (let r = 1; r <= roomCount; r++) if (count[base + r] > bestN) { bestN = count[base + r]; best = r; }
    // A cell that is mostly ink is a wall's body, whatever floor touches its edge: a room ends at its walls' inner
    // faces (Gotlandsgatan 12 dec: a row of floor pixels along a filled wall gave the room the wall).
    if (count[base + INK] * 2 > area) { solid[c] = 1; continue; }
    if (best && bestN * 2 >= area - count[base + INK]) owner[c] = best;
  }

  // A pocket the growth never reached — floor walled in by a bed and a
  // wardrobe — is a cell with no room in it and nothing from outside, whose
  // neighbours are one room. One pass: chains of pockets are a closet, not floor.
  const pockets: [number, number][] = [];
  for (let c = 0; c < G; c++) {
    // A filled wall is no pocket of floor behind furniture, however wide it is drawn.
    if (owner[c] || thinCell(c) || solid[c]) continue;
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

/** A cell is mixed when both the outside and one room hold at least this share of its floor. */
const MIXED_SHARE = 0.2;
/** …and the outside then runs across at least this share of the cell: a facade's step, not a corner's speck. */
const ACROSS_SHARE = 0.8;

/** The wall along the outside's edge is drawn along at least this share of the cell. */
const WALLED_SHARE = 0.6;

/**
 * Cuts where a cell straddles the outside: a facade's step too short to be a long line (Treor's kitchen, 40 px at
 * the counter's end, 26 okt) left one cell half kitchen, half outdoors, and the kitchen squared out over the step.
 * The cut runs along the outside's inner edge, so the floor side is a cell of its own. Only where a wall stands
 * along that edge: outside that ran in through an open door (ho06's patio doors) is floor, and stays the room's.
 */
function outsideCuts(count: Int32Array, outBox: Int32Array, ink: Uint8Array, W: number, xs: number[], ys: number[], K: number, OUT: number, INK: number, roomCount: number, merge: number): { xs: number[]; ys: number[] } {
  const gw = xs.length - 1, gh = ys.length - 1;
  const more = { xs: [] as number[], ys: [] as number[] };
  const inside = (v: number, lo: number, hi: number) => v - lo >= merge && hi - v >= merge;
  // Ink within `merge` px of the edge at `at`, on the floor's side (`step` ±1), along most of [from, to).
  const walled = (horizontal: boolean, at: number, step: number, from: number, to: number) => {
    let hit = 0;
    for (let t = from; t < to; t++) {
      for (let d = 0; d <= merge; d++) {
        const v = at + step * d;
        if (ink[horizontal ? v * W + t : t * W + v]) { hit++; break; }
      }
    }
    return hit >= WALLED_SHARE * (to - from);
  };
  for (let c = 0; c < gw * gh; c++) {
    const base = c * K, b = c * 4;
    if (outBox[b] < 0) continue;
    let floor = 0, room = 0;
    for (let k = 0; k < K; k++) if (k !== INK) floor += count[base + k];
    for (let r = 1; r <= roomCount; r++) room = Math.max(room, count[base + r]);
    if (count[base + OUT] < MIXED_SHARE * floor || room < MIXED_SHARE * floor) continue;
    const x0 = xs[c % gw], x1 = xs[(c % gw) + 1], y0 = ys[(c / gw) | 0], y1 = ys[((c / gw) | 0) + 1];
    const [ox0, oy0, ox1, oy1] = [outBox[b], outBox[b + 1], outBox[b + 2] + 1, outBox[b + 3] + 1];
    if (ox1 - ox0 >= ACROSS_SHARE * (x1 - x0)) {
      if (oy0 === y0 && inside(oy1, y0, y1) && walled(true, oy1, 1, ox0, ox1)) more.ys.push(oy1);
      else if (oy1 === y1 && inside(oy0, y0, y1) && walled(true, oy0 - 1, -1, ox0, ox1)) more.ys.push(oy0);
    }
    if (oy1 - oy0 >= ACROSS_SHARE * (y1 - y0)) {
      if (ox0 === x0 && inside(ox1, x0, x1) && walled(false, ox1, 1, oy0, oy1)) more.xs.push(ox1);
      else if (ox1 === x1 && inside(ox0, x0, x1) && walled(false, ox0 - 1, -1, oy0, oy1)) more.xs.push(ox0);
    }
  }
  return more;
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
