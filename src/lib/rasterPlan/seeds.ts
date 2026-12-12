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
import { removeFloorGrid } from './floorGrid.ts';
import { dropThinInk, fillHollowWalls, squareFilter } from './hollowWalls.ts';
import { roomTypeFromName, type RoomType } from '../../components/floormap/utils/roomType.ts';
import { closeWindowGaps, lineMarks, type WindowGap } from './windowGaps.ts';
import { closeSwingDoors, doorsInWalls, doorways, leakedDoors, meetAtWallEnds, roomsBeside, stillParts, type WallGap } from './doorGaps.ts';

/** The widest floor tile looked for is at least this many pixels apart. */
const MIN_TILE_PX = 6;
/** An ink island at least this share of the sheet across can be the plan; a smaller one is a word. */
const PLAN_MIN_SPAN = 0.08;
/** How far a name reaches for its plan when only its own letters are near. */
const FAR_REACH = 0.25;
/**
 * A plan whose walls break into islands at every window (a broker's plan) is every island two
 * names reach and at least this share of the voted one's size, not the voted one alone.
 * Measured 19 Oct 2026: Killinge Bottenplan 8 → 11 rooms, row house 09 7 → 9, the other
 * sale plans and the seven sketches unchanged.
 */
const PLAN_UNION = 0.2;
import { traceOutline, type Point } from '../vectorPlan/rooms.ts';
import { OUTSIDE, clusters, findUnnamedRooms, growPocketsIntoUnclaimed, liftNamesOffFurniture, neighbours, seedsOutOfPockets, splitAtNecks, type RegionName } from './regions.ts';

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
  /** The seed whose name the room carries (index into the seeds): two rooms may share a name. */
  seed?: number;
  /** A piece cut off at a neck: the room it ran out from (index into rooms). */
  cutFrom?: number;
  /** Names of rooms merged into this one (two names in one open floor), with where they are written, px. */
  alsoNamed?: { name: string; x: number; y: number }[];
}

