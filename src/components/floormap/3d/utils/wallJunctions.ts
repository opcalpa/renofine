/**
 * Where two walls meet in 3D, exactly one of them fills the junction.
 *
 * The plan stores a wall end that meets another wall on that wall's centre
 * line. Drawn as two boxes, the meeting walls then overlap: their tops (and
 * bottoms) lie in the same plane over the overlap, and the graphics card picks
 * one at random per frame — the flicker — while an L corner lacks the square
 * outside both boxes.
 *
 * Here each end is moved along its wall:
 * - **T** (an end inside another wall's run): the stub stops at the through
 *   wall's face. A wall continued in a straight line past the junction counts
 *   as through.
 * - **L** (two ends meeting): the longer wall runs on to the shorter one's
 *   outer face and fills the corner; the shorter stops at the longer's face.
 * - A cross, or an end that only touches a face, is left as it is.
 *
 * Distances are in the walls' own units (mm in the scene).
 */

interface Point {
  x: number;
  y: number;
}

export interface JunctionWall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

/** A run-on end lies in the plane of this face of the wall it fills the corner of. */
export interface CornerFace {
  wallId: string;
  side: 'front' | 'back';
}

/** How far each end moves inward (positive = shorter, negative = longer). */
export interface WallEndShift {
  start: number;
  end: number;
  /** Where an end runs on to a corner's outside: the face its end face continues, so it is painted alike. */
  startFace?: CornerFace;
  endFace?: CornerFace;
}

/** Below this sine of the angle between two walls they run in a line. */
const PARALLEL_SIN = 0.2;
/** Ends this close count as the same point; an end this far past a face is still at it. */
const TOUCH = 5;

interface Frame {
  wall: JunctionWall;
  a: Point;
  b: Point;
  u: Point;
  n: Point;
  length: number;
  half: number;
}

function frameOf(wall: JunctionWall): Frame | null {
  const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  if (length === 0) return null;
  const u = { x: (wall.x2 - wall.x1) / length, y: (wall.y2 - wall.y1) / length };
  return { wall, a: { x: wall.x1, y: wall.y1 }, b: { x: wall.x2, y: wall.y2 }, u, n: { x: -u.y, y: u.x }, length, half: wall.thickness / 2 };
}

const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y;
const sub = (p: Point, q: Point) => ({ x: p.x - q.x, y: p.y - q.y });
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const parallel = (f: Frame, g: Frame) => Math.abs(f.u.x * g.u.y - f.u.y * g.u.x) < PARALLEL_SIN;

/** Signed distance from `o`'s centre line, along `o`'s normal. */
const across = (p: Point, o: Frame) => dot(sub(p, o.a), o.n);
const along = (p: Point, o: Frame) => dot(sub(p, o.a), o.u);

/** Inside `o`'s body (its run between its ends, across its thickness). */
function insideBody(p: Point, o: Frame): boolean {
  const t = along(p, o);
  return Math.abs(across(p, o)) < o.half + TOUCH && t > -TOUCH && t < o.length + TOUCH;
}

/** Another wall in line with `f` that has an end at `p`: together they run straight through. */
function continuesStraight(f: Frame, p: Point, frames: Frame[]): boolean {
  return frames.some((g) => g !== f && parallel(f, g) && (dist(g.a, p) < TOUCH || dist(g.b, p) < TOUCH));
}

/**
 * How far inward from `end` (along `inward`) the wall's end face reaches the
 * near face of `o`: the corner that gets there first decides, so no part of the
 * end face is left outside `o` (no gap) and none of it lies in `o`'s face.
 */
function trimTo(f: Frame, end: Point, inward: Point, o: Frame): number {
  const cos = dot(inward, o.n);
  if (Math.abs(cos) < PARALLEL_SIN) return 0;
  const face = Math.sign(cos) * o.half;
  const corners = [1, -1].map((s) => ({ x: end.x + f.n.x * f.half * s, y: end.y + f.n.y * f.half * s }));
  return Math.max(0, Math.min(...corners.map((c) => (face - across(c, o)) / cos)));
}

/** Which face of `o` an end running outward along `inward` reaches: the side away from the wall. */
function farSide(inward: Point, o: Frame): 'front' | 'back' {
  return dot(inward, o.n) < 0 ? 'front' : 'back';
}

/** How far outward from `end` the centre line runs to `o`'s far face (the outside of the corner). */
function extendTo(end: Point, inward: Point, o: Frame): number {
  const cos = dot(inward, o.n);
  if (Math.abs(cos) < PARALLEL_SIN) return 0;
  const face = -Math.sign(cos) * o.half;
  return Math.max(0, (across(end, o) - face) / cos);
}

/** The longer wall fills an L corner; equal lengths are settled by id, so both ends agree. */
const keeps = (f: Frame, o: Frame) =>
  Math.abs(f.length - o.length) > TOUCH ? f.length > o.length : f.wall.id < o.wall.id;

export function wallEndShifts(walls: JunctionWall[]): Map<string, WallEndShift> {
  const frames = walls.map(frameOf).filter((f): f is Frame => !!f);
  const result = new Map<string, WallEndShift>();

  for (const f of frames) {
    const shift: WallEndShift = { start: 0, end: 0 };
    for (const which of ['start', 'end'] as const) {
      const end = which === 'start' ? f.a : f.b;
      const inward = which === 'start' ? f.u : { x: -f.u.x, y: -f.u.y };
      if (continuesStraight(f, end, frames)) continue;
      let trim = 0;
      let extend = 0;
      let face: CornerFace | undefined;
      for (const o of frames) {
        if (o === f || parallel(f, o) || !insideBody(end, o)) continue;
        // An L: one of o's ends lies in this junction too, and o does not run on past it.
        const oEnd = [o.a, o.b].find((p) => dist(p, end) < f.half + o.half + TOUCH && insideBody(p, f));
        const corner = !!oEnd && !continuesStraight(o, oEnd, frames);
        if (corner && keeps(f, o)) {
          const d = extendTo(end, inward, o);
          if (d > extend) {
            extend = d;
            face = { wallId: o.wall.id, side: farSide(inward, o) };
          }
        } else trim = Math.max(trim, trimTo(f, end, inward, o));
      }
      shift[which] = trim > 0 ? trim : -extend;
      if (trim <= 0 && extend > 0 && face) shift[which === 'start' ? 'startFace' : 'endFace'] = face;
    }
    // Never trimmed away: a wall shorter than its junctions keeps its own length.
    if (shift.start + shift.end >= f.length - 1) continue;
    if (shift.start !== 0 || shift.end !== 0) result.set(f.wall.id, shift);
  }
  return result;
}
