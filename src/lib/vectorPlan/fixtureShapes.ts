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
import { findArches } from './fixtureArches.ts';
import { findStairs } from './stairs.ts';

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
  /**
   * Small circles drawn inside: a basin's or a bathtub's drain. A kitchen sink
   * has one too; the room decides (fixtures.ts).
   */
  drains: number;
  /** Two or more corners are curves: sanitary ware (a toilet bowl, a basin). Cabinets have square corners. */
  rounded: boolean;
  /** Drawn filled black (solidBlocks.ts): a chimney in the walls, the hob in a kitchen's counter. */
  solid?: boolean;
  /**
   * A building part read from its own drawing, not a box: a stair flight (its width across, its run
   * along, rotated to climb the way its arrow points) or a chimney. Placed at this size and turn.
   */
  part?: { kind: 'stair' | 'chimney'; across: number; along: number; rotationDeg: number };
  /** Where the bowl set in a long counter is drawn (pictureFixtures.ts), so its sink stands there (sinkInCounter.ts). */
  bowl?: Point;
  /** Read off a picture (a broker's plan): its sizes are the drawing's approximation, a wardrobe often drawn shallow. */
  picture?: boolean;
  /**
   * What the first reading said this is. Set when a reading is laid in again at another size (the home's area
   * given afterwards): the sizes change, what the thing is does not (classifyFixtures answers with this).
   */
  readAs?: import('./fixtures.ts').FixtureClass;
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
  /** Lines the hatch removal took out, for the stair finder only (PageLines.stairLines), mm. */
  stairLines?: FixtureLine[];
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
/**
 * Sanitary ware is smaller than a cabinet: a wall-hung toilet is drawn about
 * 300 × 450, a WC's hand basin 200 × 400. A rectangle that small is kept only
 * when it carries sanitary ware's signature (rounded corners or a drain), so
 * door handles and dimension ticks stay out.
 */
const SMALL_SIDE = 180;
const MAX_SIDE = 2500;
/** A drain is a small circle: 20–120 mm across at full size. */
const DRAIN_MIN = 20;
const DRAIN_MAX = 120;
/** Longest single basin whose bowl may look like a divider. */
const BASIN_MAX = 900;
/** A divider meets the sides it runs between; a bowl's rim stops 10 mm or more short. */
const EXACT = 5;
/** Shortest piece of a door swing, as a share of the leaf. */
const SWING_PIECE = 0.1;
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
  /** Corners closed through a curve. */
  rounded?: number;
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

type Meet = false | 'line' | 'curve';

/** Does a vertical's end at (x, y) meet the horizontal h — directly, or through a short curve? */
function meets(x: number, y: number, h: H, arcs: FixtureInput['arcs']): Meet {
  if (Math.abs(y - h.y) <= TOL && x >= h.x0 - TOL && x <= h.x1 + TOL) return 'line';
  if (Math.abs(y - h.y) > ROUND) return false;
  const onH = (px: number, py: number) => Math.abs(py - h.y) <= TOL && px >= h.x0 - TOL && px <= h.x1 + TOL;
  const atEnd = (px: number, py: number) => Math.abs(px - x) <= TOL && Math.abs(py - y) <= TOL;
  const curved = arcs.some(
    (a) => (atEnd(a.x1, a.y1) && onH(a.x2, a.y2)) || (atEnd(a.x2, a.y2) && onH(a.x1, a.y1)),
  );
  return curved ? 'curve' : false;
}

/**
 * A corner is where one of the two lines ends on the other: an L, or a T where
 * a divider stops at the front. Two lines merely crossing make no corner —
 * that keeps a grid of long wall faces from boxing out phantom cabinets.
 */
