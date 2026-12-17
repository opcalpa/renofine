/**
 * Where a moved object ends up, the same in every view (dom 7 dec, docs/beslut-fable-2026-12-07-en-placeringsregel.md):
 * the view says where the hand is, this says where the thing goes. Fixed order: the wall, the neighbour, never into
 * anything, rest on what is under it, and say what it stopped against. The reaches are the view's (pixels in the plan,
 * millimetres in 3D); the result is not.
 *
 * Pure: shapes in, a placement out. The caller executes it with `applySettled`.
 */
import type { FloorMapShape } from '../../types';
import { getObjectDef, objectPlacement, trySnapObjectToWall, worldFromWallRelative } from './objectModel';
import { EDGE_SNAP_MM, opensFor, snapAlongWall, snapFreeObject, type SnapFace } from './objectSnap';
import type { SnapGuideLine } from '../state/uiStore';
import { objectSize, objectSizeUpdates } from './objectSize';
import { CARRIES_FROM_MM, overOnPlan, clearBoxOf, clearShift, clearanceOthersWithIds, obstaclesWithIds, restOnTop, type ClearBox } from './objectClearance';
import { flatOnWall } from './objectSnap';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';
import i18n from '@/i18n/config';
import { objectLabel, roomLabel } from '../layersTree/homeTree';
import { landedIn, otherRoomAt, setDownAt, withSetDown } from './crossRoom';
import { cornerFit } from './cornerFit';
import { adapts } from './builtinAround';
import { fireplaceFootprintMM, fireplaceFormUpdates, isCornerFireplace, isFireplace } from './hearth';
import { defWithPillarWall } from './pillarForm';
import { worldToMm } from '../core/units';
import { inFrontOfPassage } from '../geometry/wallPassages';
import { openingHeights, openingWidthMM } from '../geometry/openingGeometry';

type Point = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;

export interface MoveReach {
  /** How near the wall the object must come to catch it, and how far to let go (world units). */
  capture: number;
  release: number;
  /** Edge snap for free objects (world units). */
  edge: number;
  /** Edge snap along a wall (mm). */
  alongMm: number;
}

export interface MoveIntent {
  shape: FloorMapShape;
  /** Where the hand puts the object's centre (world units). */
  target: Point;
  /** What the view shows (an isolated piece of furniture hides the rest from snap and clash too). */
  shapes: FloorMapShape[];
  planId: string | null;
  /** On a wall before this step (the release reach applies). */
  attached: boolean;
  /** Cmd/Ctrl or the magnet off: no edge snap, no clash, no rest. */
  free: boolean;
  /** Cmd/Ctrl: it does not catch a wall either. */
  noWall?: boolean;
  /**
   * It sat with its back to a wall when the move began: the next wall it is brought to turns it, across the room too
   * (En flytt flyttar: "bara det som sitter med ryggen mot en vägg vänder sig mot nästa vägg"). Off its wall on the way
   * it is no longer on one, so the shape alone cannot say it (Carl 17 dec: a shelf dragged to a 45° wall stayed square).
   */
  backToWall?: boolean;
  reach: MoveReach;
  /** Moving along with it (the rest of a selection). */
  skip?: ReadonlySet<string>;
  /** The way the hand went since the last step: snaps pull that way, never back. */
  hand?: Point;
  /** The floor point the hand points at, when it is on a floor (not on or in a wall): another room's takes it there. */
  into?: Point;
  /**
   * The top (mm) of what the hand points at in 3D, under `target` (surfaceUnder.ts): the thing is set down there, on a
   * shelf of a bookcase, a wall shelf or a table (Carl 17 dec: "klicka med böckerna direkt på ett hyllplan så landar
   * dom där"). Where it cannot stand there, the plain move.
   */
  standOn?: number;
}

export interface Settled {
  center: Point;
  rotation: number;
  wallRelative: WallRel | null;
  /** The underside it comes to rest at (mm), when that differs from where it was. */
  bottom?: number;
  attached: boolean;
  /** The view's snap feedback: guide lines (plan) and lit faces (3D). */
  guides: SnapGuideLine[];
  faces: SnapFace[];
  /** What it stopped against instead of going in: an object id, or 'wall'. */
  stoppedBy?: string;
  /** A fireplace's form where it ends up: in an inside corner a corner fireplace, elsewhere straight (dom 7 dec § 1). */
  form?: 'corner' | 'straight';
  /** The room it was taken into (dom 11 dec): the hand pointed at that room's floor. */
  movedInto?: string;
}

