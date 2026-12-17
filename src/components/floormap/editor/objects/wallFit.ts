/**
 * A thing that fills its wall (Platsbyggd bokhylla, Carl 17 dec: "justera sig i storlek efter den vägg man placerar den
 * mot? bättre lite för liten så får man dra ut den än tvärt om"): set on a wall, it takes the free stretch there, from
 * corner, door, window or unit to the next, and the wall's height, a little short of both so it never goes into them.
 * What it opens round (a desk, a TV: builtinAround.ts) does not stop it; a door does unless it goes over the doors.
 */
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { useFloorMapStore } from '../../store';
import { objectGrammarContext, worldFromWallRelative } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';
import { freeWallSpan } from './fillToWall';

/** Left free, mm: split between the two ends, and under the ceiling. */
export const FIT_SLACK_MM = 20;
const down10 = (mm: number) => Math.floor(mm / 10) * 10;

/** Where on its wall and how big the thing fills it; null when it is not on a wall or nothing fits. */
export function wallFit(shape: FloorMapShape, shapes: FloorMapShape[], overDoors = false): { start: number; width: number; height?: number } | null {
  const rel = shape.wallRelative;
  const size = objectSize(shape);
  if (!rel?.wallId || !size) return null;
  // Its middle first; standing in a door, the wider free stretch at either of its ends.
  const from = rel.distanceFromWallStart;
  const spans = [from + size.width / 2, from + 50, from + size.width - 50]
    .map((at) => freeWallSpan(shape, shapes, at, overDoors))
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const span = spans.length ? spans.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)) : null;
  if (!span) return null;
  const width = down10(span.to - span.from - FIT_SLACK_MM);
  if (width < 300) return null;
  const wall = shapes.find((s) => s.id === rel.wallId);
  const room = wall?.heightMM ? down10(wall.heightMM - (size.bottom ?? 0) - FIT_SLACK_MM) : undefined;
  return { start: span.from + (span.to - span.from - width) / 2, width, ...(room && room > 300 ? { height: room } : {}) };
}

/** Whether a built-in bookcase goes over a door: it opens for one. */
export const overDoors = (shape: FloorMapShape) => (objectGrammarContext(shape).builtin?.holes ?? []).some((n) => n.kind === 'pass');

/** Fits the thing to its wall (inside the caller's gesture), `over` the doors or up to them; false when nothing fits. */
export function fitToWall(id: string, over = false): boolean {
  const shapes = useFloorMapStore.getState().shapes;
  const shape = shapes.find((s) => s.id === id);
  const fit = shape ? wallFit(shape, shapes, over) : null;
  const wall = shape?.wallRelative ? shapes.find((s) => s.id === shape.wallRelative!.wallId) : undefined;
  if (!shape?.wallRelative || !fit || !wall) return false;
  const rel = { ...shape.wallRelative, distanceFromWallStart: fit.start };
  const placed = worldFromWallRelative(rel, wall);
  if (placed) execute('object.moveTo', { id, center: placed.center, rotation: placed.rotation, wallRelative: rel });
  const now = useFloorMapStore.getState().shapes;
  const moved = now.find((s) => s.id === id);
  const updates = moved ? objectSizeUpdates(moved, { width: fit.width, ...(fit.height ? { height: fit.height } : {}) }, now, { along: 'start' }) : null;
  if (updates) execute('shape.update', { id, updates });
  return true;
}