function corner(v: V, end: number, h: H, arcs: FixtureInput['arcs']): Meet {
  const m = meets(v.x, end, h, arcs);
  if (m) return m;
  const hEndsOnV = Math.abs(h.x0 - v.x) <= TOL || Math.abs(h.x1 - v.x) <= TOL;
  return hEndsOnV && v.y0 <= h.y + TOL && v.y1 >= h.y - TOL ? 'line' : false;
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
      if (dy < SMALL_SIDE - TOL) continue;
      if (dy > MAX_SIDE + TOL) break;
      const lo = Math.max(top.x0, bottom.x0) - ROUND, hi = Math.min(top.x1, bottom.x1) + ROUND;
      if (hi - lo < SMALL_SIDE) continue;
      const sides: { v: V; curves: number }[] = [];
      for (let k = firstV(lo); k < vs.length && vs[k].x <= hi; k++) {
        const v = vs[k];
        if (v.y0 > top.y + ROUND || v.y1 < bottom.y - ROUND) continue;
        const a = corner(v, v.y0, top, arcs), b = a && corner(v, v.y1, bottom, arcs);
        if (a && b) sides.push({ v, curves: (a === 'curve' ? 1 : 0) + (b === 'curve' ? 1 : 0) });
      }
      for (let k = 0; k + 1 < sides.length; k++) {
        const a = sides[k], b = sides[k + 1];
        if (b.v.x - a.v.x < SMALL_SIDE - TOL) continue;
        out.push({
          x0: a.v.x, y0: top.y, x1: b.v.x, y1: bottom.y,
          layer: a.v.line.layer,
          sides: [top.line, bottom.line, a.v.line, b.v.line],
          rounded: a.curves + b.curves,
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
    return { x0: r.y0, y0: r.x0, x1: r.y1, y1: r.x1, layer: r.layer, sides: [left, right, top, bottom], rounded: r.rounded };
  });
  return [...cellsAlongX(lines, arcs), ...back];
}

/**
 * A rectangle with a divider running clean across it is a row of cells, not
 * one fixture: each wardrobe door, each kitchen unit is its own, and the cells
 * are found too. A divider hugging a side (a filler strip) counts as well —
 * it is what keeps a unit from swallowing its neighbour's filler.
 */
function isRowOfCells(r: Rect, hs: H[], vs: V[], reach = TOL): boolean {
  const gap = TOL + 10;
  return (
    hs.some((h) => h.y > r.y0 + gap && h.y < r.y1 - gap && h.x0 <= r.x0 + reach && h.x1 >= r.x1 - reach) ||
    vs.some((v) => v.x > r.x0 + gap && v.x < r.x1 - gap && v.y0 <= r.y0 + reach && v.y1 >= r.y1 - reach)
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
    // The same outline found twice (from strokes and as a loop) keeps its rounded corners.
    else outer.rect = { ...outer.rect, rounded: Math.max(outer.rect.rounded ?? 0, r.rounded ?? 0) };
  }
  return kept;
}

/**
 * Small circles in the line work: drains. A circle comes out of a CAD export
 * as three to eight curves end to end; chain them until the chain closes.
 */
export function smallCircles(arcs: FixtureInput['arcs'], tol = 3): (Point & { arcs: FixtureInput['arcs'] })[] {
  const short = arcs.filter((a) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1) <= DRAIN_MAX);
  const used = new Set<number>();
  const out: (Point & { arcs: FixtureInput['arcs'] })[] = [];
  const same = (ax: number, ay: number, bx: number, by: number) => Math.abs(ax - bx) <= tol && Math.abs(ay - by) <= tol;
  for (let i = 0; i < short.length; i++) {
    if (used.has(i)) continue;
    const chain = [i];
    let end = { x: short[i].x2, y: short[i].y2 };
    const start = { x: short[i].x1, y: short[i].y1 };
    let closed = false;
    while (chain.length < 8 && !closed) {
      const j = short.findIndex((a, k) => !chain.includes(k) && !used.has(k) && (same(a.x1, a.y1, end.x, end.y) || same(a.x2, a.y2, end.x, end.y)));
      if (j < 0) break;
      const a = short[j];
      end = same(a.x1, a.y1, end.x, end.y) ? { x: a.x2, y: a.y2 } : { x: a.x1, y: a.y1 };
      chain.push(j);
      closed = same(end.x, end.y, start.x, start.y);
    }
    // Three ends at least, spread both ways: a scallop drawn twice also "closes", but on one chord.
    if (!closed || chain.length < 3) continue;
    const pts = chain.flatMap((k) => [{ x: short[k].x1, y: short[k].y1 }, { x: short[k].x2, y: short[k].y2 }]);
    const c = { x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
    const d = 2 * Math.max(...pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
    const spanX = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const spanY = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    if (d < DRAIN_MIN || d > DRAIN_MAX || Math.min(spanX, spanY) < 0.6 * d) continue;
    chain.forEach((k) => used.add(k));
    out.push({ ...c, arcs: chain.map((k) => short[k]) });
  }
  return out;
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
      const radius = (x: number, y: number) => Math.hypot(x - hinge.x, y - hinge.y);
      const onLeafCircle = (x: number, y: number) => radius(x, y) > 0.7 * w && radius(x, y) < 1.12 * w;
      const roundHinge = (a: FixtureInput['arcs'][number]) => Math.abs(radius(a.x1, a.y1) - radius(a.x2, a.y2)) <= 0.02 * w + 5;
      const onSide = (x: number, y: number) => Math.sign((x - hinge.x) * nx + (y - hinge.y) * ny) === side;
      // The swing (or a dash of it) runs round the hinge: BOTH its ends lie
      // the same leaf's length away, a tenth of the leaf or more apart. A
      // revision cloud's scallop, a drain or a toilet's rounded corner only
      // touches that circle.
      return arcs.some(
        (a) =>
          Math.hypot(a.x2 - a.x1, a.y2 - a.y1) >= SWING_PIECE * w && roundHinge(a) &&
          onLeafCircle(a.x1, a.y1) && onLeafCircle(a.x2, a.y2) && (onSide(a.x1, a.y1) || onSide(a.x2, a.y2)),
      );
    });
  });
}