/** The same turn, give or take half a degree. */
function sameTurn(a: number, b: number): boolean {
  const d = (((a - b) % 360) + 360) % 360;
  return d < 0.5 || d > 359.5;
}

/** The object's box with its centre moved to `center` (same turn) and its underside at `bottom`. */
function boxAt(shape: FloorMapShape, center: Point, bottom?: number): ClearBox | null {
  const box = clearBoxOf(shape);
  if (!box) return null;
  const was = objectPlacement(shape).center;
  const dx = center.x - was.x;
  const dy = center.y - was.y;
  const lift = bottom === undefined ? 0 : bottom - box.bottom;
  return { minX: box.minX + dx, maxX: box.maxX + dx, minY: box.minY + dy, maxY: box.maxY + dy, bottom: box.bottom + lift, top: box.top + lift };
}

/** The same object placed at `center`, `rotation`: what the box of a turned object is read from. */
function placedAt(shape: FloorMapShape, center: Point, rotation: number): FloorMapShape {
  return { ...shape, rotation, metadata: { ...shape.metadata, placementX: center.x, placementY: center.y, rotation } };
}

export { CARRIES_FROM_MM };

/** Rule 4: sunk at most 60 mm into what is under it, it lies on top. */
function restBottom(shape: FloorMapShape, center: Point, rotation: number, shapes: FloorMapShape[], skip: ReadonlySet<string>): number | undefined {
  const placed = placedAt(shape, center, rotation);
  const box = clearBoxOf(placed);
  if (!box) return undefined;
  const others = clearanceOthersWithIds(placed, shapes, skip).map((o) => o.box).filter((o) => o.top >= CARRIES_FROM_MM || o.carries);
  const bottom = Math.round(restOnTop(box, others));
  return bottom === Math.round(box.bottom) ? undefined : bottom;
}

export function settleMove(i: MoveIntent): Settled {
  if (i.standOn !== undefined && !i.free) {
    const landed = setDownOn(i, i.standOn);
    if (landed) return landed;
  }
  // Rule 6 (dom 11 dec): the hand on another room's floor takes it there, set down where the hand puts it and settled
  // from there as if it had stood in that room. If it does not fit there, it stays this side and stops at the wall.
  const room = i.free || i.noWall ? null : otherRoomAt([i.shape], i.into, i.shapes, i.planId);
  if (room) {
    const there = setDownAt(i.shape, i.target);
    const shapes = withSetDown(i.shapes, [there]);
    const settled = settleHere({ ...i, shape: there, shapes, attached: false });
    if (landedIn(room, settled.center, shapes, i.planId)) return { ...settled, movedInto: room.id };
  }
  return settleHere(i);
}

/** Rule 7 (Carl 17 dec): set down on the top the hand points at, as if put there by hand; null when it cannot stand there. */
function setDownOn(i: MoveIntent, top: number): Settled | null {
  const there = setDownAt(i.shape, i.target);
  const updates = objectSizeUpdates(there, { bottom: top }, i.shapes);
  const placed: FloorMapShape = updates ? { ...there, ...updates, metadata: { ...there.metadata, ...updates.metadata } } : there;
  const shapes = withSetDown(i.shapes, [placed]);
  const settled = settleHere({ ...i, shape: placed, shapes, attached: false });
  const bottom = settled.bottom ?? top;
  if (bottom <= 0) return { ...settled, bottom };
  // It must stand on something there: pushed off the board it was set on, it would float.
  const box = boxAt(placed, settled.center, bottom);
  const carriers = clearanceOthersWithIds(placed, shapes, i.skip ?? new Set()).map((o) => o.box).filter((o) => o.top >= CARRIES_FROM_MM || o.carries);
  const stands = !!box && carriers.some((o) => Math.abs(o.top - bottom) < 2 && overOnPlan(box, o));
  return stands ? { ...settled, bottom } : null;
}

