/**
 * Rooms out of a HAND-DRAWN plan by seeded growth over the ink.
 *
 * A sketch has no wall pairs to find: walls wobble, furniture is drawn as
 * heavily as walls, doors are gaps. What a sketch does have is written room
 * names. So: one seed per room, where its name is written (the vision model
 * answers that — it can read, it cannot measure). Every seed grows through the
 * white at the same pace, slower the narrower the floor, so two rooms meet IN
 * the door between them, and furniture is just ink the growth flows around.
 * A closed white area no seed reaches is a room nobody named.
 *
 * Out: per room a rectilinear-ish outline, plus the lines where two rooms meet
 * without ink between them (doors, or passages when the meeting is long).
 * Pixels in, pixels out; the caller decides mm per pixel.
 *
 * Measured on four sketches (evals/run-floorplan-raster-seeds.mjs): the line
 * detector gets 0 of 4; this gets every named room. Printed estate-agent plans
 * keep the line detector — dimension lines inside their rooms wall the seeds in.
 *
 * Pure: no DOM, no Node APIs.
 */

import { extractRasterLines, otsu, toGray, type RasterImage } from './lines.ts';
import { squareRoomsToLines } from './cells.ts';
import { traceOutline, type Point } from '../vectorPlan/rooms.ts';

export interface RoomSeed {
  name: string;
  /** Where the room's name is written, pixels. */
  x: number;
  y: number;
}

export interface SeededRoom {
  name: string;
  /** True for a closed area no seed reached ("Rum utan namn"). */
  unnamed: boolean;
  /** Floor outline, pixels, clockwise in image space. */
  points: Point[];
  areaPx: number;
}

export interface MeetLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Rooms on each side: indexes into rooms, or -1 for outside. */
  a: number;
  b: number;
}

export interface SeededPlan {
  width: number;
  height: number;
  rooms: SeededRoom[];
  /** Two rooms (or a room and the outside) meeting across a door-wide gap. */
  doors: MeetLine[];
  /** Meeting across more than a door's width: an opening without a door. */
  passages: MeetLine[];
  /** Per pixel: 0 ink/unclaimed, -1 outside, else room index + 1. */
  labels: Int32Array;
}

export interface SeedOptions {
  threshold?: number;
  /** Floor wider than this share of the sheet counts as open (default 4 %). */
  capShare?: number;
  /** Slowdown near ink (default 3). */
  k?: number;
  /** Smallest unnamed room, share of the sheet (default 0.5 %). */
  minRoomShare?: number;
  /** Square each room to the sketch's long lines (default true; cells.ts). */
  straighten?: boolean;
  /**
   * A printed plan on a sheet (picturePlan.ts), not a sketch: keep the rooms
   * inside the plan's own walls (and, as a lab switch, lift a seed out of the
   * furniture its name is printed on). Off for sketches, which read right without it.
   */
  sheet?: boolean;
  /** Lab switches for the two sheet rules (evals only). */
  sheetRules?: { confine?: boolean; escape?: boolean };
}

/** 8-connected components of the ink: a building's walls hang together; a legend, a logo, a title block are islands. */
function inkComponents(wall: Uint8Array, W: number, H: number): Int32Array {
  const comp = new Int32Array(W * H);
  let next = 0;
  const stack: number[] = [];
  for (let s = 0; s < W * H; s++) {
    if (!wall[s] || comp[s]) continue;
    comp[s] = ++next;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (wall[j] && !comp[j]) {
          comp[j] = next;
          stack.push(j);
        }
      }
    }
  }
  return comp;
}

/**
 * One name written twice in one room ("KITCHEN" over the counter and again by the island) grows
 * two regions that meet in open floor: they are one room. Two rooms that share a name ("Sovrum",
 * "Master bed") have a wall between them and touch, if at all, only across a door: the contact
 * must be longer than `minContact` pixels. Region ids are seed index + 1, as in the growth.
 */
export function mergeSameNamed(label: Int32Array, seeds: { name: string }[], W: number, H: number, minContact: number): void {
  const key = seeds.map((s) => s.name.trim().toLowerCase());
  if (new Set(key).size === key.length) return;
  const contact = new Map<number, number>();
  const R = seeds.length + 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = label[y * W + x];
    if (a <= 0) continue;
    for (const j of [x + 1 < W ? y * W + x + 1 : -1, y + 1 < H ? (y + 1) * W + x : -1]) {
      const b = j >= 0 ? label[j] : 0;
      if (b <= 0 || b === a || key[a - 1] !== key[b - 1]) continue;
      const pair = Math.min(a, b) * R + Math.max(a, b);
      contact.set(pair, (contact.get(pair) ?? 0) + 1);
    }
  }
  const into = Array.from({ length: R }, (_, i) => i);
  const root = (i: number): number => (into[i] === i ? i : (into[i] = root(into[i])));
  for (const [pair, n] of contact) if (n >= minContact) into[root(pair % R)] = root(Math.floor(pair / R));
  for (let i = 0; i < W * H; i++) if (label[i] > 0) label[i] = root(label[i]);
}

