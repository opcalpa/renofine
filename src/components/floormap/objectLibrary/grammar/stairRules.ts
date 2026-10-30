/**
 * Stairs (BACKLOG library-stairs-and-recurring-objects-2026-10-19, beslut A): a
 * building part like a column, drawn from its size, never from a picture.
 *
 * The object's height is the storey (floor to floor). A straight stair counts its
 * steps from its run at a going of 270 mm (göringsmått), so a stair dragged shorter
 * gets fewer steps, not narrower ones (Carl 30 okt); the storey then gives the rise.
 * An L, U or spiral counts them from the storey at a rise near 180 mm. Plan, wall
 * view and 3D read the same count (stairSteps); the panel warns outside a
 * comfortable stair and offers the run that fits the storey.
 * Drawn the Swedish way: the walking line runs up the middle with a dot on the
 * first tread and an open arrowhead on the last (the arrow always points up),
 * the stair is cut where it passes 1 100 mm over the floor and the part above
 * the cut is dashed. Paper, not tone: a stair is walked on, nothing is put in it.
 *
 * Object-local mm, origin top-left, y down; the stair starts at the front
 * (y = d) and climbs toward the back. `turn` is where an L or U turns, and a
 * spiral's sense: 'right' = clockwise seen from above.
 *
 * Pure: no DOM, no React.
 */

import { seg } from './prims';
import type { GrammarDims, GrammarSpec, Prim } from './types';

export type StairSpec = Extract<GrammarSpec, { kind: 'stair' }>;
export const isStairSpec = (spec: GrammarSpec): spec is StairSpec => spec.kind === 'stair';

type Pt = { x: number; y: number };

/** The rise a stair is set out at; the storey divided into steps near it. */
const IDEAL_RISE_MM = 180;
/** The going a straight stair is set out at: its run divided into steps of this depth. */
export const IDEAL_GOING_MM = 270;
/** Göringsmått: a comfortable going is at least this. */
export const GOING_MIN_MM = 250;
/** Floor to floor when nothing else is known. */
export const STOREY_MM = 2700;
/** A comfortable rise; outside it the panel says so. */
export const RISE_MIN_MM = 150;
export const RISE_MAX_MM = 200;
/** The plan's cut plane: the stair is broken off where it passes this height. */
const CUT_MM = 1100;
/** An L stair's and a U stair's flight width, at most (it is never wider than half its box). */
const FLIGHT_MM = 1000;
/** How deep an L's or U's flight is under its treads, in rises; and its landing's slab, mm. */
const FLIGHT_DEPTH_RISES = 3;
const LANDING_SLAB_MM = 200;
/** A spiral's centre post, Ø. */
const POST_MM = 150;
/** A spiral's treads sweep this far round: the rest is the way off at the top. */
const SPIRAL_SWEEP = (330 * Math.PI) / 180;

export interface StairLayout {
  /** The footprint: the silhouette, drawn first. */
  outline: Pt[];
  /** Treads from the bottom one up. */
  treads: Pt[][];
  /** A quarter or half landing, when there is one. */
  landing: Pt[] | null;
  /** Its level among the treads: it sits after this many of them. */
  landingAfter: number;
  /** A spiral's centre post. */
  post: { x: number; y: number; r: number } | null;
  /** The walking line, from the first tread to the last. */
  walk: Pt[];
  /** An L's three winders start at this tread (-1: none); the plan's cut never falls on them. */
  windersAt: number;
  /**
   * The handrail on the open side (the stairwell's side of an L or U), bottom to top: plan
   * point and the level it rises to, in steps (the tread top it runs over). Null: no open
   * side the stair knows of (a straight stair against an unknown wall, a spiral).
   */
  rail: (Pt & { level: number })[] | null;
}

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

/** `n` treads stacked along y from `from` to `to` (either way), across x0–x1. */
function flightY(x0: number, x1: number, from: number, to: number, n: number): Pt[][] {
  const g = (to - from) / n;
  return Array.from({ length: n }, (_, i) => rect(x0, from + i * g, x1, from + (i + 1) * g));
}

