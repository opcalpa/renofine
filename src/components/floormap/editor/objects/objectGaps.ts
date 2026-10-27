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
import { objectPlacement, wallHalfThicknessMM, worldFromWallRelative, type Point } from './objectModel';
import { freeGapsWorld, wallGapAround, wallGapTargets, type GapTarget, type WorldDir } from './objectSnap';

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

/** What the left and right gaps of an object on a wall are measured to; null for a free object. */
export function objectGapTargets(shape: FloorMapShape, shapes: FloorMapShape[]): Record<'left' | 'right', GapTarget> | null {
  const host = hostWall(shape, shapes);
  if (!host) return null;
  const ends = wallGapTargets(shape.id, host.rel, shapes);
  if (!ends) return null;
  return onPlusSide(host.rel) ? { left: ends.lo, right: ends.hi } : { left: ends.hi, right: ends.lo };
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