/** 4-connected components of the free floor (inside `inside`), with their sizes. */
function floorComponents(wall: Uint8Array, inside: (i: number) => boolean, W: number, H: number): { comp: Int32Array; size: number[] } {
  const comp = new Int32Array(W * H);
  const size = [0];
  const stack: number[] = [];
  for (let s = 0; s < W * H; s++) {
    if (wall[s] || comp[s] || !inside(s)) continue;
    const id = size.length;
    size.push(0);
    comp[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      size[id]++;
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j >= 0 && !wall[j] && !comp[j] && inside(j)) {
          comp[j] = id;
          stack.push(j);
        }
      }
    }
  }
  return { comp, size };
}

const OUTSIDE = -1;

function neighbours(i: number, W: number, H: number): number[] {
  const x = i % W, y = (i / W) | 0;
  return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
}

/** Chamfer distance to the nearest ink pixel, capped. */
function distanceToInk(wall: Uint8Array, W: number, H: number, cap: number): Float32Array {
  const d = new Float32Array(W * H).fill(cap);
  for (let i = 0; i < W * H; i++) if (wall[i]) d[i] = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 1);
    if (y > 0) {
      v = Math.min(v, d[i - W] + 1);
      if (x > 0) v = Math.min(v, d[i - W - 1] + 1.4);
      if (x < W - 1) v = Math.min(v, d[i - W + 1] + 1.4);
    }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < H - 1) {
      v = Math.min(v, d[i + W] + 1);
      if (x < W - 1) v = Math.min(v, d[i + W + 1] + 1.4);
      if (x > 0) v = Math.min(v, d[i + W - 1] + 1.4);
    }
    d[i] = v;
  }
  return d;
}

/** Min-heap of (cost, pixel). */
class Heap {
  private i: number[] = [];
  private c: number[] = [];
  get size() {
    return this.i.length;
  }
  push(cost: number, px: number) {
    const { i, c } = this;
    i.push(px);
    c.push(cost);
    let k = i.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (c[p] <= c[k]) break;
      [i[p], i[k]] = [i[k], i[p]];
      [c[p], c[k]] = [c[k], c[p]];
      k = p;
    }
  }
  pop(): [number, number] {
    const { i, c } = this;
    const top: [number, number] = [i[0], c[0]];
    const li = i.pop()!, lc = c.pop()!;
    if (i.length) {
      i[0] = li;
      c[0] = lc;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < i.length && c[l] < c[m]) m = l;
        if (r < i.length && c[r] < c[m]) m = r;
        if (m === k) break;
        [i[m], i[k]] = [i[k], i[m]];
        [c[m], c[k]] = [c[k], c[m]];
        k = m;
      }
    }
    return top;
  }
}

