/**
 * Möblerat förslag (beslut-fable-2026-12-11-maklarlanken § 6 punkt 2, Carl 11 dec: "ingen säng placerades ut?!"):
 * the furniture the photos saw is stood out in its room the way a person would, never on a guessed spot from the
 * photo. Pure: the room's outline (its walls' inner faces), its doors and windows and what already stands there,
 * all in mm, in; a place per thing out. A thing that fits nowhere is left out, and stays in the room's list.
 *
 * The rules, the same for every room and every home:
 * - Big things first: bed, sofa, wardrobe, bookshelf, desk, TV bench, armchair; then the free ones.
 * - A thing stands with its back to a wall, inside the room, clear of what is there and of a door's way in
 *   (a door-wide square in front of it, both sides, so the swing never needs knowing).
 * - A bed's head, a wardrobe and a bookshelf never stand in front of a window; a desk prefers one.
 * - A bed and a sofa take the middle of the longest wall that holds them; a wardrobe, a bookshelf and an
 *   armchair a corner; a TV bench the wall facing the sofa.
 * - A coffee table stands in front of the sofa; a dining table where the room is most open, its chairs round it.
 */

export type Pt = { x: number; y: number };

export interface FurnishOpening {
  a: Pt;
  b: Pt;
  kind: 'door' | 'passage' | 'window';
}

export interface FurnishThing {
  libraryId: string;
  width: number;
  depth: number;
}

export interface FurnishPlace {
  libraryId: string;
  center: Pt;
  /** Degrees, as the plan stores it: the thing's back (its symbol's top) points along (sin, −cos). */
  rotation: number;
  /** Stood against a wall: the plan attaches it there. */
  againstWall: boolean;
}

type Role = 'bed' | 'sofa' | 'corner' | 'desk' | 'tv' | 'coffee' | 'dining' | 'chair';

const ROLE: [RegExp, Role][] = [
  [/bed/, 'bed'],
  [/sofa/, 'sofa'],
  [/wardrobe|bookshelf|armchair/, 'corner'],
  [/desk/, 'desk'],
  [/tv_bench/, 'tv'],
  [/coffee_table/, 'coffee'],
  [/dining_table|table_round/, 'dining'],
  [/chair/, 'chair'],
];
const ORDER: Role[] = ['bed', 'sofa', 'corner', 'desk', 'tv', 'coffee', 'dining', 'chair'];
export const roleOf = (id: string): Role | null => ROLE.find(([re]) => re.test(id))?.[1] ?? null;

/** Clear floor in front of a door or opening, mm: a door leaf's width and then some. */
const DOOR_CLEAR_MM = 900;
/** Free floor kept round a dining table for its chairs, mm. */
const DINING_CLEAR_MM = 450;
/** Between the sofa's front and the coffee table, mm. */
const COFFEE_GAP_MM = 400;
const GAP_MM = 10;
const STEP_MM = 50;
/** No more chairs than a table of that size seats, and never more than the photos saw. */
const MAX_CHAIRS = 4;

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const len = (a: Pt) => Math.hypot(a.x, a.y);

export function inside(p: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** A box as its four corners: centre, along-unit `u`, half sizes. */
function corners(c: Pt, u: Pt, hw: number, hd: number): Pt[] {
  const n = { x: -u.y, y: u.x };
  return [add(add(c, mul(u, -hw)), mul(n, -hd)), add(add(c, mul(u, hw)), mul(n, -hd)), add(add(c, mul(u, hw)), mul(n, hd)), add(add(c, mul(u, -hw)), mul(n, hd))];
}

/** Two convex outlines overlap (separating axes). */
export function overlaps(p: Pt[], q: Pt[]): boolean {
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i]);
      const axis = { x: -e.y, y: e.x };
      const pr = (s: Pt[]) => s.map((v) => dot(v, axis));
      const [a, b] = [pr(p), pr(q)];
      if (Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6) return false;
    }
  }
  return true;
}

/** A box lies in the room: its corners and the middle of each side inside the outline. */
function fits(box: Pt[], room: Pt[]): boolean {
  const probes = [...box, ...box.map((p, i) => mul(add(p, box[(i + 1) % box.length]), 0.5))];
  return probes.every((p) => inside(p, room));
}

const rotationForBack = (back: Pt) => (Math.atan2(back.x, -back.y) * 180) / Math.PI;

interface Edge {
  a: Pt;
  u: Pt;
  /** Into the room. */
  n: Pt;
  length: number;
  /** Stretches along the edge (mm from a) a window covers. */
  windows: [number, number][];
}