export interface MeetLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Rooms on each side: indexes into rooms, or -1 for outside. */
  a: number;
  b: number;
  /** The neck a room was cut at, between the cut-off piece and its room: no way in of its own. */
  neck?: boolean;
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
  /** Window gaps closed in the walls before the rooms grew (windowGaps.ts), px. */
  windows: WindowGap[];
  /** Doors closed in the walls before the rooms grew (their swing drawn): wall, with a door in it, px. */
  shut: WindowGap[];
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
  /**
   * Rooms grown far past their kind's size (a laundry that ran out into the hall): seed indexes
   * whose region is cut at the first door-wide neck from the seed; the rest becomes unnamed
   * halls. Necks narrower than 2·neckPx; pieces under minPiecePx stay with the room; a cut that
   * would leave the name less than minKeepPx (its seed sat in a pocket) is not made.
   */
  split?: { seeds: { seed: number; minKeepPx: number }[]; neckPx: number; minPiecePx: number };
  /** Doorways a room ran out through, closed before growing again (doorGaps.ts `leakedDoors`); set by the second pass. */
  shut?: WallGap[];
  /** The shut doorways were checked: each has a room on both sides after growing again. */
  shutChecked?: boolean;
  /** Lab switches for the two sheet rules (evals only). */
  sheetRules?: { confine?: boolean; escape?: boolean; union?: number };
  /** Close window gaps in thick walls (default true; windowGaps.ts). */
  windows?: boolean;
  /**
   * A broker's picture (a screenshot, an exported sale plan): its walls are read before its rooms
   * (hollowWalls.ts) and the thin pen's furniture, names and swings stand on the floor, not in the
   * rooms' way. A PDF read as a picture keeps reading every line as drawn.
   */
  thinPen?: boolean;
  /** Second pass of a broker's picture: the thin lines that parted two named rooms in the first (`dividersBetweenRooms`). */
  keepThin?: Uint8Array;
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
  // A printed plan's hollow walls (two thin lines) become thick ink, the way every rule below reads a wall.
  if (options.thinPen) fillHollowWalls(ink, W, H, gray);
  const gaps = options.windows !== false ? closeWindowGaps(ink, gray, W, H, thr) : { windows: [], doors: [] };
  // A door standing open with its swing drawn (doorGaps.ts): closed, so no room runs out through it.
  const swung = options.windows !== false ? closeSwingDoors(ink, W, H, lineMarks(gray, W, H, thr)) : { doors: [], windows: [] };
  for (const { box: [x0, y0, x1, y1] } of options.shut ?? []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ink[y * W + x] = 1;
  removeFloorGrid(ink, W, H, Math.max(MIN_TILE_PX, Math.round(0.015 * S)));
  // Furniture, names and swings are drawn thin: the rooms grow under them, only walls part rooms.
  // What the drawing draws, faint lines too (a knee wall drawn grey, ho07): no room merges across it.
  const drawn = options.thinPen ? ink.map((v, i) => (v || gray[i] < FAINT_LINE ? 1 : 0)) : null;
  // Second pass on a printed plan (`keepThin` from the first): the thin pen dropped but for the lines
  // that parted two named rooms the first time, and every doorway shut before anything grows.
  // First pass of a broker's picture: every doorway shut from the start, so the rooms the dividers
  // are read from have not run out through their doors (Treor's bedroom into the hall).
  if (options.thinPen && !options.keepThin && !options.shut) {
    const probe = ink.slice();
    if (dropThinInk(probe, W, H)) {
      const shut = doorways(probe, W, H);
      if (shut.length) return seedRooms(img, seeds, { ...options, shut });
    }
  }
  const thinDropped = options.thinPen && options.keepThin ? dropThinInk(ink, W, H) : false;
  if (thinDropped && options.keepThin) {
    for (let i = 0; i < N; i++) if (options.keepThin[i]) ink[i] = 1;
    if (!options.shut) {
      const shut = doorways(ink, W, H);
      if (shut.length) return seedRooms(img, seeds, { ...options, shut });
    }
  }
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
    const span = new Map<number, [number, number, number, number]>();
    for (let i = 0; i < N; i++) {
      const c = comp[i];
      if (!c) continue;
      const x = i % W, y = (i / W) | 0, b = span.get(c);
      if (!b) span.set(c, [x, y, x, y]);
      else { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    }
    const isPlanSized = (c: number) => {
      const b = span.get(c)!;
      return Math.max(b[2] - b[0], b[3] - b[1]) >= PLAN_MIN_SPAN * S;
    };
    const vote = (reach: number, only?: (c: number) => boolean) => {
      for (const i of at) {
        if (i == null) continue;
        const x0 = i % W, y0 = (i / W) | 0;
        const near = new Set<number>();
        const step = Math.max(2, Math.round(reach / 40));
        for (let dy = -reach; dy <= reach; dy += step) for (let dx = -reach; dx <= reach; dx += step) {
          const xx = x0 + dx, yy = y0 + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const c = comp[yy * W + xx];
          if (c && (!only || only(c))) near.add(c);
        }
        for (const c of near) votes.set(c, (votes.get(c) ?? 0) + 1);
      }
    };
    vote(R);
    // Names in the middle of big rooms (an attic's two names, Killinge Vind) reach only their own
    // letters: an island that small is a word, not a plan, so the vote goes out further and only
    // islands the size of a plan count.
    const top = [...votes.entries()].sort((a, b) => b[1] - a[1] || (compSize.get(b[0]) ?? 0) - (compSize.get(a[0]) ?? 0))[0]?.[0];
    if (top !== undefined && !isPlanSized(top)) {
      votes.clear();
      vote(FAR_REACH * S | 0, isPlanSized);
    }
    // Measured 2026-10-15 over the ten sale plans (total inside ±25 % of the written flat area):
    // confine 4/6 and it stops the 170 m² leak in 07; escape 1/6 — lifting a seed off the bed
    // let neighbours take the room. Escape stays off until a per-room facit says otherwise.
    const rules: { confine?: boolean; escape?: boolean; union?: number } = { confine: true, escape: false, union: PLAN_UNION, ...options.sheetRules };
    const plan = [...votes.entries()].sort((a, b) => b[1] - a[1] || (compSize.get(b[0]) ?? 0) - (compSize.get(a[0]) ?? 0))[0]?.[0];
    if (!plan) return at;
    const inPlan = new Set<number>([plan]);
    if (rules.union) {
      const big = (compSize.get(plan) ?? 0) * rules.union;
      for (const [c, v] of votes) if (v >= 2 && (compSize.get(c) ?? 0) >= big) inPlan.add(c);
    }
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) {
      if (!inPlan.has(comp[i])) continue;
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

  // A fixture's pocket is at most 0.3 % of the sheet (a WC bowl, ~2 m² of a sale plan in
  // 1:100 on A4); a small room (a WC) about a fortieth of the sheet.
  growPocketsIntoUnclaimed(label, wall, W, H, seeds.length, Math.round(0.003 * N), Math.round(0.025 * N));
  const names: RegionName[] = seeds.map((s, k) => ({ name: s.name, unnamed: false, seed: k }));
  if (options.split?.seeds.length) {
    const seedAt = new Map<number, number>();
    for (const [i, l] of starts) if (l > 0) seedAt.set(l, moved.get(l) ?? i);
    for (const { seed: k, minKeepPx } of options.split.seeds) {
      const at = seedAt.get(k + 1);
      if (at !== undefined) splitAtNecks(label, dist, W, H, k + 1, at, Math.min(options.split.neckPx, 0.8 * cap), options.split.minPiecePx, minKeepPx, names);
    }
  }
  // Two rooms that met on open floor past an opening meet in the wall's line instead (doorGaps.ts).
  const grewFrom = new Map<number, number>();
  for (const [i, l] of starts) if (l > 0) grewFrom.set(l, moved.get(l) ?? i);
  const metIn = meetAtWallEnds(label, ink, W, H, grewFrom);
  findUnnamedRooms(label, wall, dist, W, H, (options.minRoomShare ?? 0.005) * N, names);
  liftNamesOffFurniture(label, wall, W, H, names);
  // Two names in one open floor (Matplats and Vardagsrum, Treor) are one room, as the architect
  // drew it (Carl 2026-10-19): only a wall, a door or a drawn line parts rooms.
  const merged = thinDropped && drawn ? mergeOpenFloors(label, W, H, names, drawn) : new Map<number, number[]>();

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
    const from = n.cutFrom !== undefined ? roomOf[n.cutFrom] : -1;
    const also = merged.get(id)?.map((k2) => ({ name: seeds[k2].name, x: seeds[k2].x, y: seeds[k2].y }));
    rooms.push({ name: n.name, unnamed: n.unnamed, points: outline, areaPx: area, ...(n.seed !== undefined && !n.unnamed ? { seed: n.seed } : {}), ...(from >= 0 ? { cutFrom: from } : {}), ...(also?.length ? { alsoNamed: also } : {}) });
  });

  // Final labels in room numbering; arms trimmed off count as no room.
  const labels = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const l = label[i];
    labels[i] = l === OUTSIDE ? OUTSIDE : l > 0 && roomOf[l] >= 0 && kept[i] === roomOf[l] + 1 ? roomOf[l] + 1 : 0;
  }
  // A room on both sides of a doorway ran out through its own open door into a hall nobody named
  // (Killinge's bedroom took the stair hall): grown again with the doorway shut, the hall is its own.
  // On a printed plan whose walls were read (thin pen dropped) every doorway is shut, not only the
  // leaked ones: the hall behind a door is a room of its own (Treor's corridor, ho08's hall).
  // First pass on a printed plan: grown on every line drawn. The thin lines that parted two named
  // rooms (a thin partition wall, a knee wall) are kept for the second pass; a counter's front or a
  // wardrobe's side bordered one room and a nameless pocket, and go. A plan drawn all thin keeps this pass.
  if (options.thinPen && !options.keepThin && options.windows !== false) {
    const keepThin = dividersBetweenRooms(ink, label, names, W, H, r0 + 2);
    if (keepThin) return seedRooms(img, seeds, { ...options, keepThin });
  }
  if (!options.shut && !thinDropped && options.windows !== false) {
    const shut = leakedDoors(ink, labels, W, H);
    if (shut.length) return seedRooms(img, seeds, { ...options, shut });
  }
  // A doorway is kept shut only where it now parts two rooms; one that cut a room's floor off into
  // nothing (an open plan's pier, sale plan 01) is opened again.
  if (options.shut?.length && !options.shutChecked) {
    const parts = options.shut.filter((g) => stillParts(g, labels, W, H, OUTSIDE));
    if (parts.length < options.shut.length) return seedRooms(img, seeds, { ...options, shut: parts, shutChecked: true });
  }
  const met = meetLines(labels, W, H, Math.round(0.07 * S));
  const passages = met.passages;
  // Doors straight across the walls, and a window with a room on both sides is a door between them.
  // A gap in the outer wall kept shut while the rooms grew is read as the window reading would have read it open.
  const toOutside = (options.shut ?? []).filter((g) => roomsBeside(g, labels, W, H) === null).map(({ box: _box, ...g }) => g);
  const glass = [...gaps.windows, ...swung.windows, ...toOutside];
  // A doorway shut for the second growth is a door between what grew on its two sides.
  // Only a doorway between two rooms is a door here: one kept shut to the outside held a room in while it grew (the
  // front door), but a gap in the outer wall is as often a window, and the window reading says which.
  const shut = [...gaps.doors, ...swung.doors, ...(options.shut ?? []).filter((g) => roomsBeside(g, labels, W, H) !== null).map(({ box: _box, ...g }) => ({ ...g, doorway: true }))];
  const { doors, between } = doorsInWalls(glass, shut, ink, labels, W, H, met.doors);
  const windows = glass.filter((g) => !between.has(g));
  const isNeck = (l: MeetLine) => (l.a >= 0 && rooms[l.a]?.cutFrom === l.b) || (l.b >= 0 && rooms[l.b]?.cutFrom === l.a);
  for (const l of [...doors, ...passages]) if (isNeck(l)) l.neck = true;
  if (options.straighten ?? true) {
    // The squaring votes on each room's FLOOR (furniture filled in), not on
    // where the growth flowed: a bed is floor of the bedroom.
    const floor = new Int32Array(N);
    for (let i = 0; i < N; i++) floor[i] = kept[i] ? kept[i] : label[i] === OUTSIDE ? OUTSIDE : 0;
    // Squared to the walls only: a counter's front in line with a wall is no edge of the kitchen.
    // The wall's line in each opening two rooms meet in is a cut too, though its wall ends are too short to be long lines.
    const wallLines = { xs: metIn.filter((g) => g.x1 === g.x2).map((g) => g.x1), ys: metIn.filter((g) => g.y1 === g.y2).map((g) => g.y1) };
    straighten(thinDropped ? inkImage(ink, W, H) : img, rooms, floor, ink, W, H, thinDropped ? 128 : thr, wallLines);
  }
  return { width: W, height: H, rooms, doors, passages, labels, windows, shut };
}

