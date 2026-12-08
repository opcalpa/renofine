/**
 * How far an object stands from what is around it — behind it and to its left
 * and right, as seen from its front — and the move that sets one of those
 * distances exactly. The snap gets an object close; these numbers put it where
 * the drawing says (Carl 2026-10-13: "så länge exakta avstånd kan anges för hand").
 *
 * On a wall: behind = the gap to the wall face, left/right = the gap along the
 * wall to the next unit, opening or corner (what the drag guides read). Free:
 * the nearest object or wall face straight out from each side; only for an
 * object square to the plan, since nothing else has a clean "straight out".
 */

import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { liesOnFloor, objectPlacement, wallHalfThicknessMM, worldFromWallRelative, type Point } from './objectModel';
import { clearanceOthers, clearBoxOf, overOnPlan } from './objectClearance';
import { freeGapHitsWorld, freeGapsWorld, wallGapAround, wallGapTargets, type GapTarget, type WorldDir } from './objectSnap';

export type GapSide = 'back' | 'left' | 'right';

/** mm per side; null = nothing that way (a free object with open floor behind it). */
export type ObjectGaps = Record<GapSide, number | null>;

export interface GapMove {
  center: Point;
  rotation: number;
  wallRelative: FloorMapShape['wallRelative'] | null;
}

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

function hostWall(shape: FloorMapShape, shapes: FloorMapShape[]): { rel: WallRel; wall: FloorMapShape } | null {
  const rel = shape.wallRelative;
  const wall = rel ? shapes.find((s) => s.id === rel.wallId && s.type === 'wall') : undefined;
  return rel && wall ? { rel, wall } : null;
}

/** The object stands on the wall's + side (its back to the wall's left normal). */
const onPlusSide = (rel: WallRel) => rel.perpendicularOffset + rel.depth / 2 >= 0;

/** World direction of each side, for an object square to the plan; null when it is turned. */
function freeDirs(rotation: number): Record<GapSide, WorldDir> | null {
  const r = ((rotation % 360) + 360) % 360;
  if (Math.abs(r - Math.round(r / 90) * 90) > 0.5) return null;
  const rad = (r * Math.PI) / 180;
  const dir = (x: number, y: number): WorldDir => (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down');
  // Local −y is the back (the top of the plan symbol), local −x the left seen from the front.
  return {
    back: dir(Math.sin(rad), -Math.cos(rad)),
    left: dir(-Math.cos(rad), -Math.sin(rad)),
    right: dir(Math.cos(rad), Math.sin(rad)),
  };
}

const UNIT: Record<WorldDir, Point> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };

export function objectGaps(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null): ObjectGaps | null {
  const host = hostWall(shape, shapes);
  if (host) {
    const { rel, wall } = host;
    const span = wallGapAround(shape.id, rel, shapes);
    if (!span) return null;
    const half = wallHalfThicknessMM(wall);
    const plus = onPlusSide(rel);
    const toStart = rel.distanceFromWallStart - span.lo;
    const toEnd = span.hi - (rel.distanceFromWallStart + rel.width);
    return {
      back: plus ? rel.perpendicularOffset - half : -(rel.perpendicularOffset + rel.depth) - half,
      left: plus ? toStart : toEnd,
      right: plus ? toEnd : toStart,
    };
  }
  const dirs = freeDirs(objectPlacement(shape).rotation);
  const world = dirs ? freeGapsWorld(shape, shapes, planId) : null;
  if (!dirs || !world) return null;
  const ppm = worldPerMm();
  const mm = (side: GapSide) => {
    const w = world[dirs[side]];
    return w == null ? null : w / ppm;
  };
  return { back: mm('back'), left: mm('left'), right: mm('right') };
}

/**
 * What each gap is measured to. On a wall: left and right along it (the next unit, an opening or the corner), behind is
 * the wall. Free: whatever stands nearest straight out from that side, a wall (`corner`) or an object, so a turned board
 * says "bak 500 mm till väggen" and not a bare number that follows its own turn (3D-ronden 8 dec, b-37, b-38).
 */