export function seedRooms(img: RasterImage, seeds: RoomSeed[], options: SeedOptions = {}): SeededPlan {
  const W = img.width, H = img.height, N = W * H, S = Math.max(W, H);
  const gray = toGray(img);
  const thr = options.threshold ?? otsu(gray);

  // Ink, with a 1-px bridge over hairline breaks in a pen stroke.
  const ink = new Uint8Array(N);
  for (let i = 0; i < N; i++) ink[i] = gray[i] < thr ? 1 : 0;
  const r0 = Math.max(1, Math.round(0.002 * S));
  const wall = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (let dy = -r0; dy <= r0 && !v; dy++) for (let dx = -r0; dx <= r0; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < W && yy < H && ink[yy * W + xx]) {
        v = 1;
        break;
      }
    }
    wall[y * W + x] = v;
  }

  const cap = Math.round((options.capShare ?? 0.04) * S);
  const K = options.k ?? 3;
  const dist = distanceToInk(wall, W, H, cap);

  // Seeds: a written name sits on ink and in the clutter around it. Move to the
  // most open floor nearby, then climb to a local top of clearance, so the
  // first steps are not through a pocket between letters.
  const snap = (x: number, y: number): number | null => {
    const R = Math.round(0.03 * S);
    let best: number | null = null, bd = Infinity;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const i = yy * W + xx;
      if (wall[i]) continue;
      const d = -dist[i] + 0.15 * Math.hypot(dx, dy);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  const climb = (start: number): number => {
    let i = start;
    for (let n = 0; n < W + H; n++) {
      const x = i % W, y = (i / W) | 0;
      let best = i;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (dist[j] > dist[best]) best = j;
      }
      if (best === i) return i;
      i = best;
    }
    return i;
  };

  /**
   * A printed sheet (options.sheet). The plan is the ink island nearest most
   * seeds; everything beyond its frame is outside, held there by an outside
   * ring, so a hall open at the entrance stops at the plan instead of filling
   * the paper. A seed whose floor is a small pocket apart from the main floor
   * sits on furniture its name is printed on ("Sovrum 1" on the bed): it is
   * lifted to the nearest point of the main floor.
   */
  const confineToPlan = (at: (number | null)[]): (number | null)[] => {
    const comp = inkComponents(wall, W, H);
    const votes = new Map<number, number>();
    const R = Math.round(0.04 * S);
    // Every island within reach of a seed gets its vote: the nearest ink to a name is often its
    // own letters (a sketch's handwriting is islands of its own), but the walls around the room
    // are within reach of every seed. Ties go to the bigger island.
    const compSize = new Map<number, number>();
    for (let i = 0; i < N; i++) if (comp[i]) compSize.set(comp[i], (compSize.get(comp[i]) ?? 0) + 1);
    for (const i of at) {
      if (i == null) continue;
      const x0 = i % W, y0 = (i / W) | 0;
      const near = new Set<number>();
      for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) {
        const xx = x0 + dx, yy = y0 + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const c = comp[yy * W + xx];
        if (c) near.add(c);
      }
      for (const c of near) votes.set(c, (votes.get(c) ?? 0) + 1);
    }
    // Measured 2026-10-15 over the ten sale plans (total inside ±25 % of the written flat area):
    // confine 4/6 and it stops the 170 m² leak in 07; escape 1/6 — lifting a seed off the bed
    // let neighbours take the room. Escape stays off until a per-room facit says otherwise.
    const rules = { confine: true, escape: false, ...options.sheetRules };
    const plan = [...votes.entries()].sort((a, b) => b[1] - a[1] || (compSize.get(b[0]) ?? 0) - (compSize.get(a[0]) ?? 0))[0]?.[0];
    if (!plan) return at;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) {
      if (comp[i] !== plan) continue;
      const x = i % W, y = (i / W) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const m = Math.max(2, r0 * 2);
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
    if (!rules.confine) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
    else for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const onRing = (x === x0 || x === x1 || y === y0 || y === y1) && x >= x0 && x <= x1 && y >= y0 && y <= y1;
      if (onRing && !wall[i]) start(i, OUTSIDE);
      else if (x < x0 || x > x1 || y < y0 || y > y1) wall[i] = 1;
    }
    const inside = (i: number) => {
      const x = i % W, y = (i / W) | 0;
      return x > x0 && x < x1 && y > y0 && y < y1;
    };
    const floor = floorComponents(wall, inside, W, H);
    const count = new Map<number, number>();
    for (const i of at) if (i != null && floor.comp[i]) count.set(floor.comp[i], (count.get(floor.comp[i]) ?? 0) + 1);
    const main = [...count.entries()].sort((a, b) => b[1] - a[1] || floor.size[b[0]] - floor.size[a[0]])[0]?.[0];
    if (!main || !rules.escape) return at;
    return at.map((i) => {
      if (i == null) return i;
      const c = floor.comp[i];
      if (c === main || floor.size[c] * 6 > floor.size[main]) return i;
      // Ring outward from the seed until the main floor is met.
      const x0s = i % W, y0s = (i / W) | 0;
      for (let r = 1; r < S; r++) {
        let hit: number | null = null, hd = Infinity;
        for (let dy = -r; dy <= r; dy++) for (const dx of Math.abs(dy) === r ? Array.from({ length: 2 * r + 1 }, (_, k) => k - r) : [-r, r]) {
          const xx = x0s + dx, yy = y0s + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx;
          if (floor.comp[j] === main && dx * dx + dy * dy < hd) {
            hd = dx * dx + dy * dy;
            hit = j;
          }
        }
        if (hit != null) return hit;
      }
      return i;
    });
  };

  // label: 0 = none yet, OUTSIDE, or seed index + 1 (rooms numbered later).
  const label = new Int32Array(N);
  const cost = new Float64Array(N).fill(Infinity);
  const heap = new Heap();
  const starts: [number, number][] = [];
  const start = (i: number, l: number) => {
    cost[i] = 0;
    label[i] = l;
    heap.push(0, i);
    starts.push([i, l]);
  };
  // The sheet's corners belong to the outside, so a room open to the edge (a
  // porch, a deck) does not take the whole page.
  for (const [x, y] of [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]]) {
    const i = y * W + x;
    if (!wall[i]) start(i, OUTSIDE);
  }
  let snapped = seeds.map((s) => snap(Math.round(s.x), Math.round(s.y)));
  if (options.sheet) snapped = confineToPlan(snapped);
  snapped.forEach((j, k) => {
    if (j != null) start(climb(j), k + 1);
  });
  const flood = () => {
    while (heap.size) {
      const [i, c0] = heap.pop();
      if (c0 > cost[i]) continue;
      for (const j of neighbours(i, W, H)) {
        if (j < 0 || wall[j]) continue;
        const c = c0 + 1 + (K * cap) / Math.max(dist[j], 1);
        if (c < cost[j]) {
          cost[j] = c;
          label[j] = label[i];
          heap.push(c, j);
        }
      }
    }
  };
  flood();
  // A name printed on a piece of furniture inside a room another name grew into (KITCHEN on
  // the island of the family room): the name starts again just outside the piece, and the
  // two names share the open floor as they grow.
  const moved = seedsOutOfPockets(label, wall, W, H, seeds.length);
  if (moved.size) {
    label.fill(0);
    cost.fill(Infinity);
    for (const [i, l] of starts) {
      const at = l > 0 && moved.has(l) ? moved.get(l)! : i;
      cost[at] = 0;
      label[at] = l;
      heap.push(0, at);
    }
    flood();
  }

  // 6 % of the sheet: two bedrooms side by side on a sale plan touched over 4.4 % where both
  // leaked under the facade (Almas 09); the sketch's two KITCHEN labels meet over 8.4 %.
  mergeSameNamed(label, seeds, W, H, Math.round(0.06 * S));
  const names = seeds.map((s) => ({ name: s.name, unnamed: false }));
  findUnnamedRooms(label, wall, dist, W, H, (options.minRoomShare ?? 0.005) * N, names);
  liftNamesOffFurniture(label, wall, W, H, names);

  // Rooms: the floor includes the furniture standing on it, so first close
  // over furniture strokes and fill what they enclose; then drop the narrow
  // arms a growth pushes into a wall's hollow; keep the main piece.
  const close = Math.max(2, Math.round(0.012 * S));
  const arm = Math.max(2, Math.round(0.005 * S));
  const rooms: SeededRoom[] = [];
  const roomOf = new Int32Array(names.length + 1).fill(-1);
  const kept = new Int32Array(N);
  names.forEach((n, k) => {
    const id = k + 1;
    const mask = floorMask(label, id, W, H, close, arm);
    let area = 0;
    for (let i = 0; i < N; i++) if (mask[i]) area++;
    if (!area) return;
    const outline = squareOutline(mask, W, H, Math.max(2, Math.round(0.015 * S)));
    if (outline.length < 3) return;
    roomOf[id] = rooms.length;
    for (let i = 0; i < N; i++) if (mask[i] && !kept[i]) kept[i] = rooms.length + 1;
    rooms.push({ name: n.name, unnamed: n.unnamed, points: outline, areaPx: area });
  });

  // Final labels in room numbering; arms trimmed off count as no room.
  const labels = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const l = label[i];
    labels[i] = l === OUTSIDE ? OUTSIDE : l > 0 && roomOf[l] >= 0 && kept[i] === roomOf[l] + 1 ? roomOf[l] + 1 : 0;
  }
  const { doors, passages } = meetLines(labels, W, H, Math.round(0.07 * S));
  if (options.straighten ?? true) {
    // The squaring votes on each room's FLOOR (furniture filled in), not on
    // where the growth flowed: a bed is floor of the bedroom.
    const floor = new Int32Array(N);
    for (let i = 0; i < N; i++) floor[i] = kept[i] ? kept[i] : label[i] === OUTSIDE ? OUTSIDE : 0;
    straighten(img, rooms, floor, ink, W, H, thr);
  }
  return { width: W, height: H, rooms, doors, passages, labels };
}

