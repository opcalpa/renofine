/**
 * Which walls make a room: the walls lying against its outline. A room is
 * deleted with the walls that are only its own (CW-F12) and copied with all
 * of them (C-F33), so it never ends up as a floor without walls or the reverse.
 */

import { FloorMapShape } from '../../types';
import { mmToWorld } from '../core/units';

/** How far beyond its face a room's edge may lie and still be against the wall. */
const ROOM_WALL_TOUCH_MM = 40;

export function wallTouchesRoom(wall: FloorMapShape, room: FloorMapShape): boolean {
  const c = wall.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
  const pts = (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
  if (typeof c.x1 !== 'number' || pts.length < 3) return false;
  const mid = { x: (c.x1 + c.x2!) / 2, y: (c.y1 + c.y2!) / 2 };
  const reach = mmToWorld((wall.thicknessMM ?? 0) / 2 + ROOM_WALL_TOUCH_MM);
  return pts.some((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (!L2) return false;
    const t = Math.max(0, Math.min(1, ((mid.x - a.x) * (b.x - a.x) + (mid.y - a.y) * (b.y - a.y)) / L2));
    return Math.hypot(mid.x - (a.x + t * (b.x - a.x)), mid.y - (a.y + t * (b.y - a.y))) <= reach;
  });
}

/** The walls that lie against the rooms being deleted and against no room that stays. */
export function wallsOnlyBounding(rooms: FloorMapShape[], shapes: FloorMapShape[], deleting: Set<string>): FloorMapShape[] {
  if (rooms.length === 0) return [];
  const staying = shapes.filter((s) => s.type === 'room' && !deleting.has(s.id));
  return shapes.filter(
    (w) =>
      w.type === 'wall' &&
      rooms.some((r) => (w.planId ?? r.planId) === r.planId && wallTouchesRoom(w, r)) &&
      !staying.some((r) => (w.planId ?? r.planId) === r.planId && wallTouchesRoom(w, r))
  );
}

/** Every wall a room lies against, shared or not: what a copy of the room needs. */
export function wallsOfRooms(rooms: FloorMapShape[], shapes: FloorMapShape[]): FloorMapShape[] {
  if (rooms.length === 0) return [];
  return shapes.filter((w) => w.type === 'wall' && rooms.some((r) => (w.planId ?? r.planId) === r.planId && wallTouchesRoom(w, r)));
}

/** The ids, plus the walls of any selected room and the openings in those walls. */
export function withRoomWalls(ids: string[], shapes: FloorMapShape[]): string[] {
  const rooms = shapes.filter((s) => s.type === 'room' && ids.includes(s.id));
  if (rooms.length === 0) return ids;
  const walls = wallsOfRooms(rooms, shapes).map((w) => w.id);
  const openings = shapes
    .filter((s) => s.type === 'opening' && !!s.parentWallId && walls.includes(s.parentWallId))
    .map((s) => s.id);
  return [...new Set([...ids, ...walls, ...openings])];
}
