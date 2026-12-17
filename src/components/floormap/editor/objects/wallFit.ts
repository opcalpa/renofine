/**
 * A thing that fills its wall (Platsbyggd bokhylla, Carl 17 dec: "justera sig i storlek efter den vägg man placerar den
 * mot? bättre lite för liten så får man dra ut den än tvärt om"): set on a wall, it takes the free stretch there, from
 * corner, door, window or unit to the next, and the wall's height, a little short of both so it never goes into them.
 */
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';
import { worldFromWallRelative } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';
import { freeWallSpan } from './fillToWall';

/** Left free, mm: split between the two ends, and under the ceiling. */
export const FIT_SLACK_MM = 20;
const down10 = (mm: number) => Math.floor(mm / 10) * 10;

/** Where on its wall and how big the thing fills it; null when it is not on a wall or nothing changes. */
export function wallFit(shape: FloorMapShape, shapes: FloorMapShape[]): { start: number; width: number; height?: number } | null {
  const rel = shape.wallRelative;
  const size = objectSize(shape);
  if (!rel?.wallId || !size) return null;
  const span = freeWallSpan(shape, shapes, rel.distanceFromWallStart + size.width / 2);
  if (!span) return null;
  const width = down10(span.to - span.from - FIT_SLACK_MM);
  if (width < 300) return null;
  const wall = shapes.find((s) => s.id === rel.wallId);
  const room = wall?.heightMM ? down10(wall.heightMM - (size.bottom ?? 0) - FIT_SLACK_MM) : undefined;
  return { start: span.from + (span.to - span.from - width) / 2, width, ...(room && room > 300 ? { height: room } : {}) };
}

/** Fits the thing to its wall (inside the caller's gesture). */
export function fitToWall(id: string): void {
  const shapes = useFloorMapStore.getState().shapes;
  const shape = shapes.find((s) => s.id === id);
  const fit = shape ? wallFit(shape, shapes) : null;
  const wall = shape?.wallRelative ? shapes.find((s) => s.id === shape.wallRelative!.wallId) : undefined;
  if (!shape?.wallRelative || !fit || !wall) return;
  const rel = { ...shape.wallRelative, distanceFromWallStart: fit.start };
  const placed = worldFromWallRelative(rel, wall);
  if (placed) execute('object.moveTo', { id, center: placed.center, rotation: placed.rotation, wallRelative: rel });
  const now = useFloorMapStore.getState().shapes;
  const moved = now.find((s) => s.id === id);
  const updates = moved ? objectSizeUpdates(moved, { width: fit.width, ...(fit.height ? { height: fit.height } : {}) }, now, { along: 'start' }) : null;
  if (updates) execute('shape.update', { id, updates });
}