/**
 * Rooms squared to the sketch's long lines (cells.ts). A squared outline that
 * lost or gained too much against the grown floor is a cut gone wrong — the
 * room keeps its grown outline then.
 */
function straighten(img: RasterImage, rooms: SeededRoom[], floor: Int32Array, ink: Uint8Array, W: number, H: number, thr: number) {
  const S = Math.max(W, H);
  const { segments } = extractRasterLines(img, { threshold: thr, minLen: Math.round(0.05 * S), dashes: false, diagonals: false });
  const { outlines, claimedBy } = squareRoomsToLines(floor, ink, W, H, rooms.length, segments, {
    merge: Math.max(2, Math.round(0.006 * S)),
    thin: Math.max(3, Math.round(0.012 * S)),
  });
  // A squared room that took a large share of a neighbour's floor (a pantry
  // drawn as a few strokes inside the nook's cells) is a cut gone wrong too.
  const N = W * H, R = rooms.length;
  const took = new Int32Array((R + 1) * (R + 1));
  for (let i = 0; i < N; i++) if (floor[i] > 0 && claimedBy[i] && claimedBy[i] !== floor[i]) took[claimedBy[i] * (R + 1) + floor[i]]++;
  const fallback: number[] = [];
  outlines.forEach((pts, k) => {
    const ratio = pts ? polygonAreaPx(pts) / rooms[k].areaPx : 0;
    let thief = false;
    for (let o = 0; o < R; o++) if (took[(k + 1) * (R + 1) + o + 1] > 0.3 * rooms[o].areaPx) thief = true;
    if (ratio > 0.5 && ratio < 2 && !thief) rooms[k].points = pts!;
    else fallback.push(k);
  });
  if (!fallback.length) return;
  // A room the cuts could not square keeps its grown floor — minus whatever a
  // squared neighbour now covers, so no two rooms overlap.
  const cell = Math.max(2, Math.round(0.015 * S));
  const dropped = new Set(fallback.map((k) => k + 1));
  for (const k of fallback) {
    const mask = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const c = claimedBy[i];
      mask[i] = floor[i] === k + 1 && (!c || c === k + 1 || dropped.has(c)) ? 1 : 0;
    }
    const pts = squareOutline(mask, W, H, cell);
    if (pts.length >= 3) rooms[k].points = pts;
  }
}