/** The built-in bookcase the hand is in, and where the thing stands in it: on its wall, back to the wall, at the hand. */
function builtinIn(shape: FloorMapShape, target: Point, shapes: FloorMapShape[], planId: string | null, size: ReturnType<typeof objectSize>): Pick<Settled, 'center' | 'rotation' | 'wallRelative'> | null {
  if (!size?.depth) return null;
  const host = shapes.find((b) => {
    if (b.id === shape.id || !adapts(b) || !b.wallRelative?.wallId || (planId && b.planId && b.planId !== planId)) return false;
    const box = clearBoxOf(b);
    return !!box && target.x >= box.minX && target.x <= box.maxX && target.y >= box.minY && target.y <= box.maxY;
  });
  const rb = host?.wallRelative;
  const wall = rb ? shapes.find((s) => s.id === rb.wallId && s.type === 'wall') : undefined;
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (!rb || !wall || typeof c?.x1 !== 'number' || typeof c.y1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y2 !== 'number') return null;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  const hostDepth = objectSize(host)?.depth ?? 0;
  if (!len) return null;
  const along = worldToMm(((target.x - c.x1) * (c.x2 - c.x1) + (target.y - c.y1) * (c.y2 - c.y1)) / len);
  const out = rb.perpendicularOffset >= 0;
  const rel: WallRel = {
    wallId: rb.wallId,
    distanceFromWallStart: along - size.width / 2,
    perpendicularOffset: out ? rb.perpendicularOffset : rb.perpendicularOffset + hostDepth - size.depth,
    width: size.width,
    depth: size.depth,
    height: size.height ?? 0,
    elevationBottom: size.bottom ?? 0,
  };
  const placed = worldFromWallRelative(rel, wall);
  return placed ? { center: placed.center, rotation: placed.rotation, wallRelative: rel } : null;
}

