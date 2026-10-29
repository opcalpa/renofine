import type { WallFinish } from './roomObjectShared';

/**
 * The wall finishes the planner wrote to a rooms row (`dimensions.takeoff.wall_finishes`, F702),
 * as WallFinish entries for that room, so the room card and the work list them like the worker sees them.
 */
export function drawnWallFinishes(dimensions: unknown, roomId: string): WallFinish[] {
  const takeoff = dimensions && typeof dimensions === 'object' ? (dimensions as { takeoff?: { wall_finishes?: unknown } }).takeoff : undefined;
  const list = takeoff?.wall_finishes;
  if (!Array.isArray(list)) return [];
  return list
    .filter((f): f is Omit<WallFinish, 'roomId'> => !!f && typeof f === 'object' && typeof (f as WallFinish).wallId === 'string')
    .map((f) => ({ ...f, roomId }));
}