function polygonAreaPx(pts: Point[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/**
 * A closed white area no seed reached is a room nobody named — a hall behind a
 * drawn door, the main room of a sketch where only the garage is written. Not:
 * the paper inside a drawn frame (spans most of the sheet), a wall's hollow
 * (narrow everywhere), furniture or a closet drawn inside one room (meets only
 * that room across the ink).
 */
function findUnnamedRooms(
  label: Int32Array,
  wall: Uint8Array,
  dist: Float32Array,
  W: number,
  H: number,
  minPx: number,
  names: { name: string; unnamed: boolean }[]
) {
  const N = W * H, S = Math.max(W, H);
  // Each grown room's box: a closed area lying inside one is the room's furniture when the room
  // is on three of its four sides, or when it is drawn full of lines (a bed's pillows and sheet,
  // a sofa's cushions). A bed against the facade sees the outside across the wall, so the touch
  // test alone keeps it. An empty closet in the room's corner is a room.
  const named = names.length;
  const box = Array.from({ length: named + 1 }, () => ({ x0: W, y0: H, x1: -1, y1: -1 }));
  for (let i = 0; i < N; i++) {
    const l = label[i];
    if (l <= 0 || l > named) continue;
    const b = box[l], x = i % W, y = (i / W) | 0;
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  const seen = new Uint8Array(N);
  const stack = new Int32Array(N);
  for (let s0 = 0; s0 < N; s0++) {
    if (seen[s0] || wall[s0] || label[s0]) continue;
    let sp = 0, border = false;
    const px: number[] = [];
    stack[sp++] = s0;
    seen[s0] = 1;
    while (sp) {
      const i = stack[--sp];
      px.push(i);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
      for (const j of neighbours(i, W, H)) if (j >= 0 && !seen[j] && !wall[j] && !label[j]) {
        seen[j] = 1;
        stack[sp++] = j;
      }
    }
    if (border || px.length < minPx) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, open = 0;
    for (const i of px) {
      const x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      open = Math.max(open, dist[i]);
    }
    if (x1 - x0 > 0.75 * W && y1 - y0 > 0.75 * H) continue;
    if (open < 0.015 * S) continue;
    const touch = touchesAcrossInk(px, label, wall, W, H, Math.max(4, Math.round(0.025 * S)));
    if (touch.size <= 1 && !touch.has(OUTSIDE)) continue;
    const sides = sidesAcrossInk(px, label, wall, W, H, Math.max(4, Math.round(0.025 * S)));
    const drawnIn = inkInside(wall, W, x0, y0, x1, y1) >= FURNITURE_INK;
    const host = [...touch].find(
      (l) =>
        l > 0 && l <= named && box[l].x0 <= x0 && box[l].x1 >= x1 && box[l].y0 <= y0 && box[l].y1 >= y1 &&
        (drawnIn || sides.filter((v) => v === l).length >= 3),
    );
    if (host) {
      for (const i of px) label[i] = host;
      continue;
    }
    names.push({ name: '', unnamed: true });
    for (const i of px) label[i] = names.length;
  }
}

/** The regions a set of floor pixels sees across the ink around it, looking up to `reach` pixels through it. */
function touchesAcrossInk(px: number[], label: Int32Array, wall: Uint8Array, W: number, H: number, reach: number): Set<number> {
  const touch = new Set<number>();
  for (const i of px) {
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx0 = x + dx, yy0 = y + dy;
      if (xx0 < 0 || yy0 < 0 || xx0 >= W || yy0 >= H || !wall[yy0 * W + xx0]) continue;
      for (let k = 2; k <= reach; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) {
          touch.add(OUTSIDE);
          break;
        }
        const j = yy * W + xx;
        if (wall[j]) continue;
        if (label[j] !== label[i]) touch.add(label[j]);
        break;
      }
    }
  }
  return touch;
}

/** Share of ink inside an area's box, its edges left out: furniture is drawn full of lines, a closet is empty. */
const FURNITURE_INK = 0.06;
function inkInside(wall: Uint8Array, W: number, x0: number, y0: number, x1: number, y1: number): number {
  let ink = 0, n = 0;
  for (let y = y0 + 2; y <= y1 - 2; y++) for (let x = x0 + 2; x <= x1 - 2; x++) {
    n++;
    if (wall[y * W + x]) ink++;
  }
  return n ? ink / n : 0;
}

/** Per side of an area (right, left, down, up): the region most of that side sees across the ink. */
function sidesAcrossInk(px: number[], label: Int32Array, wall: Uint8Array, W: number, H: number, reach: number): number[] {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.map(([dx, dy]) => {
    const votes = new Map<number, number>();
    for (const i of px) {
      const x = i % W, y = (i / W) | 0;
      const xx0 = x + dx, yy0 = y + dy;
      if (xx0 < 0 || yy0 < 0 || xx0 >= W || yy0 >= H || !wall[yy0 * W + xx0]) continue;
      // A ray still in ink at `reach` saw nothing and does not vote; one leaving the sheet saw the outside.
      let hit: number | null = null;
      for (let k = 2; k <= reach; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) {
          hit = OUTSIDE;
          break;
        }
        const j = yy * W + xx;
        if (wall[j]) continue;
        hit = label[j];
        break;
      }
      // Its own floor again (across a pillow line) or unclaimed white (inside other furniture) says nothing.
      if (hit !== null && hit !== 0 && hit !== label[i]) votes.set(hit, (votes.get(hit) ?? 0) + 1);
    }
    return [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  });
}

/**
 * Named regions that are a pocket inside ONE other named region (all they see across their ink
 * is that region, on three sides at least, and it is at least four times their size): for each, the pixel of the
 * surrounding region nearest the pocket's middle, where its seed starts again. Keyed by region id.
 */
function seedsOutOfPockets(label: Int32Array, wall: Uint8Array, W: number, H: number, named: number): Map<number, number> {
  const N = W * H, S = Math.max(W, H);
  const pixels: number[][] = Array.from({ length: named }, () => []);
  for (let i = 0; i < N; i++) if (label[i] > 0 && label[i] <= named) pixels[label[i] - 1].push(i);
  const reach = Math.max(4, Math.round(0.025 * S));
  const moved = new Map<number, number>();
  pixels.forEach((px, k) => {
    if (!px.length) return;
    const touch = [...touchesAcrossInk(px, label, wall, W, H, reach)].filter((l) => l !== 0);
    if (touch.length !== 1 || touch[0] <= 0 || touch[0] > named || pixels[touch[0] - 1].length < 4 * px.length) return;
    const host = touch[0];
    // Furniture stands in the room: the room on three sides at least (a WC bowl whose room
    // nobody reached sees unclaimed floor around it, and its name must not jump the wall).
    if (sidesAcrossInk(px, label, wall, W, H, reach).filter((l) => l === host).length < 3) return;
    const cx = px.reduce((a, i) => a + (i % W), 0) / px.length, cy = px.reduce((a, i) => a + ((i / W) | 0), 0) / px.length;
    let best = -1, bd = Infinity;
    for (const i of pixels[host - 1]) {
      const d = (i % W - cx) ** 2 + (((i / W) | 0) - cy) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) moved.set(k + 1, best);
  });
  return moved;
}

/**
 * A name printed on furniture ("Informal living" across the island, "Sovrum" on the bed) grows
 * only the pocket inside the drawn piece, and the room around it ends up unnamed. A named region
 * that sees nothing but one larger unnamed region across its ink lies inside it: the name moves
 * to the room, and the pocket becomes its floor (furniture stands on the floor).
 */
function liftNamesOffFurniture(label: Int32Array, wall: Uint8Array, W: number, H: number, names: { name: string; unnamed: boolean }[]) {
  const N = W * H, S = Math.max(W, H);
  const pixels: number[][] = names.map(() => []);
  for (let i = 0; i < N; i++) if (label[i] > 0) pixels[label[i] - 1].push(i);
  const reach = Math.max(4, Math.round(0.025 * S));
  names.forEach((n, k) => {
    if (n.unnamed || !pixels[k].length) return;
    // Unclaimed white (0) is a pocket in other furniture; it says nothing about where the room is.
    const touch = [...touchesAcrossInk(pixels[k], label, wall, W, H, reach)].filter((l) => l !== 0);
    if (touch.length !== 1) return;
    const u = touch[0];
    if (u <= 0 || !names[u - 1].unnamed || pixels[u - 1].length < 2 * pixels[k].length) return;
    names[u - 1] = { name: n.name, unnamed: false };
    names[k] = { name: n.name, unnamed: true };
    for (const i of pixels[k]) label[i] = u;
    pixels[u - 1].push(...pixels[k]);
    pixels[k] = [];
  });
}

function orthoHull(m: Uint8Array, label: Int32Array, id: number, W: number, H: number) {
  const free = (i: number) => !(label[i] && label[i] !== id);
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (let y = 0; y < H; y++) {
      let a = -1, b = -1;
      for (let x = 0; x < W; x++) if (m[y * W + x]) { if (a < 0) a = x; b = x; }
      if (a < 0) continue;
      // Fill the gaps between pieces of this row, unless another room is in the gap.
      let x = a;
      while (x <= b) {
        if (m[y * W + x]) { x++; continue; }
        let e = x; while (e <= b && !m[y * W + e]) e++;
        let ok = true; for (let k = x; k < e; k++) if (!free(y * W + k)) { ok = false; break; }
        if (ok) { for (let k = x; k < e; k++) m[y * W + k] = 1; changed = true; }
        x = e;
      }
    }
    for (let x = 0; x < W; x++) {
      let a = -1, b = -1;
      for (let y = 0; y < H; y++) if (m[y * W + x]) { if (a < 0) a = y; b = y; }
      if (a < 0) continue;
      let y = a;
      while (y <= b) {
        if (m[y * W + x]) { y++; continue; }
        let e = y; while (e <= b && !m[e * W + x]) e++;
        let ok = true; for (let k = y; k < e; k++) if (!free(k * W + x)) { ok = false; break; }
        if (ok) { for (let k = y; k < e; k++) m[k * W + x] = 1; changed = true; }
        y = e;
      }
    }
    if (!changed) break;
  }
}

