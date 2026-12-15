/**
 * A sink or a hob set out over a base unit goes in the middle of it, as it is built: let go a little beside, it used
 * to land 100 mm off and cut into the unit next to it (review 16 dec). The oven's rule (housing.ts) seen from above.
 */
import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { worldPerMm } from '../core/units';
import { getObjectDef, isUnifiedObjectShape, objectPlacement, worldFromWallRelative } from './objectModel';
import { objectSize } from './objectSize';

/** Taller than this and it is a tall unit, with no worktop over it. */
const BASE_UNIT_MAX_MM = 1000;

export function placeInWorktopAt(
  definitionId: string,
  world: { x: number; y: number },
  shapes: FloorMapShape[],
  planId: string | null,
): { center: { x: number; y: number }; rotation: number; wallRelative: NonNullable<FloorMapShape['wallRelative']> | null } | null {
  const def = getUnifiedObjectById(definitionId);
  if (def?.grammar?.kind !== 'sink' && def?.grammar?.kind !== 'hob') return null;
  const { width, height, depth } = def.dimensions;
  const ppm = worldPerMm();
  for (const unit of shapes) {
    const on = unit.wallRelative;
    if (!isUnifiedObjectShape(unit) || (planId && unit.planId && unit.planId !== planId)) continue;
    if (getObjectDef(unit)?.grammar?.kind !== 'cabinet') continue;
    const size = objectSize(unit);
    if (!size?.depth || !size.height || size.bottom > 1 || size.height > BASE_UNIT_MAX_MM || size.width < width - 1 || size.depth < depth) continue;
    const { center, rotation } = objectPlacement(unit);
    const rad = (rotation * Math.PI) / 180;
    const dx = (world.x - center.x) / ppm;
    const dy = (world.y - center.y) / ppm;
    if (Math.abs(dx * Math.cos(rad) + dy * Math.sin(rad)) > size.width / 2) continue;
    if (Math.abs(-dx * Math.sin(rad) + dy * Math.cos(rad)) > size.depth / 2) continue;
    // An island has no wall: the middle of the unit, turned as it is.
    if (!on) return { center, rotation, wallRelative: null };
    const wall = shapes.find((s) => s.id === on.wallId);
    if (!wall) continue;
    const wallRelative = {
      wallId: on.wallId,
      distanceFromWallStart: on.distanceFromWallStart + (size.width - width) / 2,
      perpendicularOffset: (on.perpendicularOffset ?? 0) + (size.depth - depth) / 2,
      elevationBottom: def.wallBehavior.defaultElevationMM,
      width,
      height,
      depth,
    };
    const at = worldFromWallRelative(wallRelative, wall);
    if (at) return { center: at.center, rotation: at.rotation, wallRelative };
  }
  return null;
}