/** `n` treads stacked along x from `from` to `to`, across y0–y1. */
function flightX(y0: number, y1: number, from: number, to: number, n: number): Pt[][] {
  const g = (to - from) / n;
  return Array.from({ length: n }, (_, i) => rect(from + i * g, y0, from + (i + 1) * g, y1));
}

/** The storey's steps: risers near the ideal rise, at least three. With a run (a straight stair's length), treads near the ideal going. */
export function stairRisers(storeyMM: number, runMM?: number): number {
  if (runMM && runMM > 0) return Math.max(3, Math.round(runMM / IDEAL_GOING_MM));
  return Math.max(3, Math.round(storeyMM / IDEAL_RISE_MM));
}

/** The steps this stair has: a straight one from its run, the others from the storey. */
export function stairSteps(spec: StairSpec, dims: GrammarDims, storeyMM: number): number {
  return spec.form === 'straight' ? stairRisers(storeyMM, dims.d) : stairRisers(storeyMM);
}

/** The run a straight stair needs for this storey at a comfortable rise and going ("Anpassa längden"). */
export function straightRunFor(storeyMM: number): number {
  return stairRisers(storeyMM) * IDEAL_GOING_MM;
}

/** `total` treads shared between two flights by their lengths, at least one each. */
function share(total: number, a: number, b: number): [number, number] {
  const first = Math.min(total - 1, Math.max(1, Math.round((total * a) / (a + b))));
  return [first, total - first];
}

const centre = (pts: Pt[]): Pt => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

/** Turn 'left' is the 'right' layout mirrored across the box. */
const mirror = (w: number, pts: Pt[]) => pts.map((p) => ({ x: w - p.x, y: p.y }));