/**
 * The outline of a mask on a coarse grid: a cell is floor when most of it is.
 * Rectilinear by construction — a sketched wall a few degrees off square
 * becomes a straight wall, not a sawn diagonal.
 */
function squareOutline(mask: Int32Array, W: number, H: number, cell: number): Point[] {
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  const grid = new Int32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let n = 0, on = 0;
    for (let y = gy * cell; y < Math.min(H, (gy + 1) * cell); y++) for (let x = gx * cell; x < Math.min(W, (gx + 1) * cell); x++) {
      n++;
      if (mask[y * W + x]) on++;
    }
    grid[gy * gw + gx] = on * 2 >= n ? 1 : 0;
  }
  return traceOutline(grid, gw, gh, 1).map((p) => ({ x: Math.min(W, p.x * cell), y: Math.min(H, p.y * cell) }));
}

/** Grow (or, with grow = false, shrink) a mask by r pixels. */
function morph(mask: Uint8Array, W: number, H: number, r: number, grow: boolean): Uint8Array {
  const N = W * H;
  const src = new Uint8Array(N);
  // Distance from the pixels that stay put: the mask when growing, its outside when shrinking.
  for (let i = 0; i < N; i++) src[i] = grow ? mask[i] : mask[i] ? 0 : 1;
  const d = distanceToInk(src, W, H, r + 2);
  const out = new Uint8Array(N);
  for (let i = 0; i < N; i++) out[i] = grow ? (d[i] <= r ? 1 : 0) : (d[i] > r ? 1 : 0);
  return out;
}