function edgesOf(room: Pt[], openings: FurnishOpening[]): Edge[] {
  const out: Edge[] = [];
  for (let i = 0; i < room.length; i++) {
    const a = room[i], b = room[(i + 1) % room.length];
    const length = len(sub(b, a));
    if (length < 300) continue;
    const u = mul(sub(b, a), 1 / length);
    let n = { x: -u.y, y: u.x };
    const mid = mul(add(a, b), 0.5);
    if (!inside(add(mid, mul(n, 20)), room)) n = mul(n, -1);
    // A window on this edge: its ends project onto it and it lies within a wall's thickness of it.
    const windows: [number, number][] = [];
    for (const o of openings.filter((x) => x.kind === 'window')) {
      const c = mul(add(o.a, o.b), 0.5);
      if (Math.abs(dot(sub(c, a), n)) > 400) continue;
      const s = [dot(sub(o.a, a), u), dot(sub(o.b, a), u)].sort((x, y) => x - y);
      if (s[1] > 0 && s[0] < length) windows.push([s[0], s[1]]);
    }
    out.push({ a, u, n, length, windows });
  }
  return out;
}

/** The floor kept free in front of each door and opening, on both sides of its wall. */
function doorZones(openings: FurnishOpening[]): Pt[][] {
  return openings
    .filter((o) => o.kind !== 'window')
    .map((o) => {
      const w = len(sub(o.b, o.a));
      const u = mul(sub(o.b, o.a), 1 / (w || 1));
      return corners(mul(add(o.a, o.b), 0.5), u, w / 2 + 100, DOOR_CLEAR_MM);
    });
}

interface Candidate {
  box: Pt[];
  center: Pt;
  edge: Edge;
  at: number;
  score: number;
}

/** Every place along every wall where a box w × d stands, back to the wall, scored by the role's rule. */
function wallSpots(role: Role, w: number, d: number, edges: Edge[], room: Pt[], taken: Pt[][], sofa?: Candidate): Candidate[] {
  const longest = Math.max(...edges.map((e) => e.length));
  const out: Candidate[] = [];
  for (const edge of edges) {
    if (edge.length < w) continue;
    for (let s = 0; s + w <= edge.length + 1e-6; s += STEP_MM) {
      const along = s + w / 2;
      const center = add(add(edge.a, mul(edge.u, along)), mul(edge.n, GAP_MM + d / 2));
      const box = corners(center, edge.u, w / 2, d / 2);
      if (!fits(box, room) || taken.some((t) => overlaps(box, t))) continue;
      const underWindow = edge.windows.some(([x0, x1]) => x1 > s && x0 < s + w);
      const fromMiddle = Math.abs(along - edge.length / 2);
      const fromCorner = Math.min(s, edge.length - s - w);
      let score = 0;
      if (role === 'bed') score = (underWindow ? -10000 : 0) + edge.length - fromMiddle * 2;
      else if (role === 'sofa') score = (underWindow ? -500 : 0) + edge.length - fromMiddle * 2;
      else if (role === 'corner') score = (underWindow ? -10000 : 0) - fromCorner;
      else if (role === 'desk') score = (underWindow ? 2000 : 0) - fromCorner * 0.1;
      else if (role === 'tv') score = (sofa ? -dot(edge.n, sofa.edge.n) * 3000 - len(sub(center, sofa.center)) * 0.1 : 0) - fromMiddle;
      // A long wall is worth more to the big things than a short one, in every room.
      score += (role === 'bed' || role === 'sofa' ? 0.5 : 0) * (edge.length / longest) * 1000;
      out.push({ box, center, edge, at: s, score });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

/**
 * Where a dining table stands: the most open spot that leaves room for chairs on every side, turned along the
 * room's long walls or across them, whichever fits. Sampled on a grid; the spot farthest from everything wins.
 */
function diningSpot(room: Pt[], busy: Pt[][], w: number, d: number, along: Pt): { center: Pt; u: Pt; box: Pt[] } | null {
  const xs = room.map((p) => p.x), ys = room.map((p) => p.y);
  const segs: [Pt, Pt][] = [...room.map((p, i) => [p, room[(i + 1) % room.length]] as [Pt, Pt]), ...busy.flatMap((t) => t.map((p, i) => [p, t[(i + 1) % t.length]] as [Pt, Pt]))];
  const clearance = (p: Pt) =>
    Math.min(
      ...segs.map(([a, b]) => {
        const ab = sub(b, a);
        const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
        return len(sub(p, add(a, mul(ab, t))));
      }),
    );
  let best: { center: Pt; u: Pt; box: Pt[]; score: number } | null = null;
  for (const u of [along, { x: -along.y, y: along.x }]) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 100) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 100) {
        const center = { x, y };
        const withChairs = corners(center, u, w / 2 + DINING_CLEAR_MM, d / 2 + DINING_CLEAR_MM);
        if (!fits(withChairs, room) || busy.some((t) => overlaps(withChairs, t))) continue;
        const score = clearance(center);
        if (!best || score > best.score) best = { center, u, box: corners(center, u, w / 2, d / 2), score };
      }
    }
  }
  return best;
}

