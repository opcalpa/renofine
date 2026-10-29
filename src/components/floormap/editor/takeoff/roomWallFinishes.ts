/**
 * A drawn room's wall finishes as the worker's instructions word them (F702): one entry per face
 * with a band or a paint, "Vägg mot Kök: kakel till 2 050 mm, ovanför målat NCS S 0502-Y".
 * Written to the rooms row with the takeoff, so the room card and the work read the drawing's
 * finishes without opening the planner. Same shape as get-worker-data's `wallFinishes`.
 *
 * Without the row's id (the row is written before it has one); a reader adds it (`drawnWallFinishes`).
 *
 * Pure: the room's takeoff and the shapes in, entries out.
 */
import type { FloorMapShape } from '../../types';
import type { WallFinish } from '@/components/worker/roomObjectShared';
import type { RoomTakeoff } from './roomTakeoff';
import { roomsBesideWall, sideFinish, WALL_BAND_MATERIALS } from '../geometry/wallSides';
import { paintLabel } from '@/lib/paintColour';

const BAND_MATERIALS = new Set<string>(WALL_BAND_MATERIALS.map((m) => m.value));

export type DrawnWallFinish = Omit<WallFinish, 'roomId'>;

export function roomWallFinishes(takeoff: RoomTakeoff, shapes: FloorMapShape[], planId: string | null): DrawnWallFinish[] {
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  const out: DrawnWallFinish[] = [];
  for (const face of takeoff.faces) {
    const wall = walls.get(face.wallId);
    if (!wall) continue;
    const finish = sideFinish(wall, face.side, takeoff.roomId);
    const lower = finish?.lower;
    const band = lower && BAND_MATERIALS.has(lower.material) && lower.heightMM > 0
      ? { material: lower.material, heightMM: Math.round(lower.heightMM) }
      : null;
    const paint = paintLabel(finish?.paint);
    if (!band && !paint) continue;
    const other = roomsBesideWall(wall, shapes, planId)[face.side === 'front' ? 'back' : 'front'];
    out.push({
      wallId: wall.id,
      otherRoomName: other && other.id !== takeoff.roomId && other.name ? other.name : null,
      lengthMM: Math.round(face.lengthMm),
      band,
      paint,
    });
  }
  return out;
}
