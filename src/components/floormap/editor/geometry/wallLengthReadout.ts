/**
 * What a wall's length reads as in its panel (F406, beslut 27 okt): the inside on the side you see
 * it from, what a tape measure gives along the wall. The centre line only when the plan is set to
 * "Mittlinjen", or when no room tells which side is inside, and then it says so. One wall read as
 * 2 200, 2 350 and 2 500 in three places with no word said which (Cowork varv 4).
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { worldToMm } from '../core/units';
import { wallFaceLengthMm, type DimensionReference } from './faceLength';
import { faceLengthInRoomMm, roomAlongFace, type WallSideKey } from './wallSides';

export type WallLengthReadout =
  | { kind: 'centre'; mm: number }
  | { kind: 'inside'; mm: number; room: string | null }
  | { kind: 'twoRooms'; sides: Array<{ room: string | null; several: boolean; mm: number }> }
  /** Read from one of several rooms along a face (beslut 4 nov § 3): that room's part, and the whole face. */
  | { kind: 'part'; mm: number; room: string | null; whole: number };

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
  const planId = wall.planId ?? null;
  const name = (r: FloorMapShape) => r.name?.trim() || null;
  const sides = (['front', 'back'] as WallSideKey[])
    .map((side) => ({ side, along: roomAlongFace(wall, side, shapes, planId) }))
    .filter((s): s is { side: WallSideKey; along: NonNullable<typeof s.along> } => !!s.along)
    .map((s) => ({ side: s.side, room: s.along.room, several: s.along.several, mm: wallFaceLengthMm(shapes, wall.id, s.side) ?? centre }));
  if (!sides.length) return { kind: 'centre', mm: centre };

  // Standing in one of several rooms along a face, the tape gives that room's part.
  if (fromRoomId) {
    const fromRoom = shapes.find((s) => s.id === fromRoomId && s.type === 'room');
    const facing = fromRoom ? sides.find((s) => s.several && faceLengthInRoomMm(wall, s.side, fromRoom) !== null) : undefined;
    if (fromRoom && facing) {
      return { kind: 'part', mm: faceLengthInRoomMm(wall, facing.side, fromRoom)!, room: name(fromRoom), whole: facing.mm };
    }
    sides.sort((a, b) => Number(b.room.id === fromRoomId) - Number(a.room.id === fromRoomId));
  }
  if (sides.length === 2 && sides[0].mm !== sides[1].mm) {
    return { kind: 'twoRooms', sides: sides.map((s) => ({ room: s.several ? null : name(s.room), several: s.several, mm: s.mm })) };
  }
  // A face along several rooms names none of them: the rooms stand in the panel's subtitle.
  const one = sides.length === 1 && !sides[0].several;
  return { kind: 'inside', mm: sides[0].mm, room: one ? name(sides[0].room) : null };
}

type Translate = (key: string, fallback: string, vars?: Record<string, unknown>) => string;

/** The readout as words, the same in Väggdetaljer and the wall's bar: never a bare figure (Cowork F807). */
export function wallLengthText(readout: WallLengthReadout, t: Translate): string {
  const fmt = (mm: number) => mm.toLocaleString('sv-SE');
  const roomLabel = (room: string | null) => room ?? t('floormap.wallLength.unnamedRoom', 'rum utan namn');
  if (readout.kind === 'centre') return t('floormap.wallLength.readCentre', '{{mm}} mm väggmitt', { mm: fmt(readout.mm) });
  if (readout.kind === 'inside') {
    return readout.room
      ? t('floormap.wallLength.readInsideToward', '{{mm}} mm invändigt mot {{room}}', { mm: fmt(readout.mm), room: readout.room })
      : t('floormap.wallLength.readInside', '{{mm}} mm invändigt', { mm: fmt(readout.mm) });
  }
  if (readout.kind === 'part') {
    return t('floormap.wallLength.readPart', '{{mm}} mm i {{room}} · hela väggen {{whole}} mm', {
      mm: fmt(readout.mm),
      room: roomLabel(readout.room),
      whole: fmt(readout.whole),
    });
  }
  return readout.sides
    .map((s) =>
      t('floormap.wallLength.readRoom', '{{room}} {{mm}}', {
        room: s.several ? t('floormap.wallLength.severalRooms', 'flera rum') : roomLabel(s.room),
        mm: fmt(s.mm),
      })
    )
    .join(' · ');
}