/**
 * The room a rectangle stands in: the one holding its centre, else the one it
 * touches — a kitchen run or a wardrobe often sits outside the traced floor,
 * whose outline stops at the cabinet fronts.
 */
function roomOf(r: Rect, rooms: DetectedRoom[], reach = 50): number {
  const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
  const inside = rooms.findIndex((rm) => insidePolygon(c, rm.points));
  if (inside >= 0) return inside;
  const TOUCH = reach;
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

/** A chimney is this big on each side, mm, and at most this much longer than it is wide. */
const CHIMNEY_MIN = 300;
const CHIMNEY_MAX = 1500;
const CHIMNEY_ASPECT = 2.2;
/** A chimney stands in a room or against its wall: this close to one. */
const CHIMNEY_REACH = 600;

/**
 * Chimneys read as solid black blocks in a picture's walls (rasterPlan/solidBlocks.ts), as the
 * library's chimney at the block's size. Boxes in mm; only a chimney's size, in or beside a room.
 */
/** A chimney is filled black; a hob may be grey with lighter rings (solidBlocks.ts HOB_BLACK). */
const CHIMNEY_TONE = 80;

/**
 * The dark blocks of a picture: the hob in a kitchen (Treor 26 okt), a chimney anywhere else if it is
 * black. `isKitchen` says it of a room index.
 */
export function solidFixtures(blocks: { x0: number; y0: number; x1: number; y1: number; tone: number }[], rooms: DetectedRoom[], isKitchen: (room: number) => boolean): Fixture[] {
  // A block past the rooms' outer edge is the outer wall's own corner, black like the rest of it, never a chimney
  // (Gotlandsgatan 27 nov: the bedroom's corner by the window read as one).
  const xs = rooms.flatMap((r) => r.points.map((p) => p.x)), ys = rooms.flatMap((r) => r.points.map((p) => p.y));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const inTheWall = (b: { x0: number; y0: number; x1: number; y1: number }) => {
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    return cx < minX || cx > maxX || cy < minY || cy > maxY;
  };
  return blocks.flatMap((b) => (rooms.length && inTheWall(b) ? [] : chimneyFixtures([b], rooms)).flatMap(({ part, ...f }): Fixture[] => {
    // A picture's hob: the wall behind it stays a wall (outlineWalls' nearFixture skips picture furniture).
    if (isKitchen(f.room)) return [{ ...f, inner: true, solid: true, picture: true }];
    return b.tone <= CHIMNEY_TONE ? [{ ...f, part }] : [];
  }));
}

export function chimneyFixtures(blocks: { x0: number; y0: number; x1: number; y1: number }[], rooms: DetectedRoom[]): Fixture[] {
  const out: Fixture[] = [];
  for (const b of blocks) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (Math.min(w, h) < CHIMNEY_MIN || Math.max(w, h) > CHIMNEY_MAX || Math.max(w, h) > CHIMNEY_ASPECT * Math.min(w, h)) continue;
    const room = roomOf({ ...b, layer: '', sides: [] }, rooms, CHIMNEY_REACH);
    if (room < 0) continue;
    out.push({
      x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w, h,
      rotationDeg: 0,
      layer: '',
      room,
      againstWall: true,
      inner: false,
      drains: 0,
      rounded: false,
      part: { kind: 'chimney', across: w, along: h, rotationDeg: 0 },
    });
  }
  return out;
}

