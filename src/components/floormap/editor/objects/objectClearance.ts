/**
 * An object is never left standing inside another (object-move-too-easy-3d-2026-11-26, Carl 26 nov: "mitt skåp låst
 * inne i sängen"). When the boxes clash in the plan AND in height, the moved one slides to the nearest free place,
 * edge to edge. A top may lie on its sides and a shelf may hang over the bed: only real overlap counts. Pure: plan
 * world units across, millimetres up.
 */
import type { FloorMapShape } from '../../types';
import { shapeBounds } from '../geometry/bounds';
import { wallPieces } from '../geometry/wallPassages';
import { flatOnWall, opensRound } from './objectSnap';
import { objectHostOf } from './objectHost';
import { isUnifiedObjectShape, liesOnFloor, objectPlacement, wallHalfThicknessMM } from './objectModel';
import { isBoundary } from '../../utils/wallKind';
import { worldPerMm } from '../core/units';
import { objectSize } from './objectSize';
import { openPartBoxes } from './openParts';

export interface ClearBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Underside and top, mm above the floor. */
  bottom: number;
  top: number;
  /** A board of something open (a bookcase's floor): it carries what is set on it, however low it is. */
  carries?: boolean;
}

/**
 * Lower than this, a thing carries nothing: a floor drain (50 mm) under a bath or a cabinet is not something to stand
 * on, and a base unit lifted onto it would lose its worktop and plinth (code review 7 dec).
 */
export const CARRIES_FROM_MM = 100;

/** Boxes this close only touch (world units across, mm up). */
const TOUCH = 0.01;
const TOUCH_MM = 1;

const clash = (a: ClearBox, b: ClearBox): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > TOUCH &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > TOUCH &&
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > TOUCH_MM;

const shifted = (b: ClearBox, dx: number, dy: number): ClearBox => ({ ...b, minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy });

/**
 * The smallest shift that leaves `moving` clear of every box in `others`; {0, 0} when it already is. `back` is the way
 * back to where the drag came from: then the way out nearest to that place wins, so a thing pushed against another
 * stops at its face and never jumps through to the far side (Carl 1 dec: "då ska det väl ta stopp").
 */
export function clearShift(moving: ClearBox, others: ClearBox[], back?: { dx: number; dy: number }): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  // Nearest to where it came from when that is known, else the smallest shift.
  const cost = (w: { dx: number; dy: number }) => (back ? Math.hypot(dx + w.dx - back.dx, dy + w.dy - back.dy) : Math.hypot(w.dx, w.dy));
  for (let round = 0; round < 6; round++) {
    const at = shifted(moving, dx, dy);
    const hits = others.filter((o) => clash(at, o));
    if (!hits.length) return { dx, dy };
    // Every way out of every box it clashes with, nearest first; the first that is clear of all wins.
    const ways = hits
      .flatMap((o) => [
        { dx: o.minX - at.maxX, dy: 0 },
        { dx: o.maxX - at.minX, dy: 0 },
        { dx: 0, dy: o.minY - at.maxY },
        { dx: 0, dy: o.maxY - at.minY },
      ])
      .sort((a, b) => cost(a) - cost(b));
    const clear = ways.find((w) => !others.some((o) => clash(shifted(at, w.dx, w.dy), o)));
    const step = clear ?? ways[0];
    dx += step.dx;
    dy += step.dy;
    if (clear) return { dx, dy };
  }
  return { dx, dy };
}

/**
 * Over or under each other on the plan. A sliver under a millimetre is a touch, not an overlap (Carl 1 dec: a shelf
 * lifted out over the gables it lay tight between could not come down again: the rounding made it overlap them).
 */
export function overOnPlan(a: ClearBox, b: ClearBox): boolean {
  const sliver = Math.max(TOUCH, worldPerMm());
  return Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > sliver && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > sliver;
}