/**
 * The floor of region `id`: closed over furniture strokes and holes filled
 * (furniture stands on the floor), arms narrower than 2·arm removed, and only
 * the largest piece kept.
 */
function floorMask(label: Int32Array, id: number, W: number, H: number, close: number, arm: number): Int32Array {
  const N = W * H;
  let m: Uint8Array = new Uint8Array(N);
  for (let i = 0; i < N; i++) m[i] = label[i] === id ? 1 : 0;
  // Closing: grow then shrink — bridges strokes thinner than 2·close.
  m = morph(morph(m, W, H, close, true), W, H, close, false);
  // A closing may not take what other regions own.
  for (let i = 0; i < N; i++) if (label[i] && label[i] !== id) m[i] = 0;
  // Fill holes: whatever the outside cannot reach without crossing the mask.
  const reach = new Uint8Array(N);
  const stack: number[] = [];
  for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { const i = y * W + x; if (!m[i] && !reach[i]) { reach[i] = 1; stack.push(i); } }
  for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { const i = y * W + x; if (!m[i] && !reach[i]) { reach[i] = 1; stack.push(i); } }
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of neighbours(i, W, H)) if (j >= 0 && !m[j] && !reach[j]) { reach[j] = 1; stack.push(j); }
  }
  for (let i = 0; i < N; i++) if (!reach[i] && !(label[i] && label[i] !== id)) m[i] = 1;
  // Opening: shrink then grow — drops arms into a wall's hollow.
  const opened = morph(morph(m, W, H, arm, false), W, H, arm, true);
  for (let i = 0; i < N; i++) opened[i] = opened[i] && m[i] ? 1 : 0;
  // Rooms in a plan are rectilinear: make every row and column of the room
  // one unbroken run (an orthogonal hull), so a bed or a counter against the
  // wall is floor of the room, not a notch in it. Never into another room.
  orthoHull(opened, label, id, W, H);
  // Largest piece.
  const comp = new Int32Array(N);
  let best = 0, bestSize = 0, next = 0;
  for (let s0 = 0; s0 < N; s0++) {
    if (!opened[s0] || comp[s0]) continue;
    const c = ++next;
    let size = 0;
    const st = [s0];
    comp[s0] = c;
    while (st.length) {
      const i = st.pop()!;
      size++;
      for (const j of neighbours(i, W, H)) if (j >= 0 && opened[j] && !comp[j]) { comp[j] = c; st.push(j); }
    }
    if (size > bestSize) { bestSize = size; best = c; }
  }
  const out = new Int32Array(N);
  for (let i = 0; i < N; i++) out[i] = comp[i] === best && best ? 1 : 0;
  return out;
}

