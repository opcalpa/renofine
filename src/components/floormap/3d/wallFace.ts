/** Where on a wall a click in 3D landed, read the way the plan reads it (the wall's menu and its double-click). */
import type { FloorMapShape } from '../types';
import { mmToWorld } from '../editor/core/units';
import { faceRooms, partRoomId, roomsBesideWall, type WallSideKey } from '../editor/geometry/wallSides';

/** The point on the plan just off the clicked face, where along the wall the click was (the plan's menu reads this). */
export function planPointAt(wall: FloorMapShape, side: WallSideKey, t: number): { x: number; y: number } | null {
  const c = wall.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
  if (typeof c?.x1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y1 !== 'number' || typeof c.y2 !== 'number') return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!L) return null;
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const off = mmToWorld((wall.thicknessMM ?? 100) / 2 + 50) * (side === 'front' ? 1 : -1);
  return { x: c.x1 + ux * L * t - uy * off, y: c.y1 + uy * L * t + ux * off };
}

/** The room the clicked part of a face looks into, and the room to write a finish for (a shared face's part, else none). */
export function faceRoomAt(wall: FloorMapShape, side: WallSideKey, t: number, shapes: FloorMapShape[], planId: string | null) {
  const parts = faceRooms(wall, side, shapes, planId);
  const room = parts.find((p) => t >= p.from && t <= p.to)?.room ?? roomsBesideWall(wall, shapes, planId)[side] ?? null;
  return { room, roomId: partRoomId(wall, side, room?.id, shapes, planId) };
}


/**
 * The part of a face a click landed on (dom 9 dec D2): the room's stretch of the face, 0–1 along the wall, and its
 * length in mm. A face with one room, or none, is the whole face.
 */
export function faceSpanAt(wall: FloorMapShape, side: WallSideKey, t: number, shapes: FloorMapShape[], planId: string | null) {
  const parts = faceRooms(wall, side, shapes, planId);
  const part = parts.length > 1 ? parts.find((p) => t >= p.from && t <= p.to) ?? null : null;
  const { room, roomId } = faceRoomAt(wall, side, t, shapes, planId);
  return { room, roomId, from: part?.from ?? 0, to: part?.to ?? 1 };
}