function rightHanded(spec: StairSpec, { w, d }: GrammarDims, risers: number): StairLayout {
  if (spec.form === 'l') {
    // First flight up the left side, the turn in the back-left corner, the second flight to the right.
    const b = Math.min(FLIGHT_MM, w / 2, d / 2);
    // The treads left after the step onto the floor above, the landing or the three winders.
    const [n1, n2] = share(Math.max(2, risers - 1 - (spec.landing ? 1 : 3)), d - b, w - b);
    const first = flightY(0, b, d, b, n1);
    const second = flightX(0, b, b, w, n2);
    const outline = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: b }, { x: b, y: b }, { x: b, y: d }, { x: 0, y: d }];
    const g1 = (d - b) / n1, g2 = (w - b) / n2;
    const walk = [{ x: b / 2, y: d - g1 / 2 }, { x: b / 2, y: b / 2 }, { x: w - g2 / 2, y: b / 2 }];
    // The open side is the inner corner's: up the first flight's right edge, round the corner, along the second's front edge.
    // The turn (a landing, or three winders) lifts it `up` steps between the flights' last and first treads.
    const up = spec.landing ? 1 : 3;
    const rail = [
      { x: b, y: d - g1 / 2, level: 1 },
      { x: b, y: b + g1 / 2, level: n1 },
      { x: b, y: b, level: n1 + (up + 1) / 2 },
      { x: b + g2 / 2, y: b, level: n1 + up + 1 },
      { x: w - g2 / 2, y: b, level: n1 + up + n2 },
    ];
    if (spec.landing) {
      const landing = rect(0, 0, b, b);
      return { outline, treads: [...first, ...second], landing, landingAfter: first.length, post: null, walk, windersAt: -1, rail };
    }
    // Winders: the corner square as three wedges round its inner corner.
    const c = { x: b, y: b };
    const p = [{ x: 0, y: b }, { x: 0, y: b / 3 }, { x: b / 3, y: 0 }, { x: b, y: 0 }];
    const winders = [[c, p[0], p[1]], [c, p[1], { x: 0, y: 0 }, p[2]], [c, p[2], p[3]]];
    const treads = [...first, ...winders, ...second];
    return { outline, treads, landing: null, landingAfter: -1, post: null, walk, windersAt: first.length, rail };
  }
  if (spec.form === 'u') {
    // Up the left flight, a half landing across the back, up the right flight toward the front.
    const b = Math.min(FLIGHT_MM, w / 2);
    const [n1, n2] = share(Math.max(2, risers - 2), d - b, d - b);
    const first = flightY(0, b, d, b, n1);
    const second = flightY(w - b, w, b, d, n2);
    const landing = rect(0, 0, w, b);
    const g1 = (d - b) / n1, g2 = (d - b) / n2;
    return {
      outline: rect(0, 0, w, d),
      treads: [...first, ...second],
      landing,
      landingAfter: first.length,
      post: null,
      walk: [{ x: b / 2, y: d - g1 / 2 }, { x: b / 2, y: b / 2 }, { x: w - b / 2, y: b / 2 }, { x: w - b / 2, y: d - g2 / 2 }],
      windersAt: -1,
      // The open side is the well between the flights: up the first flight's inner edge, across the landing's, down the second's.
      rail: [
        { x: b, y: d - g1 / 2, level: 1 },
        { x: b, y: b + g1 / 2, level: n1 },
        { x: b, y: b, level: n1 + 1 },
        { x: w - b, y: b, level: n1 + 1 },
        { x: w - b, y: b + g2 / 2, level: n1 + 2 },
        { x: w - b, y: d - g2 / 2, level: n1 + 1 + n2 },
      ],
    };
  }
  if (spec.form === 'spiral') {
    const cx = w / 2, cy = d / 2, R = Math.min(w, d) / 2, r = POST_MM / 2;
    const n = Math.max(2, risers - 1);
    const step = SPIRAL_SWEEP / n;
    // Clockwise seen from above (y down), starting at the front.
    const at = (rad: number, a: number): Pt => ({ x: cx + rad * Math.sin(a), y: cy + rad * Math.cos(a) });
    const treads = Array.from({ length: n }, (_, i) => {
      const a0 = -i * step, a1 = -(i + 1) * step;
      const outer = [0, 1, 2, 3].map((k) => at(R, a0 + ((a1 - a0) * k) / 3));
      return [at(r, a0), ...outer, at(r, a1)];
    });
    const outline = Array.from({ length: 48 }, (_, k) => at(R, (2 * Math.PI * k) / 48));
    const walk = Array.from({ length: n * 2 + 1 }, (_, k) => at(R * 0.6, -(step / 2) - ((n - 1) * step * k) / (n * 2)));
    return { outline, treads, landing: null, landingAfter: -1, post: { x: cx, y: cy, r }, walk, windersAt: -1, rail: null };
  }
  // One tread per riser, the last level with the floor above: 4 050 = 15 × 270 (beslut A's göringsmått).
  const treads = flightY(0, w, d, 0, risers);
  const g = d / treads.length;
  return { outline: rect(0, 0, w, d), treads, landing: null, landingAfter: -1, post: null, walk: [{ x: w / 2, y: d - g / 2 }, { x: w / 2, y: g / 2 }], windersAt: -1, rail: null };
}

/** The stair's parts in its box for a storey, turned the way it turns. */
export function stairLayout(spec: StairSpec, dims: GrammarDims, storeyMM = STOREY_MM, turn: 'left' | 'right' = spec.turn ?? 'right'): StairLayout {
  const right = rightHanded(spec, dims, stairSteps(spec, dims, storeyMM));
  if (turn === 'right') return right;
  const m = (pts: Pt[]) => mirror(dims.w, pts);
  return {
    ...right,
    outline: m(right.outline),
    treads: right.treads.map(m),
    landing: right.landing ? m(right.landing) : null,
    post: right.post ? { ...right.post, x: dims.w - right.post.x } : null,
    walk: m(right.walk),
    rail: right.rail ? right.rail.map((p) => ({ ...p, x: dims.w - p.x })) : null,
  };
}

/** Handrail height over the treads' nosing line, mm. */
export const RAIL_MM = 900;

/** The handrail as 3D points (object-local mm, z up from the floor), bottom to top; null when the stair has no open side it knows. */
export function stairRail(spec: StairSpec, dims: GrammarDims, storeyMM: number, turn?: 'left' | 'right'): { x: number; y: number; z: number }[] | null {
  const layout = stairLayout(spec, dims, storeyMM, turn ?? spec.turn ?? 'right');
  const rise = storeyMM / stairSteps(spec, dims, storeyMM);
  return layout.rail ? layout.rail.map((p) => ({ x: p.x, y: p.y, z: p.level * rise + RAIL_MM })) : null;
}