/**
 * Where two regions touch with no ink between them: the line they meet on.
 * Pixel pairs are grouped per pair of regions and per run; a run as long as a
 * door is a door, longer is a passage (an open plan, a wide opening).
 */
function meetLines(labels: Int32Array, W: number, H: number, doorMax: number): { doors: MeetLine[]; passages: MeetLine[] } {
  const groups = new Map<string, Point[]>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = labels[y * W + x];
    if (!a) continue;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (x + dx >= W || y + dy >= H) continue;
      const b = labels[(y + dy) * W + x + dx];
      if (!b || b === a) continue;
      if (a === OUTSIDE && b === OUTSIDE) continue;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push({ x: x + dx / 2 + 0.5, y: y + dy / 2 + 0.5 });
    }
  }
  const doors: MeetLine[] = [], passages: MeetLine[] = [];
  for (const [key, pts] of groups) {
    const [a, b] = key.split('|').map(Number);
    // Split into runs: points further apart than a few pixels are another opening.
    for (const run of clusters(pts, 4)) {
      if (run.length < 3) continue;
      const line = squareUp(principalLine(run));
      const len = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
      const m: MeetLine = { ...line, a: a === OUTSIDE ? -1 : a - 1, b: b === OUTSIDE ? -1 : b - 1 };
      (len <= doorMax ? doors : passages).push(m);
    }
  }
  return { doors, passages };
}

/** A sketched line within 10° of an axis is that axis (walls are squared the same way). */
function squareUp(l: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L = Math.hypot(dx, dy);
  const mx = (l.x1 + l.x2) / 2, my = (l.y1 + l.y2) / 2, sin10 = Math.sin((10 * Math.PI) / 180);
  if (Math.abs(dy) <= L * sin10) return { x1: mx - L / 2, y1: my, x2: mx + L / 2, y2: my };
  if (Math.abs(dx) <= L * sin10) return { x1: mx, y1: my - L / 2, x2: mx, y2: my + L / 2 };
  return l;
}

function clusters(pts: Point[], gap: number): Point[][] {
  const out: Point[][] = [];
  const left = new Set(pts.map((_, i) => i));
  const cell = (p: Point) => `${Math.floor(p.x / gap)},${Math.floor(p.y / gap)}`;
  const grid = new Map<string, number[]>();
  pts.forEach((p, i) => {
    const k = cell(p);
    const g = grid.get(k);
    if (g) g.push(i);
    else grid.set(k, [i]);
  });
  for (const s of pts.keys()) {
    if (!left.has(s)) continue;
    left.delete(s);
    const run = [pts[s]];
    const queue = [s];
    while (queue.length) {
      const i = queue.pop()!;
      const cx = Math.floor(pts[i].x / gap), cy = Math.floor(pts[i].y / gap);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (!left.has(j) || Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y) > gap) continue;
          left.delete(j);
          run.push(pts[j]);
          queue.push(j);
        }
      }
    }
    out.push(run);
  }
  return out;
}

/** The segment a cloud of points lies along (principal axis, end to end). */
function principalLine(pts: Point[]): { x1: number; y1: number; x2: number; y2: number } {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) {
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(ang), uy = Math.sin(ang);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) {
    const t = (p.x - mx) * ux + (p.y - my) * uy;
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return { x1: mx + ux * lo, y1: my + uy * lo, x2: mx + ux * hi, y2: my + uy * hi };
}
