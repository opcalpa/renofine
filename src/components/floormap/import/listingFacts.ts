/**
 * Ur annonsen (beslut 11 dec § 2, steg a, canvas "Ur annonsen"): what the listing's text says that the drawing
 * cannot, set beside what the import found. The text says what, never where: nothing here is set before the
 * owner says Ta med, and the room count is a check from a second source, never a change.
 *
 * Pure: the panel reads this and runs `wall.setHeight` and `shapes.update` with the answer.
 */
import type { FloorMapShape } from '../types';
import { planAreas } from '../utils/planAreas';
import { roomTypeOf, type RoomType } from '../utils/roomType';
import { roomRules } from '../utils/roomRules';
import { wallsAroundRoom } from '../editor/sync/roomDrawnMetrics';

/** What read-listing gave and the panel needs. */
export interface ListingFacts {
  areaM2: number | null;
  rooms: number | null;
  ceilingMm: number | null;
}

/** A Swedish listing's "2 rok" counts the rooms one lives and sleeps in: kitchen, hall and bathroom are named apart. */
const COUNTED: readonly RoomType[] = ['bedroom', 'living'];
/** A room the listing may count that the import named otherwise: not the kitchen, a wet room, a hall or outdoors. */
const MAYBE: readonly RoomType[] = ['other', 'storage'];

export interface ListingCheck {
  ceiling: { mm: number; wallIds: string[]; rooms: number } | null;
  area: { statedM2: number; floorM2: number } | null;
  rooms: {
    stated: number;
    found: string[];
    /** The rooms that could be the missing one, largest first: only asked about when the count is short. */
    candidates: { id: string; name: string; areaM2: number }[];
  } | null;
}

const nameOf = (r: FloorMapShape) => r.name?.trim() || '';

export function listingCheck(shapes: FloorMapShape[], facts: ListingFacts, planId: string | null): ListingCheck {
  const rooms = shapes.filter((s) => s.type === 'room' && (planId === null || s.planId === planId || !s.planId));
  const indoor = rooms.filter((r) => roomRules(roomTypeOf(r, shapes).type).area !== 'outdoor');

  let ceiling: ListingCheck['ceiling'] = null;
  if (facts.ceilingMm && facts.ceilingMm >= 1800 && facts.ceilingMm <= 6000 && indoor.length) {
    const ids = new Set<string>();
    for (const r of indoor) for (const w of wallsAroundRoom(r, shapes)) ids.add(w.id);
    if (ids.size) ceiling = { mm: Math.round(facts.ceilingMm), wallIds: [...ids], rooms: indoor.length };
  }

  const area = facts.areaM2 && rooms.length ? { statedM2: facts.areaM2, floorM2: planAreas(shapes, planId).floorM2 } : null;

  let count: ListingCheck['rooms'] = null;
  if (facts.rooms && rooms.length) {
    const typed = indoor.map((r) => ({ r, type: roomTypeOf(r, shapes).type }));
    const found = typed.filter((x) => COUNTED.includes(x.type)).map((x) => nameOf(x.r));
    const candidates = typed
      .filter((x) => MAYBE.includes(x.type) && nameOf(x.r))
      .map((x) => ({ id: x.r.id, name: nameOf(x.r), areaM2: x.r.area ?? 0 }))
      .sort((a, b) => b.areaM2 - a.areaM2);
    count = { stated: facts.rooms, found, candidates };
  }

  return { ceiling, area, rooms: count };
}

/** The count is short: one question, the rooms that could be the missing one as answers. */
export const roomsShort = (c: ListingCheck['rooms']): boolean => !!c && c.found.length < c.stated;