/**
 * The stretches of the room's outline with no wall along them (an invisible room boundary to the kitchen, an
 * opening the import left open) count as passages: nothing is stood against them, nor in the way through.
 */
export function openStretches(room: Pt[], walls: { a: Pt; b: Pt; half: number }[]): FurnishOpening[] {
  const out: FurnishOpening[] = [];
  const walled = (p: Pt) =>
    walls.some(({ a, b, half }) => {
      const ab = { x: b.x - a.x, y: b.y - a.y };
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / (ab.x * ab.x + ab.y * ab.y || 1)));
      return Math.hypot(p.x - a.x - ab.x * t, p.y - a.y - ab.y * t) <= half + 80;
    });
  for (let i = 0; i < room.length; i++) {
    const a = room[i], b = room[(i + 1) % room.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const at = (s: number): Pt => ({ x: a.x + ((b.x - a.x) * s) / length, y: a.y + ((b.y - a.y) * s) / length });
    let from: number | null = null;
    for (let s = 0; s <= length; s += 100) {
      const open = !walled(at(Math.min(s, length)));
      if (open && from === null) from = s;
      if ((!open || s + 100 > length) && from !== null) {
        const to = open ? length : s;
        if (to - from >= 500) out.push({ a: at(from), b: at(to), kind: 'passage' });
        from = null;
      }
    }
  }
  return out;
}

/**
 * The places, in the order things were laid. `taken`: outlines of what already stands in the room (mm).
 */
export function furnishLayout(room: Pt[], openings: FurnishOpening[], taken: Pt[][], things: FurnishThing[], deskThere: Pt[] | null = null): FurnishPlace[] {
  if (room.length < 3) return [];
  const first = layoutWith(room, openings, taken, things, 0, deskThere);
  // A room with a sofa and a dining table: the sofa's best wall can leave no room for the table and its chairs (a
  // living room open to the kitchen, Gotlandsgatan 13 dec). Its next spots are tried until the table fits too.
  const wantsDining = things.some((t) => roleOf(t.libraryId) === 'dining') && things.some((t) => roleOf(t.libraryId) === 'sofa');
  const hasDining = (ps: FurnishPlace[]) => ps.some((p) => roleOf(p.libraryId) === 'dining');
  if (!wantsDining || hasDining(first)) return first;
  for (let pick = 1; pick <= SOFA_TRIES; pick++) {
    const next = layoutWith(room, openings, taken, things, pick, deskThere);
    if (!next.some((p) => roleOf(p.libraryId) === 'sofa')) break;
    if (hasDining(next)) return next;
  }
  return first;
}

/**
 * Where a chair stands at a desk (the one laid now, or one already in the room): pulled out a little from one of the
 * desk's long sides, the side that leaves it in the room and clear of everything else, its back to the room.
 */
const sameBox = (p: Pt[], q: Pt[]) => p.length === q.length && p.every((v, i) => len(sub(v, q[i])) < 1);

function deskSeat(deskBox: Pt[] | null, chair: FurnishThing, room: Pt[], busy: Pt[][]): { center: Pt; box: Pt[]; out: Pt } | null {
  if (!deskBox || deskBox.length !== 4) return null;
  const center = mul(deskBox.reduce((a, p) => add(a, p), { x: 0, y: 0 }), 0.25);
  const a = sub(deskBox[1], deskBox[0]), b = sub(deskBox[3], deskBox[0]);
  const [long, short] = len(a) >= len(b) ? [a, b] : [b, a];
  const u = mul(long, 1 / (len(long) || 1));
  const depth = len(short);
  for (const out of [mul(short, 1 / (depth || 1)), mul(short, -1 / (depth || 1))]) {
    const c = add(center, mul(out, depth / 2 + chair.depth / 2 - 120));
    const box = corners(c, u, chair.width / 2, chair.depth / 2);
    if (fits(box, room) && !busy.some((t) => !sameBox(t, deskBox) && overlaps(box, t))) return { center: c, box, out };
  }
  return null;
}

