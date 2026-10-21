/**
 * Several objects selected, one of them dragged in 3D: the others follow by
 * the same distance. An object on a wall slides along ITS wall by as much of
 * that distance as runs along it (a row of wall cabinets moves as a row and
 * stays hung), stopping at the corner faces; a free object moves the whole
 * distance. Plan world units in and out, so `object.moveTo` takes it as is.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { wallEndInsetsMM, worldFromWallRelative } from '../../editor/objects/objectModel';
import { worldPerMm } from '../../editor/core/units';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

export interface MoveStart {
  id: string;
  center: { x: number; y: number };
  rotation: number;
  wallRelative: WallRel | null;
}

export interface MoveTarget {
  id: string;
  center: { x: number; y: number };
  rotation: number;
  wallRelative: WallRel | null;
}

export function groupMoveTargets(starts: MoveStart[], delta: { x: number; y: number }, shapes: FloorMapShape[]): MoveTarget[] {
  const walls = shapes.filter((s) => s.type === 'wall');
  const ppm = worldPerMm();
  return starts.map((s) => {
    const wall = s.wallRelative ? walls.find((w) => w.id === s.wallRelative!.wallId) : undefined;
    const c = wall?.coordinates as LineCoordinates | undefined;
    const length = c && typeof c.x1 === 'number' ? Math.hypot(c.x2 - c.x1, c.y2 - c.y1) : 0;
    if (!s.wallRelative || !wall || !c || length === 0) {
      return { id: s.id, center: { x: s.center.x + delta.x, y: s.center.y + delta.y }, rotation: s.rotation, wallRelative: null };
    }
    const ux = (c.x2 - c.x1) / length, uy = (c.y2 - c.y1) / length;
    const alongMm = (delta.x * ux + delta.y * uy) / ppm;
    const insets = wallEndInsetsMM(wall, walls);
    const hi = Math.max(insets.start, length / ppm - insets.end - s.wallRelative.width);
    const start = Math.max(insets.start, Math.min(hi, s.wallRelative.distanceFromWallStart + alongMm));
    const rel = { ...s.wallRelative, distanceFromWallStart: start };
    const placed = worldFromWallRelative(rel, wall);
    return placed
      ? { id: s.id, center: placed.center, rotation: placed.rotation, wallRelative: rel }
      : { id: s.id, center: s.center, rotation: s.rotation, wallRelative: s.wallRelative };
  });
}