function settleHere(i: MoveIntent): Settled {
  const { shape, target, shapes, planId, free, reach } = i;
  const skip = i.skip ?? new Set<string>();
  const rotation = objectPlacement(shape).rotation;
  const def = defWithPillarWall(shape, getObjectDef(shape));
  let size = objectSize(shape);

  // 0. An inside corner: a fireplace let go near one stands in it as a corner fireplace, back and side on the two
  // faces. Elsewhere it is straight, and is snapped to the wall at the straight one's footprint.
  const fireplace = isFireplace(shape);
  let form: Settled['form'];
  if (fireplace) {
    const corner = free || i.noWall ? null : cornerFit(shape, target, shapes, planId);
    if (corner) return { center: corner.center, rotation: corner.rotation, wallRelative: null, attached: false, guides: [], faces: [], form: 'corner' };
    // Straight again only when it leaves a corner it stood in: Cmd or the magnet off keeps the form, and a corner
    // fireplace set by hand in a corner the rule does not see (88°) is not undone by a nudge (code review 7 dec).
    const leftCorner = !free && !i.noWall && (!isCornerFireplace(shape) || !!cornerFit(shape, objectPlacement(shape).center, shapes, planId));
    if (leftCorner) {
      form = 'straight';
      const straight = isCornerFireplace(shape) ? fireplaceFootprintMM(shape, false) : null;
      if (straight && size) size = { ...size, width: straight.width, depth: straight.depth };
    }
  }

  // 0b. Into a built-in bookcase (Carl 17 dec: "ska väl gå att dra in den så den byggs in"): what it opens round, with the
  // hand in the bookcase, goes in there with its back to the bookcase's wall, turned as the bookcase, whichever way it
  // stood; the bookcase opens round it (builtinAround.ts). The way any thing goes onto a wall, here through the bookcase.
  const inBuiltin = free || i.noWall || !opensFor(shape) ? null : builtinIn(shape, target, shapes, planId, size);
  if (inBuiltin) return { ...inBuiltin, attached: true, guides: [], faces: [] };

  // 1. The wall: what belongs against a wall catches it within reach.
  const snapped = def?.wallBehavior.attachesToWall && !i.noWall
    ? trySnapObjectToWall(
        def,
        target,
        shapes,
        planId,
        i.attached ? reach.release : reach.capture,
        shape.wallRelative,
        size ? { width: size.width, depth: size.depth ?? def.dimensions.depth, height: size.height, bottom: size.bottom } : undefined,
        objectPlacement(shape).center
      )
    : null;
  // A move keeps the turn (dom 8 dec, L2): the wall takes it only when its back already faces the wall, or when it sat
  // with its back to a wall and goes on to the next one round the corner. Anything else goes the free way: it lies
  // flat against the wall face as it stands (the free snap), and never into it.
  // A loose thing in front of an opening without a door has no wall there: it goes on into the opening (Carl 16 dec).
  if (snapped && !inOpenWall(shape, snapped.wallRelative, shapes) && (shape.wallRelative?.wallId || i.backToWall || sameTurn(rotation, snapped.rotation))) {
    let { wallRelative, center, rotation: turned } = snapped;
    // 2. The neighbour along the wall.
    // Where it is going (this wall), so a built-in bookcase there that opens round it is no neighbour (code review 17 dec).
    const going = { ...shape, wallRelative };
    const start = free ? wallRelative.distanceFromWallStart : snapAlongWall(shape.id, wallRelative, shapes, reach.alongMm, going);
    const wall = shapes.find((s) => s.id === wallRelative.wallId);
    if (start !== wallRelative.distanceFromWallStart && wall) {
      wallRelative = { ...wallRelative, distanceFromWallStart: start };
      const placed = worldFromWallRelative(wallRelative, wall);
      if (placed) ({ center, rotation: turned } = placed);
    }
    // 3. Never into anything along the wall either: the first unit on the way stops it at its end (renofine-5e 8 dec:
    // a base unit dragged along the row jumped the dishwasher and landed in the next unit).
    const stop = free ? null : alongWallStop(shape, wallRelative, shapes, skip);
    if (stop && wall) {
      wallRelative = { ...wallRelative, distanceFromWallStart: stop.start };
      const placed = worldFromWallRelative(wallRelative, wall);
      if (placed) ({ center, rotation: turned } = placed);
    }
    // 3b. Never in a door or an opening at its own height (Carl 10 dec): past the opening's middle it is on the far side,
    // unless a unit stands there (kodgranskning 13 dec: it jumped the door into its neighbour); then the near side, and
    // when neither side is free it stays where it stood.
    const taken = free ? () => false : unitAt(going, wallRelative, shapes, skip);
    // A built-in bookcase goes over a door: it opens there (builtinAround.ts, Carl 17 dec).
    const clear = free ? null : clearOfOpenings(wallRelative, shapes, taken, adapts(shape));
    const stays = clear === 'stay' && shape.wallRelative?.wallId === wallRelative.wallId;
    if (stays) wallRelative = { ...wallRelative, distanceFromWallStart: shape.wallRelative!.distanceFromWallStart };
    if (stays && wall) {
      const placed = worldFromWallRelative(wallRelative, wall);
      if (placed) ({ center, rotation: turned } = placed);
    }
    if (clear && clear !== 'stay' && wall) {
      wallRelative = clear;
      const placed = worldFromWallRelative(wallRelative, wall);
      if (placed) ({ center, rotation: turned } = placed);
    }
    // 4. Rest on what is under it (a board along the wall over the base units).
    const bottom = free ? undefined : restBottom(shape, center, turned, shapes, skip);
    return { center, rotation: turned, wallRelative, bottom, attached: true, guides: [], faces: [], form, stoppedBy: stop?.id };
  }

  // 2. The neighbour, free in the room.
  const snap = free ? null : snapFreeObject(shape, target, shapes, planId, reach.edge, i.hand);
  const at = snap ? snap.center : target;
  if (free) return { center: at, rotation, wallRelative: null, attached: false, guides: [], faces: [], form };
  // 4 before 3: what has sunk a little into what is under it rises onto it, and is then clear of it.
  const bottom = restBottom(shape, at, rotation, shapes, skip);
  // 3. Never into anything, walls included; it stops at the face it came from.
  const { center, stoppedBy } = keepClearAt(shape, at, bottom, shapes, skip);
  return { center, rotation, wallRelative: null, bottom, attached: false, guides: snap?.guides ?? [], faces: snap?.faces ?? [], stoppedBy, form };
}

