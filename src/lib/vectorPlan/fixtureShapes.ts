/**
 * Find the fixed furnishings an architect drew: wardrobes, the bathtub, basins,
 * kitchen units and appliances. Geometry only — what they ARE is decided by
 * fixtures.ts from their size and the room they stand in.
 *
 * A fixture is a small rectangle of ink. CAD exports draw it two ways: as one
 * closed outline, or as loose strokes that only meet at the corners (a row of
 * wardrobes is one long front, one long back and a divider per door). Both are
 * found here. Sanitary ware often has rounded corners: a short curve joining a
 * side to the front counts as the corner.
 *
 * What is NOT a fixture: a wall piece (both long sides are paired wall faces,
 * or a wall runs through it), a door's swing, anything outside the rooms (the
 * legend, the title block, the north arrow). Nested copies — a basin's inner
 * rim, a bathtub's inner line — collapse to the outer outline.
 *
 * Everything is in millimetres, axis-aligned.
 */

import type { DetectedRoom, Point } from './rooms.ts';

export interface Fixture {
  /** Centre, mm (same page space as the rooms). */
  x: number;
  y: number;
  /** Extent along x and along y, mm. */
  w: number;
  h: number;
  /** 0 when the long side runs along x, 90 when it runs along y. */
  rotationDeg: 0 | 90;
  layer: string;
  /** Index into DetectResult.rooms. */
  room: number;
  /** One side stands within a hand of a wall face. */
  againstWall: boolean;
  /**
   * A smaller outline is drawn inside: an oven door, a hob, a basin bowl, a
   * bathtub's rim. Wardrobes are drawn without one (their doors are lines).
   */
  inner: boolean;
}

export interface FixtureLine {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  len: number;
  layer: string;
}

export interface FixtureInput {
  /** Solid lines plus dash runs joined into one line each. */
  lines: FixtureLine[];
  /** Lines that are paired faces of a kept wall strip. */
  wallLines: Set<FixtureLine>;
  walls: { x1: number; y1: number; x2: number; y2: number; thicknessMm: number }[];
  /** Curves' end points, mm. */
  arcs: { x1: number; y1: number; x2: number; y2: number }[];
  /** Bounding boxes of closed subpaths, mm (top-left corner + size). */
  loops: { x: number; y: number; w: number; h: number; layer: string }[];
  rooms: DetectedRoom[];
  /** Door thresholds, mm. */
  doors: { x1: number; y1: number; x2: number; y2: number }[];
}

const MIN_SIDE = 300;
const MAX_SIDE = 2500;
/**
 * Corners in a CAD export meet within a few mm. A dashed divider stops up to
 * one dash gap short of the side it runs to.
 */
const TOL = 30;
/** How far a rounded corner may pull a side's end back from the corner. */
const ROUND = 250;
const AXIS = 0.017;

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  layer: string;
  sides: FixtureLine[];
}

interface H { y: number; x0: number; x1: number; line: FixtureLine }
interface V { x: number; y0: number; y1: number; line: FixtureLine }

function splitAxes(lines: FixtureLine[]): { hs: H[]; vs: V[] } {
  const hs: H[] = [], vs: V[] = [];
  for (const l of lines) {
    if (l.len < 60) continue;
    const ux = (l.bx - l.ax) / l.len, uy = (l.by - l.ay) / l.len;
    if (Math.abs(uy) < AXIS) hs.push({ y: (l.ay + l.by) / 2, x0: Math.min(l.ax, l.bx), x1: Math.max(l.ax, l.bx), line: l });
    else if (Math.abs(ux) < AXIS) vs.push({ x: (l.ax + l.bx) / 2, y0: Math.min(l.ay, l.by), y1: Math.max(l.ay, l.by), line: l });
  }
  hs.sort((a, b) => a.y - b.y);
  vs.sort((a, b) => a.x - b.x);
  return { hs, vs };
}

/** Does a vertical's end at (x, y) meet the horizontal h — directly, or through a short curve? */
function meets(x: number, y: number, h: H, arcs: FixtureInput['arcs']): boolean {
  if (Math.abs(y - h.y) <= TOL && x >= h.x0 - TOL && x <= h.x1 + TOL) return true;
  if (Math.abs(y - h.y) > ROUND) return false;
  const onH = (px: number, py: number) => Math.abs(py - h.y) <= TOL && px >= h.x0 - TOL && px <= h.x1 + TOL;
  const atEnd = (px: number, py: number) => Math.abs(px - x) <= TOL && Math.abs(py - y) <= TOL;
  return arcs.some(
    (a) => (atEnd(a.x1, a.y1) && onH(a.x2, a.y2)) || (atEnd(a.x2, a.y2) && onH(a.x1, a.y1)),
  );
}

/**
 * A corner is where one of the two lines ends on the other: an L, or a T where
 * a divider stops at the front. Two lines merely crossing make no corner —
 * that keeps a grid of long wall faces from boxing out phantom cabinets.
 */