/** What the panel says: steps, their rise, and the going along the walking line. */
export function stairMeasures(spec: StairSpec, dims: GrammarDims, storeyMM = STOREY_MM): { risers: number; riseMM: number; goingMM: number; comfortable: boolean } {
  const risers = stairSteps(spec, dims, storeyMM);
  const layout = stairLayout(spec, dims, storeyMM);
  let walked = 0;
  for (let i = 1; i < layout.walk.length; i++) walked += Math.hypot(layout.walk[i].x - layout.walk[i - 1].x, layout.walk[i].y - layout.walk[i - 1].y);
  const riseMM = storeyMM / risers;
  // Measured along the walking line, over the treads (a landing is not a step).
  // An L's or U's straight treads are measured themselves: the walk across the landing is no step (blind review: U said 444 mm).
  const square = spec.form === 'l' || spec.form === 'u' ? layout.treads.filter((t) => t.length === 4 && new Set(t.map((p) => p.x)).size === 2 && new Set(t.map((p) => p.y)).size === 2) : [];
  const goingMM = square.length
    ? square.reduce((s, t) => s + Math.min(Math.max(...t.map((p) => p.x)) - Math.min(...t.map((p) => p.x)), Math.max(...t.map((p) => p.y)) - Math.min(...t.map((p) => p.y))), 0) / square.length
    : walked / Math.max(1, layout.treads.length - 1 + (layout.landing ? 0.5 : 0));
  return { risers, riseMM, goingMM, comfortable: riseMM >= RISE_MIN_MM && riseMM <= RISE_MAX_MM && goingMM >= GOING_MIN_MM };
}

const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);

/** An open arrowhead at the end of the walking line, pointing on along it. */
function arrowHead(walk: Pt[], size: number): Prim[] {
  const a = walk[walk.length - 2], b = walk[walk.length - 1];
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const back = { x: b.x - ux * size, y: b.y - uy * size };
  return [seg(back.x - uy * size * 0.5, back.y + ux * size * 0.5, b.x, b.y), seg(back.x + uy * size * 0.5, back.y - ux * size * 0.5, b.x, b.y)];
}