/** A loose thing whose place on the wall is an opening it fits through; what already sits on the wall goes past it. */
function inOpenWall(shape: FloorMapShape, next: WallRel, shapes: FloorMapShape[]): boolean {
  if (shape.wallRelative?.wallId) return false;
  const wall = shapes.find((s) => s.id === next.wallId);
  const from = next.distanceFromWallStart;
  return !!wall && inFrontOfPassage(wall, shapes, from, from + next.width, (next.elevationBottom ?? 0) + (next.height ?? 0));
}

/** The units on the same wall and side, in the same height, that a thing moved along the wall could run into. */
function unitsAlong(shape: FloorMapShape, next: WallRel, shapes: FloorMapShape[], skip: ReadonlySet<string>, side: boolean, bottom: number, top: number) {
  const eligible = new Set(clearanceOthersWithIds(shape, shapes, skip).map((o) => o.id));
  return shapes
    .filter((s) => eligible.has(s.id) && s.wallRelative?.wallId === next.wallId && (s.wallRelative.perpendicularOffset >= 0) === side)
    .map((s) => ({ id: s.id, rel: s.wallRelative! }))
    .filter(({ rel }) => Math.min(top, (rel.elevationBottom ?? 0) + (rel.height ?? 0)) - Math.max(bottom, rel.elevationBottom ?? 0) > 1)
    .map(({ id, rel }) => ({ id, s0: rel.distanceFromWallStart, s1: rel.distanceFromWallStart + rel.width }));
}

/** Is a unit standing where the thing would start at `start` (along `next`'s wall)? */
function unitAt(shape: FloorMapShape, next: WallRel, shapes: FloorMapShape[], skip: ReadonlySet<string>): (start: number) => boolean {
  const bottom = next.elevationBottom ?? 0;
  const units = unitsAlong(shape, next, shapes, skip, next.perpendicularOffset >= 0, bottom, bottom + (next.height ?? 0));
  return (start) => units.some((u) => Math.min(start + next.width, u.s1) - Math.max(start, u.s0) > 1);
}

/**
 * A hung thing slid along its own wall (3D, looked at nearly level): the neighbour snap, then rule 3, so the first unit
 * on the way stops it at its end as the level drag does (kort hung-along-wall-stops). The stop's id names what it hit.
 */
export function slideAlongWall(shape: FloorMapShape, next: WallRel, shapes: FloorMapShape[], free: boolean, skip: ReadonlySet<string> = new Set<string>()): { start: number; stopId: string | null } {
  if (free) return { start: next.distanceFromWallStart, stopId: null };
  const snapped = { ...next, distanceFromWallStart: snapAlongWall(shape.id, next, shapes, EDGE_SNAP_MM) };
  // What moves with it (a row of wall cabinets dragged as one) is never what stops it (code review 14 dec).
  const stop = alongWallStop(shape, snapped, shapes, skip);
  return stop ? { start: stop.start, stopId: stop.id } : { start: snapped.distanceFromWallStart, stopId: null };
}

/**
 * Rule 3 along a wall: moving along its wall from where it stood, the first unit on the same wall and side, in the same
 * height, stops it at its end. Only what it could clash with counts (not a socket flat on the wall, not its host).
 */
function alongWallStop(shape: FloorMapShape, next: WallRel, shapes: FloorMapShape[], skip: ReadonlySet<string>): { start: number; id: string } | null {
  const was = shape.wallRelative;
  if (!was?.wallId || was.wallId !== next.wallId) return null;
  const from = was.distanceFromWallStart;
  const to = next.distanceFromWallStart;
  if (Math.abs(to - from) < 0.5) return null;
  const width = next.width;
  const side = next.perpendicularOffset >= 0;
  const bottom = next.elevationBottom ?? 0;
  const top = bottom + (next.height ?? 0);
  const units = unitsAlong(shape, next, shapes, skip, side, bottom, top);
  let best: { start: number; id: string } | null = null;
  for (const { id, s0, s1 } of units) {
    if (to > from && s0 >= from + width - 1 && s0 < to + width - 0.5) {
      const start = s0 - width;
      if (!best || start < best.start) best = { start, id };
    }
    if (to < from && s1 <= from + 1 && s1 > to + 0.5) {
      if (!best || s1 > best.start) best = { start: s1, id };
    }
  }
  return best;
}