function corner(v: V, end: number, h: H, arcs: FixtureInput['arcs']): boolean {
  if (meets(v.x, end, h, arcs)) return true;
  const hEndsOnV = Math.abs(h.x0 - v.x) <= TOL || Math.abs(h.x1 - v.x) <= TOL;
  return hEndsOnV && v.y0 <= h.y + TOL && v.y1 >= h.y - TOL;
}

/** Rectangles closed by loose strokes, as minimal cells along x (one per wardrobe door). */
function cellsAlongX(lines: FixtureLine[], arcs: FixtureInput['arcs']): Rect[] {
  const { hs, vs } = splitAxes(lines);
  const out: Rect[] = [];
  const firstV = (x: number) => {
    let lo = 0, hi = vs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (vs[mid].x < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  for (let i = 0; i < hs.length; i++) {
    const top = hs[i];
    for (let j = i + 1; j < hs.length; j++) {
      const bottom = hs[j];
      const dy = bottom.y - top.y;
      if (dy < MIN_SIDE - TOL) continue;
      if (dy > MAX_SIDE + TOL) break;
      const lo = Math.max(top.x0, bottom.x0) - ROUND, hi = Math.min(top.x1, bottom.x1) + ROUND;
      if (hi - lo < MIN_SIDE) continue;
      const sides: V[] = [];
      for (let k = firstV(lo); k < vs.length && vs[k].x <= hi; k++) {
        const v = vs[k];
        if (v.y0 > top.y + ROUND || v.y1 < bottom.y - ROUND) continue;
        if (corner(v, v.y0, top, arcs) && corner(v, v.y1, bottom, arcs)) sides.push(v);
      }
      for (let k = 0; k + 1 < sides.length; k++) {
        const a = sides[k], b = sides[k + 1];
        if (b.x - a.x < MIN_SIDE - TOL) continue;
        out.push({
          x0: a.x, y0: top.y, x1: b.x, y1: bottom.y,
          layer: a.line.layer,
          sides: [top.line, bottom.line, a.line, b.line],
        });
      }
    }
  }
  return out;
}

/**
 * Cells both ways: a wardrobe row along a wall splits along x, a column of
 * wardrobes down a wall splits along y. The y pass runs the x pass on the
 * drawing mirrored across the diagonal.
 */
function strokeRects(lines: FixtureLine[], arcs: FixtureInput['arcs']): Rect[] {
  const original = new Map<FixtureLine, FixtureLine>();
  const flipped = lines.map((l) => {
    const f = { ...l, ax: l.ay, ay: l.ax, bx: l.by, by: l.bx };
    original.set(f, l);
    return f;
  });
  const flippedArcs = arcs.map((a) => ({ x1: a.y1, y1: a.x1, x2: a.y2, y2: a.x2 }));
  const back = cellsAlongX(flipped, flippedArcs).map((r) => {
    const [top, bottom, left, right] = r.sides.map((l) => original.get(l) ?? l);
    return { x0: r.y0, y0: r.x0, x1: r.y1, y1: r.x1, layer: r.layer, sides: [left, right, top, bottom] };
  });
  return [...cellsAlongX(lines, arcs), ...back];
}

/**
 * A rectangle with a divider running clean across it is a row of cells, not
 * one fixture: each wardrobe door, each kitchen unit is its own, and the cells
 * are found too. A divider hugging a side (a filler strip) counts as well —
 * it is what keeps a unit from swallowing its neighbour's filler.
 */
function isRowOfCells(r: Rect, hs: H[], vs: V[]): boolean {
  const gap = TOL + 10;
  return (
    hs.some((h) => h.y > r.y0 + gap && h.y < r.y1 - gap && h.x0 <= r.x0 + TOL && h.x1 >= r.x1 - TOL) ||
    vs.some((v) => v.x > r.x0 + gap && v.x < r.x1 - gap && v.y0 <= r.y0 + TOL && v.y1 >= r.y1 - TOL)
  );
}

/**
 * A rectangle nested in a larger one is a copy or a detail (an inner rim, an
 * oven door): the outer one stays, and remembers that it has one.
 */
function dedupe(rects: Rect[]): { rect: Rect; inner: boolean }[] {
  const NEST = 30;
  const area = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0);
  const kept: { rect: Rect; inner: boolean }[] = [];
  for (const r of [...rects].sort((a, b) => area(b) - area(a))) {
    const outer = kept.find(({ rect: k }) => r.x0 >= k.x0 - NEST && r.x1 <= k.x1 + NEST && r.y0 >= k.y0 - NEST && r.y1 <= k.y1 + NEST);
    if (!outer) kept.push({ rect: r, inner: false });
    else if (area(r) < area(outer.rect) * 0.95) outer.inner = true;
  }
  return kept;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function insidePolygon(p: Point, poly: Point[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function distToPolygon(p: Point, poly: Point[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) best = Math.min(best, distToSegment(p, poly[j], poly[i]));
  return best;
}

/** A wall's centreline running through the rectangle's inside: the rectangle spans a wall. */
function crossesWall(r: Rect, walls: FixtureInput['walls']): boolean {
  const inset = 40;
  const x0 = r.x0 + inset, x1 = r.x1 - inset, y0 = r.y0 + inset, y1 = r.y1 - inset;
  return walls.some((w) => {
    // Clip the centreline to the inset box (Liang–Barsky) and measure what is left.
    let t0 = 0, t1 = 1;
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    for (const [p, q] of [[-dx, w.x1 - x0], [dx, x1 - w.x1], [-dy, w.y1 - y0], [dy, y1 - w.y1]]) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
    return (t1 - t0) * Math.hypot(dx, dy) > 200;
  });
}

/**
 * Inside a door's swing: in the quarter the leaf sweeps — over the opening,
 * within a leaf's reach of the hinge, on the side the swing is drawn.
 */
function inSwing(c: Point, doors: FixtureInput['doors'], arcs: FixtureInput['arcs']): boolean {
  const arcEnds = arcs.flatMap((a) => [{ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 }]);
  return doors.some((d) => {
    const w = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    if (!w) return false;
    const nx = -(d.y2 - d.y1) / w, ny = (d.x2 - d.x1) / w;
    const ends = [{ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }];
    return ends.some((hinge, i) => {
      const far = ends[1 - i];
      const ux = (far.x - hinge.x) / w, uy = (far.y - hinge.y) / w;
      if ((c.x - hinge.x) * ux + (c.y - hinge.y) * uy < 0) return false;
      if (Math.hypot(c.x - hinge.x, c.y - hinge.y) > 1.05 * w) return false;
      const side = Math.sign((c.x - hinge.x) * nx + (c.y - hinge.y) * ny);
      return arcEnds.some((e) => {
        const de = Math.hypot(e.x - hinge.x, e.y - hinge.y);
        return de > 0.7 * w && de < 1.12 * w && Math.sign((e.x - hinge.x) * nx + (e.y - hinge.y) * ny) === side;
      });
    });
  });
}

/**
 * The room a rectangle stands in: the one holding its centre, else the one it
 * touches — a kitchen run or a wardrobe often sits outside the traced floor,
 * whose outline stops at the cabinet fronts.
 */
function roomOf(r: Rect, rooms: DetectedRoom[]): number {
  const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
  const inside = rooms.findIndex((rm) => insidePolygon(c, rm.points));
  if (inside >= 0) return inside;
  const TOUCH = 50;
  const samples = [
    { x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x0, y: r.y1 }, { x: r.x1, y: r.y1 },
    { x: c.x, y: r.y0 }, { x: c.x, y: r.y1 }, { x: r.x0, y: c.y }, { x: r.x1, y: c.y },
  ];
  let best = -1, bestD = TOUCH;
  rooms.forEach((rm, i) => {
    for (const p of samples) {
      const d = insidePolygon(p, rm.points) ? 0 : distToPolygon(p, rm.points);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
  });
  return best;
}

export function findFixtures(input: FixtureInput): Fixture[] {
  const { hs, vs } = splitAxes(input.lines);
  const rects: Rect[] = [
    ...strokeRects(input.lines, input.arcs),
    ...input.loops.map((l) => ({ x0: l.x, y0: l.y, x1: l.x + l.w, y1: l.y + l.h, layer: l.layer, sides: [] })),
  ].filter((r) => {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    if (Math.min(w, h) < MIN_SIDE || Math.max(w, h) > MAX_SIDE) return false;
    // Long sides that are paired wall faces: a wall piece or a window, not a cabinet.
    const [top, bottom, left, right] = r.sides;
    const [a, b] = w >= h ? [top, bottom] : [left, right];
    if (a && input.wallLines.has(a) && input.wallLines.has(b)) return false;
    return !crossesWall(r, input.walls) && !isRowOfCells(r, hs, vs);
  });

  const out: Fixture[] = [];
  const HAND = 150;
  const nearWall = (m: Point) =>
    input.walls.some((w) => distToSegment(m, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) <= w.thicknessMm / 2 + HAND);
  for (const { rect: r, inner } of dedupe(rects)) {
    const room = roomOf(r, input.rooms);
    if (room < 0) continue;
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    // Bigger than half the room is the room's own outline, not a fixture in it.
    if (w * h > 0.5 * input.rooms[room].areaMm2) continue;
    const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    if (inSwing(c, input.doors, input.arcs)) continue;
    const poly = input.rooms[room].points;
    const mids = [{ x: c.x, y: r.y0 }, { x: c.x, y: r.y1 }, { x: r.x0, y: c.y }, { x: r.x1, y: c.y }];
    out.push({
      x: c.x, y: c.y, w, h,
      rotationDeg: w >= h ? 0 : 90,
      layer: r.layer,
      room,
      againstWall: mids.some((m) => distToPolygon(m, poly) <= HAND || nearWall(m)),
      inner,
    });
  }
  return out;
}