/**
 * The lift stops at what is over or under it (Carl 1 dec: "krocka ... golv, tak ... upp och ned"): from `from` toward
 * `to` (undersides, mm), the first top or underside of something over the same footprint that it would pass through
 * holds it there. Only what it was clear of at `from` can stop it.
 */
export function stopVertical(from: number, to: number, height: number, moving: ClearBox, others: ClearBox[]): number {
  let next = to;
  for (const o of others) {
    const over = overOnPlan(moving, o);
    if (!over) continue;
    if (next > from && from + height <= o.bottom + TOUCH_MM) next = Math.min(next, o.bottom - height);
    if (next < from && from >= o.top - TOUCH_MM) next = Math.max(next, o.top);
  }
  return next;
}

/** Lifting comes this close to a top or an underside and lands on it. */
export const LAND_SNAP_MM = 60;

/**
 * The lift lands (omdömesmodellen 30 nov): an object raised or lowered over another goes onto its top, or up
 * against its underside, when it comes within `snap` mm, edge to edge as in the plan. Only what is over or under
 * it on the plan counts. `bottom` is the raw underside in mm; the result is where it lands, or `bottom` itself.
 */
export function landBottom(bottom: number, height: number, moving: ClearBox, others: ClearBox[], snap = LAND_SNAP_MM): number {
  let best = bottom;
  let gap = snap;
  for (const o of others) {
    const over = overOnPlan(moving, o);
    if (!over) continue;
    for (const at of [o.top, o.bottom - height]) {
      if (at < 0) continue;
      const d = Math.abs(at - bottom);
      if (d <= gap) {
        gap = d;
        best = at;
      }
    }
  }
  return best;
}

/**
 * Where something standing a little inside what is under it comes to rest (board-snapped-to-wall-lands-in-cabinets,
 * Carl 6 dec: a board pushed along the wall over the base units stood 870–890, inside units topped at 880–900). It
 * rises onto the highest top it is sunk into by at most `snap`; sunk deeper it is an intent (a shelf in a cabinet) and
 * stays. Clear of everything, it stays where it is.
 */
export function restOnTop(moving: ClearBox, others: ClearBox[], snap = LAND_SNAP_MM): number {
  let rest = moving.bottom;
  for (const o of others) {
    if (!clash(moving, o)) continue;
    if (o.top <= moving.bottom || o.top - moving.bottom > snap) return moving.bottom;
    rest = Math.max(rest, o.top);
  }
  return rest;
}

/** An object's box for the clearance: its footprint and its height. */
export function clearBoxOf(shape: FloorMapShape): ClearBox | null {
  const b = shapeBounds(shape);
  const size = objectSize(shape);
  if (!b || !size) return null;
  return { ...b, bottom: size.bottom, top: size.bottom + (size.height ?? 0) };
}

/**
 * What `shape` must keep clear of: the other objects on its plan, except what lies on the floor (a rug: a chair
 * stands on it), what sits flat on a wall (a socket behind the sofa), what hangs on it or it hangs on, and `skip`.
 * Boards too: a board stops against a board in the same height (Carl 1 dec), and a seat goes onto its feet by the
 * lift, which lands from above.
 */
export function clearanceOthers(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): ClearBox[] {
  return clearanceOthersWithIds(shape, shapes, skip).map((o) => o.box);
}

/** `clearanceOthers` with the object each box belongs to: what a stop can name. */
export function clearanceOthersWithIds(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): { id: string; box: ClearBox }[] {
  const rug = liesOnFloor(shape);
  const hostId = objectHostOf(shape)?.id;
  return shapes
    .filter(
      (s) =>
        s.id !== shape.id &&
        !skip.has(s.id) &&
        isUnifiedObjectShape(s) &&
        !s.hidden &&
        (s.planId ?? null) === (shape.planId ?? null) &&
        liesOnFloor(s) === rug &&
        !(s.wallRelative && flatOnWall(s, s.wallRelative)) &&
        s.id !== hostId &&
        objectHostOf(s)?.id !== shape.id &&
        !opensRound(shape, s),
    )
    .flatMap((s) => (openPartBoxes(s) ?? [clearBoxOf(s)]).map((box) => ({ id: s.id, box })))
    .filter((o): o is { id: string; box: ClearBox } => o.box !== null);
}