/**
 * A thing on a wall moved out of the doors, windows and openings in that wall that it would cover at its own height: to
 * the side of the opening its middle is on, so a drag across one jumps it. Null when it covers none.
 */
/** An opening with its sill lower than this is walked through: a door, an opening to the floor (wallRowObstacles). */
const WALK_THROUGH_SILL_MM = 50;

export function clearOfOpenings(next: WallRel, shapes: FloorMapShape[], taken: (start: number) => boolean = () => false, overDoors = false): WallRel | 'stay' | null {
  const wall = shapes.find((s) => s.id === next.wallId);
  const c = wall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return null;
  const lengthMM = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
  const bottom = next.elevationBottom ?? 0;
  const top = bottom + (next.height ?? 0);
  const spans = shapes
    .filter((s) => s.type === 'opening' && s.parentWallId === next.wallId)
    .filter((o) => {
      const { heightMM, sillMM } = openingHeights(o);
      // A built-in bookcase goes over a door (it opens there, builtinAround.ts), never over a window (code review 17 dec).
      if (overDoors && sillMM < WALK_THROUGH_SILL_MM) return false;
      return Math.min(top, sillMM + heightMM) - Math.max(bottom, sillMM) > 1;
    })
    .map((o) => {
      const mid = (o.positionOnWall ?? 0.5) * lengthMM;
      const half = openingWidthMM(o) / 2;
      return { s0: mid - half, s1: mid + half, mid };
    });
  let start = next.distanceFromWallStart;
  let moved = false;
  for (let round = 0; round < 3; round++) {
    const hit = spans.find((o) => Math.min(start + next.width, o.s1) - Math.max(start, o.s0) > 1);
    if (!hit) break;
    const before = hit.s0 - next.width;
    const after = hit.s1;
    const fits = (at: number) => at >= 0 && at + next.width <= lengthMM && !taken(at);
    const wantsBefore = start + next.width / 2 < hit.mid;
    const order = wantsBefore ? [before, after] : [after, before];
    const to = order.find(fits);
    if (to === undefined) return 'stay';
    start = to;
    moved = true;
  }
  return moved ? { ...next, distanceFromWallStart: start } : null;
}

/**
 * Rule 3 with the name of what it stopped against. The way there counts, not only the place (3D-ronden 8 dec: a sofa
 * dragged far past the wall stood outside the room, clear of everything there): the first thing it would run into on
 * the way stops it, unless it already stood in it when the drag began.
 */
function keepClearAt(shape: FloorMapShape, at: Point, bottom: number | undefined, shapes: FloorMapShape[], skip: ReadonlySet<string>): { center: Point; stoppedBy?: string } {
  if (shape.wallRelative && flatOnWall(shape, shape.wallRelative)) return { center: at };
  const was = objectPlacement(shape).center;
  const obstacles = obstaclesWithIds(shape, shapes, skip);
  const stop = firstStopOnTheWay(shape, was, at, bottom, obstacles);
  const target = stop ?? at;
  const moved = boxAt(shape, target, bottom);
  if (!moved) return { center: at };
  const out = clearShift(moved, obstacles.map((o) => o.box), { dx: was.x - target.x, dy: was.y - target.y });
  if (stop && out.dx === 0 && out.dy === 0) return { center: target };
  if (out.dx === 0 && out.dy === 0) return { center: at };
  const hit = obstacles.find((o) => overlaps(moved, o.box));
  return { center: { x: target.x + out.dx, y: target.y + out.dy }, stoppedBy: hit?.id };
}

