/**
 * What a wall's length reads as in its panel (F406, beslut 27 okt): the inside on the side you see
 * it from, what a tape measure gives along the wall. The centre line only when the plan is set to
 * "Mittlinjen", or when no room tells which side is inside, and then it says so. One wall read as
 * 2 200, 2 350 and 2 500 in three places with no word said which (Cowork varv 4).
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { worldToMm } from '../core/units';
import { wallFaceLengthMm, type DimensionReference } from './faceLength';
import { roomsBesideWall, type WallSideKey } from './wallSides';

export type WallLengthReadout =
  | { kind: 'centre'; mm: number }
  | { kind: 'inside'; mm: number; room: string | null }
  | { kind: 'twoRooms'; sides: Array<{ room: string | null; mm: number }> };

export function wallLengthReadout(
  shapes: FloorMapShape[],
  wall: FloorMapShape,
  reference: DimensionReference | undefined,
  /** The room the reader stands in (the wall view's room): its side first. */
  fromRoomId?: string | null
): WallLengthReadout | null {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return null;
  const centre = Math.round(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
  if (reference === 'centre') return { kind: 'centre', mm: centre };
  const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
  const sides = (['front', 'back'] as WallSideKey[])
    .filter((side) => beside[side])
    .map((side) => ({ side, room: beside[side]!, mm: wallFaceLengthMm(shapes, wall.id, side) ?? centre }));
  if (!sides.length) return { kind: 'centre', mm: centre };
  if (fromRoomId) sides.sort((a, b) => Number(b.room.id === fromRoomId) - Number(a.room.id === fromRoomId));
  const name = (r: FloorMapShape) => r.name?.trim() || null;
  if (sides.length === 2 && sides[0].mm !== sides[1].mm) {
    return { kind: 'twoRooms', sides: sides.map((s) => ({ room: name(s.room), mm: s.mm })) };
  }
  return { kind: 'inside', mm: sides[0].mm, room: sides.length === 1 ? name(sides[0].room) : null };
}