/**
 * Rooms squared to the sketch's long lines (cells.ts). A squared outline that
 * lost or gained too much against the grown floor is a cut gone wrong — the
 * room keeps its grown outline then.
 */
function straighten(img: RasterImage, rooms: SeededRoom[], floor: Int32Array, ink: Uint8Array, W: number, H: number, thr: number, wallLines: { xs: number[]; ys: number[] }) {
  const S = Math.max(W, H);
  const { segments } = extractRasterLines(img, { threshold: thr, minLen: Math.round(0.05 * S), dashes: false, diagonals: false });
  const { outlines, claimedBy } = squareRoomsToLines(floor, ink, W, H, rooms.length, segments, {
    merge: Math.max(2, Math.round(0.006 * S)),
    thin: Math.max(3, Math.round(0.012 * S)),
  }, undefined, wallLines);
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

/**
 * The thin pen's pieces that part two named rooms, as grown on every line (labels: room index + 1).
 * Null when the plan has no thick walls to stand on (dropThinInk declines): it is read as drawn.
 */
function dividersBetweenRooms(ink: Uint8Array, label: Int32Array, names: RegionName[], W: number, H: number, reach: number): Uint8Array | null {
  const thick = ink.slice();
  if (!dropThinInk(thick, W, H)) return null;
  const N = W * H;
  const keep = new Uint8Array(N);
  const seen = new Uint8Array(N);
  const stack: number[] = [];
  // The growth stops a few pixels short of the ink (the walls are thickened): look that far out.
  const named = (l: number) => l > 0 && l <= names.length && !names[l - 1].unnamed;
  for (let s = 0; s < N; s++) {
    if (!ink[s] || thick[s] || seen[s]) continue;
    const piece: number[] = [];
    const sides = new Set<number>();
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      piece.push(i);
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (ink[j] && !thick[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
      for (let dy = -reach; dy <= reach; dy += reach) for (let dx = -reach; dx <= reach; dx += reach) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const l = label[yy * W + xx];
        if (named(l)) sides.add(l);
      }
    }
    // A divider is a line: it fills its box. A counter's or a wardrobe's outline is a frame round an empty box.
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const i of piece) {
      const x = i % W, y = (i / W) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const isLine = piece.length >= LINE_FILL * (x1 - x0 + 1) * (y1 - y0 + 1);
    if (sides.size >= 2 && isLine) for (const i of piece) keep[i] = 1;
  }
  // A dashed divider (an optional store room's wall, "EV. FRD") is kept whole: its dashes joined.
  const r = Math.max(1, Math.round(DASH_GAP_SHARE * Math.max(W, H)));
  const joined = squareFilter(squareFilter(keep, W, H, r, true), W, H, r, false);
  for (let i = 0; i < N; i++) if (joined[i] && !keep[i] && !thick[i]) keep[i] = 1;
  return keep;
}

/** A piece of the thin pen filling at least this share of its box is a line, not a frame. */
const LINE_FILL = 0.4;
/** A dashed line's gaps are at most this share of the long side (~4 px at 1654). */
const DASH_GAP_SHARE = 0.0015;
/** Lighter than this (0–255) is paper; darker is a line, even one too faint to be ink. */
const FAINT_LINE = 215;
/** Two rooms touching along at least this many times the smaller one's side are one open floor. */
const OPEN_FLOOR_CONTACT = 1;
const OUTDOOR = /balkong|altan|terrass|uteplats|veranda|balcony|terrace|patio|deck/iu;
const MERGE_RANK: Partial<Record<RoomType, number>> = { living: 3, kitchen: 2, bedroom: 1 };
const CLOSED_ROOM = new Set<RoomType>(['bedroom', 'bathroom', 'wc', 'laundry', 'storage']);
/** A balcony, a patio, a veranda: outdoors for the rooms' growth and their openings. */
export const isOutdoorRoom = (name: string) => OUTDOOR.test(name);
/** A bedroom, a bathroom, a WC, a laundry or a store room: a room a door closes. */
export const isClosedRoom = (name: string) => CLOSED_ROOM.has(roomTypeFromName(name) ?? 'other');
/**
 * A kitchen is a room of its own (Carl 26 okt): it joins the living room only when it is plainly built into it, one
 * room within the same walls, i.e. open along at least twice its own side. A wall end or an opening between them is
 * a parting, and the planner closes it with a room boundary.
 */
const KITCHEN_INTO_LIVING_CONTACT = 2;

/**
 * Merge named rooms that share a long stretch of open floor: no wall, door or drawn line between them,
 * and the stretch longer than the smaller room's side. An opening between two wall ends (Entré into
 * the living room) is short beside the rooms and keeps them apart. Returns, per kept label, the
 * seeds whose names were merged into it.
 */
function mergeOpenFloors(label: Int32Array, W: number, H: number, names: RegionName[], drawn: Uint8Array): Map<number, number[]> {
  const n = names.length;
  const size = new Float64Array(n + 1);
  const contact = new Map<string, number>();
  for (let i = 0; i < W * H; i++) {
    const a = label[i];
    if (a <= 0) continue;
    size[a]++;
    const x = i % W;
    for (const j of [x < W - 1 ? i + 1 : -1, i + W < W * H ? i + W : -1]) {
      if (j < 0) continue;
      const b = label[j];
      if (b <= 0 || b === a) continue;
      // Open floor only: where the drawing has a line (a knee wall, a counter's front) the rooms
      // met because the line was dropped as thin, not because the floor runs on.
      if (drawn[i] || drawn[j]) continue;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      contact.set(key, (contact.get(key) ?? 0) + 1);
    }
  }
  const named = (l: number) => l >= 1 && l <= n && !names[l - 1].unnamed && names[l - 1].seed !== undefined && !OUTDOOR.test(names[l - 1].name);
  const into = new Int32Array(n + 1).map((_, i) => i);
  const root = (l: number): number => (into[l] === l ? l : (into[l] = root(into[l])));
  // What each merged floor holds by now: a kitchen merged with the dining place is still a kitchen.
  const kinds = Array.from({ length: n + 1 }, (_, l) => {
    const type = l >= 1 ? roomTypeFromName(names[l - 1].name) : null;
    return new Set<RoomType>(type ? [type] : []);
  });
  for (const [key, len] of [...contact.entries()].sort((p, q) => q[1] - p[1])) {
    const [a, b] = key.split('|').map(Number);
    if (!named(a) || !named(b)) continue;
    // A bedroom, a bathroom or a store room has a door by what it is: open floor into one is a wall
    // the reading missed, never one room.
    if (CLOSED_ROOM.has(roomTypeFromName(names[a - 1].name) ?? 'other') || CLOSED_ROOM.has(roomTypeFromName(names[b - 1].name) ?? 'other')) continue;
    const ra = root(a), rb = root(b);
    if (ra === rb) continue;
    if (len < OPEN_FLOOR_CONTACT * Math.sqrt(Math.min(size[ra], size[rb]))) continue;
    const kitchenOf = kinds[ra].has('kitchen') && kinds[rb].has('living') ? ra : kinds[rb].has('kitchen') && kinds[ra].has('living') ? rb : 0;
    if (kitchenOf && len < KITCHEN_INTO_LIVING_CONTACT * Math.sqrt(size[kitchenOf])) continue;
    // The room keeps the name of what the floor mostly is: a living room before a dining place, then the larger.
    const rank = (l: number) => MERGE_RANK[roomTypeFromName(names[l - 1].name) ?? 'other'] ?? 0;
    const [big, small] = rank(ra) > rank(rb) || (rank(ra) === rank(rb) && size[ra] >= size[rb]) ? [ra, rb] : [rb, ra];
    into[small] = big;
    size[big] += size[small];
    for (const k of kinds[small]) kinds[big].add(k);
  }
  const out = new Map<number, number[]>();
  for (let l = 1; l <= n; l++) {
    const r = root(l);
    if (r === l) continue;
    out.set(r, [...(out.get(r) ?? []), names[l - 1].seed!]);
  }
  if (out.size) for (let i = 0; i < W * H; i++) if (label[i] > 0 && label[i] <= n) label[i] = root(label[i]);
  return out;
}

/** The ink as a black-on-white picture, for the line reader. */
function inkImage(ink: Uint8Array, W: number, H: number): RasterImage {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const v = ink[i] ? 0 : 255;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return { width: W, height: H, data };
}

function polygonAreaPx(pts: Point[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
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
