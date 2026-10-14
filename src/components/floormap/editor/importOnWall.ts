import type { FloorMapShape } from '../types';
import { worldFromWallRelative } from './objects/objectModel';
import type { hostWall } from '@/lib/vectorPlan/fixtureWall';

/**
 * A fixture with its back to a wall is hosted by that wall, as if dropped there
 * by hand: it then shows in the wall view and follows the wall when it moves.
 * Position and rotation are derived the way the executor re-derives them, so
 * the first wall edit does not make it jump.
 */
export function onWall(shape: FloorMapShape, host: ReturnType<typeof hostWall>, walls: FloorMapShape[]): FloorMapShape {
  const wall = host ? walls[host.wallIndex] : undefined;
  if (!host || !wall) return shape;
  const wallRelative = {
    wallId: wall.id,
    distanceFromWallStart: host.distanceFromWallStart,
    perpendicularOffset: host.perpendicularOffset,
    width: host.width,
    depth: host.depth,
    height: Number(shape.metadata?.elevationHeight) || 0,
    elevationBottom: Number(shape.metadata?.elevationBottom) || 0,
  };
  const at = worldFromWallRelative(wallRelative, wall);
  if (!at) return shape;
  return {
    ...shape,
    wallRelative,
    rotation: at.rotation,
    coordinates: { points: [at.center, { x: at.center.x + 1, y: at.center.y + 1 }] },
    metadata: { ...shape.metadata, placementX: at.center.x, placementY: at.center.y, rotation: at.rotation },
  };
}

