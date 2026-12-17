/**
 * A grip never takes a side into a wall (Carl 17 dec: "den går bara rakt igenom väggen"), for every sort: the walls are
 * stops for a free thing's side grip as the neighbours are. And a thing standing with its back flat against a wall is on
 * that wall when its grip is taken, so the corner rule (builtinCorner.ts) and the wall's own stops apply to it.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { execute } from '../core/commands';
import { wallClearBoxes } from './objectClearance';
import { getObjectDef, objectPlacement, trySnapObjectToWall } from './objectModel';
import { objectSize } from './objectSize';

/** How near its back must be to the wall face to stand against it, mm. */
const FLUSH_MM = 30;

/** The walls as boxes in scene mm (x, y in mm; plan rotation 0), for the 3D grips' stop at a neighbour. */
export function wallGripBoxes(shapes: FloorMapShape[], planId: string | null) {
  const ppm = worldPerMm();
  return wallClearBoxes(shapes, planId).map((b) => ({
    centerX: (b.minX + b.maxX) / 2 / ppm,
    centerY: (b.minY + b.maxY) / 2 / ppm,
    width: (b.maxX - b.minX) / ppm,
    depth: (b.maxY - b.minY) / ppm,
    height: Math.min(b.top, 100_000) - b.bottom,
    bottom: b.bottom,
    rotationDeg: 0,
  }));
}

/**
 * The room (mm) a free, axis-aligned side has before it meets a wall: `fixed` the edge that stays (world), `sign` the way
 * the side goes along `axis`, `across` the side's span on the other axis (world), `bottom`/`top` its heights (mm).
 */
export function wallRoomAlong(axis: 'x' | 'y', fixed: number, sign: number, across: [number, number], bottom: number, top: number, shapes: FloorMapShape[], planId: string | null): number {
  const ppm = worldPerMm();
  const tol = 1;
  let room = Infinity;
  for (const b of wallClearBoxes(shapes, planId)) {
    if (b.bottom >= top || b.top <= bottom) continue;
    const [lo, hi] = axis === 'x' ? [b.minY, b.maxY] : [b.minX, b.maxX];
    if (hi <= across[0] + tol || lo >= across[1] - tol) continue;
    const [near, far] = axis === 'x' ? [b.minX, b.maxX] : [b.minY, b.maxY];
    if (sign > 0 && near >= fixed - tol) room = Math.min(room, (near - fixed) / ppm);
    if (sign < 0 && far <= fixed + tol) room = Math.min(room, (fixed - far) / ppm);
  }
  return room;
}

/**
 * A wall-standing sort that stands free with its back flat against a wall: put on that wall where it stands, without
 * moving or turning it. Returns the thing as it is now (on the wall or as it was).
 */
export function onWallWhereItStands(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null): FloorMapShape {
  if (shape.wallRelative?.wallId) return shape;
  const def = getObjectDef(shape);
  const size = objectSize(shape);
  if (!def?.wallBehavior.attachesToWall || !size) return shape;
  const { center, rotation } = objectPlacement(shape);
  const snap = trySnapObjectToWall(def, center, shapes, planId, FLUSH_MM * worldPerMm(), undefined, { width: size.width, depth: size.depth ?? def.dimensions.depth, height: size.height, bottom: size.bottom }, center);
  if (!snap) return shape;
  const turn = (((snap.rotation - rotation) % 360) + 360) % 360;
  const moved = Math.hypot(snap.center.x - center.x, snap.center.y - center.y) / worldPerMm();
  if (Math.min(turn, 360 - turn) > 1 || moved > FLUSH_MM) return shape;
  execute('object.moveTo', { id: shape.id, center: snap.center, rotation: snap.rotation, wallRelative: snap.wallRelative });
  return { ...shape, wallRelative: snap.wallRelative };
}