export function stairPlan(spec: StairSpec, dims: GrammarDims, ctx: { turn?: 'left' | 'right'; heightMM?: number } = {}): Prim[] {
  const storey = ctx.heightMM ?? STOREY_MM;
  const layout = stairLayout(spec, dims, storey, ctx.turn ?? spec.turn ?? 'right');
  const riseMM = storey / stairSteps(spec, dims, storey);
  // The tread that passes the cut plane: everything above it lies over the plan's cut and is dashed.
  const at = Math.min(layout.treads.length - 1, Math.max(0, Math.ceil(CUT_MM / riseMM) - 1));
  // On a winder the break would cut a wedge corner to corner: it falls on the last straight tread before them.
  const cutAt = layout.windersAt >= 0 && at >= layout.windersAt && at < layout.windersAt + 3 ? Math.max(0, layout.windersAt - 1) : at;
  const level = (i: number) => i + (layout.landing && i >= layout.landingAfter ? 1 : 0);
  const out: Prim[] = [{ t: 'poly', pts: flat(layout.outline), closed: true, line: 'outline', fill: 'paper' }];
  layout.treads.forEach((tread, i) => {
    out.push({ t: 'poly', pts: flat(tread), closed: true, line: level(i) > cutAt ? 'hidden' : 'hair' });
  });
  if (layout.landing) out.push({ t: 'poly', pts: flat(layout.landing), closed: true, line: layout.landingAfter > cutAt ? 'hidden' : 'hair' });
  if (layout.post) out.push({ t: 'circle', x: layout.post.x, y: layout.post.y, r: layout.post.r, line: 'outline', fill: 'tone' });
  // The cut: a broken line across the tread it passes through, edge to edge, the break in its middle.
  const cutTread = layout.treads[cutAt];
  if (cutTread && cutAt < layout.treads.length - 1) {
    let from: Pt, to: Pt;
    if (layout.post) {
      // A spiral is cut along the tread's middle, from the post out to the rim.
      const c = centre(cutTread);
      const L = Math.hypot(c.x - layout.post.x, c.y - layout.post.y) || 1;
      const u = { x: (c.x - layout.post.x) / L, y: (c.y - layout.post.y) / L };
      const R = Math.min(dims.w, dims.d) / 2;
      from = { x: layout.post.x + u.x * layout.post.r, y: layout.post.y + u.y * layout.post.r };
      to = { x: layout.post.x + u.x * R, y: layout.post.y + u.y * R };
    } else {
      // Across the flight (the tread's long side), rising a little over the tread's depth.
      const xs = cutTread.map((p) => p.x), ys = cutTread.map((p) => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      if (x1 - x0 >= y1 - y0) {
        from = { x: x0, y: y1 };
        to = { x: x1, y: y0 };
      } else {
        from = { x: x0, y: y0 };
        to = { x: x1, y: y1 };
      }
    }
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const L = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const u = { x: (to.x - from.x) / L, y: (to.y - from.y) / L };
    // A small break, as the architect draws it: a jog of a few cm, never a zigzag that reads as a sign (Carl 30 okt).
    const z = Math.min(L * 0.025, 30);
    out.push({
      t: 'poly',
      pts: [from.x, from.y, mid.x - u.x * z, mid.y - u.y * z, mid.x - u.y * z, mid.y + u.x * z, mid.x + u.y * z, mid.y - u.x * z, mid.x + u.x * z, mid.y + u.y * z, to.x, to.y],
      line: 'hair',
    });
  }
  // The walking line: a dot on the first tread, an arrowhead on the last.
  const size = Math.min(160, Math.min(dims.w, dims.d) * 0.12);
  out.push({ t: 'poly', pts: flat(layout.walk), line: 'hair' });
  out.push({ t: 'circle', x: layout.walk[0].x, y: layout.walk[0].y, r: size * 0.25, line: 'hair', fill: 'tone' });
  out.push(...arrowHead(layout.walk, size));
  return out;
}

/** Seen from the front: the risers, one line per step up to the floor above. */
export function stairElevation({ w, d: h }: GrammarDims, runMM?: number): Prim[] {
  const risers = stairRisers(h, runMM);
  const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: 'paper' }];
  for (let i = 1; i < risers; i++) out.push(seg(0, h - (h * i) / risers, w, h - (h * i) / risers));
  return out;
}

/** The 3D solids: each tread (and the landing) at its level; a spiral's treads are thin and turn round a post. */
export function stairSolids(spec: StairSpec, dims: GrammarDims, storeyMM: number, turn?: 'left' | 'right'): { pts: Pt[]; bottom: number; top: number }[] {
  const layout = stairLayout(spec, dims, storeyMM, turn ?? spec.turn ?? 'right');
  const riseMM = storeyMM / stairSteps(spec, dims, storeyMM);
  const level = (i: number) => i + (layout.landing && i >= layout.landingAfter ? 1 : 0);
  const thin = spec.form === 'spiral' ? Math.min(60, riseMM * 0.4) : null;
  // An L or U is a flight, not a stack of columns (blind review 21 okt: the upper flight read as a
  // cupboard): each step is a block a few rises deep under its tread, the landing a slab.
  const deep = spec.form === 'l' || spec.form === 'u' ? FLIGHT_DEPTH_RISES * riseMM : null;
  const solids = layout.treads.map((pts, i) => {
    const top = (level(i) + 1) * riseMM;
    return { pts, bottom: thin ? top - thin : deep ? Math.max(0, top - deep) : 0, top };
  });
  if (layout.landing) {
    const top = (layout.landingAfter + 1) * riseMM;
    solids.push({ pts: layout.landing, bottom: Math.max(0, top - LANDING_SLAB_MM), top });
  }
  if (layout.post) {
    const { x, y, r } = layout.post;
    solids.push({ pts: Array.from({ length: 16 }, (_, k) => ({ x: x + r * Math.cos((2 * Math.PI * k) / 16), y: y + r * Math.sin((2 * Math.PI * k) / 16) })), bottom: 0, top: storeyMM });
  }
  return solids;
}