export function objectGapTargets(
  shape: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null = null
): Partial<Record<GapSide, GapTarget>> | null {
  const host = hostWall(shape, shapes);
  if (host) {
    const ends = wallGapTargets(shape.id, host.rel, shapes);
    if (!ends) return null;
    return onPlusSide(host.rel) ? { left: ends.lo, right: ends.hi } : { left: ends.hi, right: ends.lo };
  }
  const dirs = freeDirs(objectPlacement(shape).rotation);
  const hits = dirs ? freeGapHitsWorld(shape, shapes, planId) : null;
  if (!dirs || !hits) return null;
  const out: Partial<Record<GapSide, GapTarget>> = {};
  for (const side of ['back', 'left', 'right'] as GapSide[]) {
    const h = hits[dirs[side]];
    if (!h) continue;
    const owner = h.ownerId ? shapes.find((x) => x.id === h.ownerId) : undefined;
    out[side] = owner ? { kind: 'object', shape: owner } : { kind: 'corner' };
  }
  return out;
}

/** Where the object goes for `side` to measure `mm`; null when that side has nothing to measure to. */
export function moveForGap(shape: FloorMapShape, side: GapSide, mm: number, shapes: FloorMapShape[], planId: string | null): GapMove | null {
  const host = hostWall(shape, shapes);
  if (host) {
    const { rel, wall } = host;
    const span = wallGapAround(shape.id, rel, shapes);
    if (!span) return null;
    const plus = onPlusSide(rel);
    const half = wallHalfThicknessMM(wall);
    const next: WallRel = { ...rel };
    if (side === 'back') next.perpendicularOffset = plus ? half + mm : -half - rel.depth - mm;
    else if ((side === 'left') === plus) next.distanceFromWallStart = span.lo + mm;
    else next.distanceFromWallStart = span.hi - mm - rel.width;
    // A gap larger than the room there stops at the next thing; never through it.
    next.distanceFromWallStart = Math.max(span.lo, Math.min(span.hi - rel.width, next.distanceFromWallStart));
    const placed = worldFromWallRelative(next, wall);
    return placed ? { center: placed.center, rotation: placed.rotation, wallRelative: next } : null;
  }
  const { center, rotation } = objectPlacement(shape);
  const dirs = freeDirs(rotation);
  const gaps = objectGaps(shape, shapes, planId);
  const current = gaps?.[side];
  if (!dirs || current == null) return null;
  const shift = (current - mm) * worldPerMm();
  const u = UNIT[dirs[side]];
  return { center: { x: center.x + u.x * shift, y: center.y + u.y * shift }, rotation, wallRelative: null };
}

/**
 * Over and under (Carl 1 dec: "Avstånd ... men inte vertikalt? ... aldrig mitten av ett hyllplan man kan förhålla sig
 * till, utan antingen dess underkant eller överkant"): always face to face, never from the middle. Under is from the
 * underside down to the top of what is under it, or the floor; over is from the top up to the underside of what is
 * over it (null when nothing is). Millimetres.
 */
export function verticalGaps(shape: FloorMapShape, shapes: FloorMapShape[]): { below: number; above: number | null } | null {
  const me = clearBoxOf(shape);
  if (!me || liesOnFloor(shape)) return null;
  const others = clearanceOthers(shape, shapes).filter((o) => overOnPlan(me, o));
  const floor = Math.max(0, ...others.filter((o) => o.top <= me.bottom + 1).map((o) => o.top));
  const over = others.filter((o) => o.bottom >= me.top - 1).map((o) => o.bottom);
  return { below: me.bottom - floor, above: over.length ? Math.min(...over) - me.top : null };
}

/** The underside (mm) that makes the gap on `side` measure `mm`, kept within what is over and under it. */
export function bottomForGap(shape: FloorMapShape, side: 'above' | 'below', mm: number, shapes: FloorMapShape[]): number | null {
  const me = clearBoxOf(shape);
  const gaps = verticalGaps(shape, shapes);
  if (!me || !gaps) return null;
  const height = me.top - me.bottom;
  const floor = me.bottom - gaps.below;
  const ceiling = gaps.above === null ? null : me.top + gaps.above;
  if (side === 'above' && ceiling === null) return null;
  const want = side === 'below' ? floor + mm : ceiling! - mm - height;
  return Math.round(Math.max(floor, ceiling === null ? want : Math.min(ceiling - height, want)));
}