/** Where on the way from `was` to `at` it first runs into something it was clear of; null when the way is clear. */
function firstStopOnTheWay(shape: FloorMapShape, was: Point, at: Point, bottom: number | undefined, obstacles: { box: ClearBox }[]): Point | null {
  const start = boxAt(shape, was, bottom);
  if (!start) return null;
  const free = obstacles.filter((o) => !overlaps(start, o.box));
  const dist = Math.hypot(at.x - was.x, at.y - was.y);
  // Steps of half the thing's smallest side: nothing as thick as a wall slips between two of them.
  const step = Math.max(1e-6, Math.min(start.maxX - start.minX, start.maxY - start.minY) / 2);
  const n = Math.ceil(dist / step);
  for (let k = 1; k < n; k++) {
    const p = { x: was.x + ((at.x - was.x) * k) / n, y: was.y + ((at.y - was.y) * k) / n };
    const box = boxAt(shape, p, bottom);
    if (box && free.some((o) => overlaps(box, o.box))) return p;
  }
  return null;
}

/**
 * Where a turned object stands (3D-ronden 8 dec: a turned sofa put its armrest into the table, a board turned against the
 * wall went half into it): the same rule as a move, never into anything. It turns where it stands and, where that
 * would put it into something, slides the shortest way out: a board turned against the wall pivots off the wall face.
 */
export function settleTurn(shape: FloorMapShape, rotation: number, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): Point {
  const { center } = objectPlacement(shape);
  const turned = { ...placedAt(shape, center, rotation), wallRelative: undefined };
  const box = clearBoxOf(turned);
  if (!box) return center;
  const start = clearBoxOf(shape);
  // What it already stood in is not its business now: only what the turn would put it into.
  const obstacles = obstaclesWithIds(turned, shapes, skip).filter((o) => !start || !overlaps(start, o.box));
  const out = clearShift(box, obstacles.map((o) => o.box));
  return { x: center.x + out.dx, y: center.y + out.dy };
}

const overlaps = (a: ClearBox, b: ClearBox): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.01 &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0.01 &&
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 1;

/** Executes a settled move: one place, then the underside it rests at. Inside the caller's gesture (one Ångra). */
export function applySettled(id: string, s: Settled): void {
  execute('object.moveTo', { id, center: s.center, rotation: s.rotation, wallRelative: s.wallRelative });
  if (s.form) {
    // The fireplace takes the form of where it stands (its own footprint with it).
    const moved = useFloorMapStore.getState().shapes.find((x) => x.id === id);
    const updates = moved ? fireplaceFormUpdates(moved, s.form === 'corner') : null;
    if (updates) execute('shape.update', { id, updates });
  }
  if (s.bottom === undefined) return;
  const shapes = useFloorMapStore.getState().shapes;
  const moved = shapes.find((x) => x.id === id);
  const updates = moved ? objectSizeUpdates(moved, { bottom: s.bottom }, shapes) : null;
  if (updates) execute('shape.update', { id, updates });
}

/** Rule 5: what the row at the hand says when the thing stopped instead of going in. */
export function stoppedAgainstLabel(stoppedBy: string, shapes: FloorMapShape[], moving = false): string {
  const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;
  const other = shapes.find((s) => s.id === stoppedBy);
  // A move says the way on (dom 11 dec: nothing told Carl how to get the cabinet back into the bedroom).
  if (!other && moving) return t('floormap.stop.againstWallMove', 'Stannar mot väggen · peka på golvet i nästa rum för att flytta dit');
  if (!other) return t('floormap.stop.against', 'Stannar mot {{name}}', { name: t('floormap.stop.wall', 'väggen') });
  return t('floormap.stop.against', 'Stannar mot {{name}}', { name: objectLabel(other, t) });
}

/** Rule 6: what the row at the hand says while the hand takes it into another room. */
export function movedIntoLabel(roomId: string, shapes: FloorMapShape[]): string {
  const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;
  const room = shapes.find((s) => s.id === roomId);
  return t('floormap.stop.movedInto', 'Flyttas till {{room}}', { room: room ? roomLabel(room, t) : '' });
}

/**
 * The row at the hand after a step: the room it was taken to (this step, or `nowIn` when that is not where the drag
 * began), else what it stopped against, else nothing.
 */
export function moveRowLabel(s: { movedInto?: string; stoppedBy?: string }, shapes: FloorMapShape[], nowIn?: string | null): string | null {
  const into = s.movedInto ?? nowIn;
  if (into) return movedIntoLabel(into, shapes);
  return s.stoppedBy ? stoppedAgainstLabel(s.stoppedBy, shapes, true) : null;
}
