/**
 * The floor in an opening (Carl 16 dec: a blue "tröskel" in the opening between kitchen and living room was the sky seen
 * through the floor). A room's floor ends at its walls' faces, so where one walks from room to room each room's floor
 * goes on to the middle of the wall, or all the way through when the other side has none. Scene mm.
 */
import type { FloorMapShape } from '../../types';
import { roomAt } from '../../utils/floorZones';
import type { ResolvedOpening } from './sceneModel';

type Point = { x: number; y: number };

const WALKED: ReadonlySet<ResolvedOpening['kind']> = new Set(['passage', 'door', 'sliding']);
/** How far off the wall's face the room on that side is looked for, mm. */
const PAST_FACE = 30;

export interface OpeningFloor {
  key: string;
  /** The real room, for a click on its floor. */
  roomId: string;
  /** The room with the strip as its outline: drawn as that room's floor. */
  room: FloorMapShape;
}

export function openingFloors(openings: ResolvedOpening[], rooms: FloorMapShape[]): OpeningFloor[] {
  return openings.flatMap((o) => {
    if (!WALKED.has(o.kind) || o.bottom > 0) return [];
    const length = Math.hypot(o.end.x - o.start.x, o.end.y - o.start.y);
    if (length <= 0) return [];
    const n = { x: -(o.end.y - o.start.y) / length, y: (o.end.x - o.start.x) / length };
    const half = o.thickness / 2;
    const off = (p: Point, d: number): Point => ({ x: p.x + n.x * d, y: p.y + n.y * d });
    const mid = { x: (o.start.x + o.end.x) / 2, y: (o.start.y + o.end.y) / 2 };
    const sides = ([1, -1] as const).map((side) => ({ side, room: roomAt(rooms, null, off(mid, side * (half + PAST_FACE))) }));
    return sides.flatMap(({ side, room }, i) => {
      if (!room) return [];
      const inner = sides[1 - i].room ? 0 : -side * half;
      const points = [off(o.start, side * half), off(o.end, side * half), off(o.end, inner), off(o.start, inner)];
      return [{ key: `${o.id}:${side}`, roomId: room.id, room: { ...room, coordinates: { points } } as FloorMapShape }];
    });
  });
}