/** How many of the sofa's spots, best first, are tried for a dining table to fit beside it. */
const SOFA_TRIES = 40;

function layoutWith(room: Pt[], openings: FurnishOpening[], taken: Pt[][], things: FurnishThing[], sofaPick: number, deskThere: Pt[] | null): FurnishPlace[] {
  const edges = edgesOf(room, openings);
  const busy = [...taken, ...doorZones(openings)];
  const placed: FurnishPlace[] = [];
  const byRole = (r: Role) => things.filter((t) => roleOf(t.libraryId) === r);
  let sofa: Candidate | undefined;
  let desk: Candidate | undefined;
  let dining: { center: Pt; hw: number; hd: number; u: Pt; box: Pt[] } | null = null;

  for (const role of ORDER) {
    for (const thing of byRole(role)) {
      if (role === 'coffee') {
        if (!sofa) continue;
        const sofaDepth = len(sub(sofa.box[3], sofa.box[0]));
        const center = add(sofa.center, mul(sofa.edge.n, sofaDepth / 2 + COFFEE_GAP_MM + thing.depth / 2));
        const box = corners(center, sofa.edge.u, thing.width / 2, thing.depth / 2);
        if (!fits(box, room) || busy.some((t) => overlaps(box, t))) continue;
        busy.push(box);
        placed.push({ libraryId: thing.libraryId, center, rotation: rotationForBack(mul(sofa.edge.n, -1)), againstWall: false });
        continue;
      }
      if (role === 'dining') {
        if (dining) continue;
        const longU = edges.length ? edges.reduce((a, b) => (b.length > a.length ? b : a)).u : { x: 1, y: 0 };
        const spot = diningSpot(room, busy, thing.width, thing.depth, longU);
        if (!spot) continue;
        const { center, u, box } = spot;
        busy.push(box);
        dining = { center, hw: thing.width / 2, hd: thing.depth / 2, u, box };
        placed.push({ libraryId: thing.libraryId, center, rotation: rotationForBack({ x: -u.y, y: u.x }), againstWall: false });
        continue;
      }
      if (role === 'chair' && !dining) {
        // No dining table: one chair at the desk, pulled out a little in front of it, its back to the room
        // (kort furnish-desk-chair-small-table: the bedroom's and the hall's chair waited in the list).
        if (placed.some((p) => roleOf(p.libraryId) === 'chair')) continue;
        const seat = deskSeat(desk ? desk.box : deskThere, thing, room, busy);
        if (!seat) continue;
        busy.push(seat.box);
        placed.push({ libraryId: thing.libraryId, center: seat.center, rotation: rotationForBack(seat.out), againstWall: false });
        continue;
      }
      if (role === 'chair') {
        if (!dining) continue;
        const n = { x: -dining.u.y, y: dining.u.x };
        const seats = [mul(n, -1), n, dining.u, mul(dining.u, -1)];
        const sat = placed.filter((p) => roleOf(p.libraryId) === 'chair').length;
        if (sat >= MAX_CHAIRS) continue;
        for (const dir of seats.slice(sat)) {
          const reach = (Math.abs(dot(dir, dining.u)) > 0.5 ? dining.hw : dining.hd) + thing.depth / 2 - 80;
          const center = add(dining.center, mul(dir, reach));
          const box = corners(center, dining.u, thing.width / 2, thing.depth / 2);
          // Tucked a little under its own table: only the rest of the room may not be in the way.
          if (!fits(box, room) || busy.some((t) => t !== dining!.box && overlaps(box, t))) continue;
          busy.push(box);
          placed.push({ libraryId: thing.libraryId, center, rotation: rotationForBack(dir), againstWall: false });
          break;
        }
        continue;
      }
      const spots = wallSpots(role, thing.width, thing.depth, edges, room, busy, sofa);
      const spot = role === 'sofa' && !sofa ? spots[sofaPick] : spots[0];
      if (!spot) continue;
      busy.push(spot.box);
      if (role === 'sofa' && !sofa) sofa = spot;
      if (role === 'desk' && !desk) desk = spot;
      placed.push({ libraryId: thing.libraryId, center: spot.center, rotation: rotationForBack(mul(spot.edge.n, -1)), againstWall: true });
    }
  }
  return placed;
}