/** A wall without a height of its own stands this high for the clearance: higher than any room. */
const WALL_TOP_MM = 100_000;

/**
 * The drawn walls on the plan as boxes to keep clear of (Carl 1 dec: "krocka mot ... skåp, väggar, golv, tak"):
 * straight along x or y, from the floor to their height; an invisible room boundary is no wall, and an opening without
 * a door is open up to its height (wallPassages). A slanted wall has no box and is left out.
 */
export function wallClearBoxes(shapes: FloorMapShape[], planId: string | null): ClearBox[] {
  const ppm = worldPerMm();
  const out: ClearBox[] = [];
  for (const s of shapes) {
    if (s.type !== 'wall' || s.hidden || isBoundary(s)) continue;
    if (planId && s.planId && s.planId !== planId) continue;
    const c = s.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
    if (typeof c?.x1 !== 'number' || typeof c.y1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y2 !== 'number') continue;
    const half = wallHalfThicknessMM(s) * ppm;
    const top = s.heightMM ?? WALL_TOP_MM;
    const axis = Math.abs(c.y1 - c.y2) < 0.5 ? 'x' : Math.abs(c.x1 - c.x2) < 0.5 ? 'y' : null;
    if (!axis) continue;
    const [from, to] = axis === 'x' ? [c.x1, c.x2] : [c.y1, c.y2];
    for (const p of wallPieces(s, axis, Math.min(from, to), Math.max(from, to), shapes)) {
      if (p.bottom >= top) continue;
      const across = axis === 'x' ? { minX: p.from, maxX: p.to, minY: c.y1 - half, maxY: c.y1 + half } : { minX: c.x1 - half, maxX: c.x1 + half, minY: p.from, maxY: p.to };
      out.push({ ...across, bottom: p.bottom, top });
    }
  }
  return out;
}

/** Everything a free object keeps clear of when it moves: the objects (clearanceOthers) and the walls. */
export function obstaclesFor(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): ClearBox[] {
  // What lies on the floor (a rug) goes under the walls' skirting as drawn; it is not stopped by them.
  const walls = liesOnFloor(shape) ? [] : wallClearBoxes(shapes, shape.planId ?? null);
  return [...clearanceOthers(shape, shapes, skip), ...walls];
}

/** `obstaclesFor` with what each box is: an object id, or 'wall'. */
export function obstaclesWithIds(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): { id: string; box: ClearBox }[] {
  const walls = liesOnFloor(shape) ? [] : wallClearBoxes(shapes, shape.planId ?? null);
  return [...clearanceOthersWithIds(shape, shapes, skip), ...walls.map((box) => ({ id: 'wall', box }))];
}

/**
 * Where a free object dragged to `at` may stand: against what it ran into, never in it, and never through to the far
 * side (stops at the face it came from). Plan and 3D alike; Cmd/Ctrl skips this in the callers.
 */
export function keepClear(shape: FloorMapShape, at: { x: number; y: number }, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): { x: number; y: number } {
  if (shape.wallRelative && flatOnWall(shape, shape.wallRelative)) return at;
  const box = clearBoxOf(shape);
  if (!box) return at;
  const was = objectPlacement(shape).center;
  const dx = at.x - was.x;
  const dy = at.y - was.y;
  const moved = { ...box, minX: box.minX + dx, maxX: box.maxX + dx, minY: box.minY + dy, maxY: box.maxY + dy };
  const out = clearShift(moved, obstaclesFor(shape, shapes, skip), { dx: -dx, dy: -dy });
  return { x: at.x + out.dx, y: at.y + out.dy };
}