/** A stair flight this close to a room is in the plan (a wall and a stairwell's landing away). */
const STAIR_REACH = 1000;

export function findFixtures(input: FixtureInput): Fixture[] {
  const { hs, vs } = splitAxes(input.lines);
  const drains = smallCircles(input.arcs);
  // A drain's quarter circles end a leaf's reach from a hinge as easily as a swing does: they confirm no swing.
  const drainArcs = new Set(drains.flatMap((d) => d.arcs));
  const swingArcs = input.arcs.filter((a) => !drainArcs.has(a));
  const drainsIn = (r: Rect) => drains.filter((d) => d.x > r.x0 && d.x < r.x1 && d.y > r.y0 && d.y < r.y1).length;
  const rects: Rect[] = [
    ...strokeRects(input.lines, input.arcs),
    ...input.loops.map((l): Rect => ({ x0: l.x, y0: l.y, x1: l.x + l.w, y1: l.y + l.h, layer: l.layer, sides: [] })),
    // A toilet whose round end is only curves: no fourth line for the rectangle finder.
    // Two paired wall faces ending in a round wall end are no toilet.
    ...findArches(input.lines, input.arcs)
      .filter((a) => !(input.wallLines.has(a.sides[0]) && input.wallLines.has(a.sides[1])))
      .map((a): Rect => ({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1, layer: a.sides[0].layer, sides: [], rounded: 2 })),
  ].filter((r) => {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    const drained = drainsIn(r) > 0;
    const sanitary = (r.rounded ?? 0) >= 2 || drained;
    if (Math.min(w, h) < (sanitary ? SMALL_SIDE : MIN_SIDE) || Math.max(w, h) > MAX_SIDE) return false;
    // Long sides that are paired wall faces: a wall piece or a window, not a cabinet.
    const [top, bottom, left, right] = r.sides;
    const [a, b] = w >= h ? [top, bottom] : [left, right];
    if (a && input.wallLines.has(a) && input.wallLines.has(b)) return false;
    // A basin's bowl drawn inside its rim runs nearly edge to edge, like a
    // divider. In a box with a drain, only a line that reaches both sides
    // exactly divides it; a bowl stops short.
    const basinSized = drained && Math.max(w, h) <= BASIN_MAX;
    return !crossesWall(r, input.walls) && !isRowOfCells(r, hs, vs, basinSized ? EXACT : TOL);
  });

  const out: Fixture[] = [];
  // Stair flights first: their nosings close boxes the rectangle finder would take for cabinets.
  const stairs = findStairs([...input.lines, ...(input.stairLines ?? [])]);
  const inStair = (c: Point) => stairs.some((s) => {
    const [hw, hh] = s.rotationDeg % 180 === 0 ? [s.across / 2, s.along / 2] : [s.along / 2, s.across / 2];
    return Math.abs(c.x - s.x) <= hw && Math.abs(c.y - s.y) <= hh;
  });
  for (const s of stairs) {
    const [hw, hh] = s.rotationDeg % 180 === 0 ? [s.across / 2, s.along / 2] : [s.along / 2, s.across / 2];
    // A stairwell is seldom named: the flight belongs to the plan when it stands beside a room.
    const room = roomOf({ x0: s.x - hw, y0: s.y - hh, x1: s.x + hw, y1: s.y + hh, layer: '', sides: [] }, input.rooms, STAIR_REACH);
    if (room < 0) continue;
    out.push({
      x: s.x, y: s.y, w: 2 * hw, h: 2 * hh,
      rotationDeg: hw >= hh ? 0 : 90,
      layer: '',
      room,
      againstWall: false,
      inner: false,
      drains: 0,
      rounded: false,
      part: { kind: 'stair', across: s.across, along: s.along, rotationDeg: s.rotationDeg },
    });
  }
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
    if (inSwing(c, input.doors, swingArcs) || inStair(c)) continue;
    const poly = input.rooms[room].points;
    const mids = [{ x: c.x, y: r.y0 }, { x: c.x, y: r.y1 }, { x: r.x0, y: c.y }, { x: r.x1, y: c.y }];
    out.push({
      x: c.x, y: c.y, w, h,
      rotationDeg: w >= h ? 0 : 90,
      layer: r.layer,
      room,
      againstWall: mids.some((m) => distToPolygon(m, poly) <= HAND || nearWall(m)),
      inner,
      drains: drainsIn(r),
      rounded: (r.rounded ?? 0) >= 2,
    });
  }
  return out;
}
