/**
 * Golvlisten i hela bostaden (domen 8 dec § 1–2): the home has no settings of its own. What holds for the whole home is
 * what the rooms share, so a choice in one room is followed by "Samma golvlist i 5 andra rum? Ja · Välj…", which writes
 * the rooms' own values in one step. A room without a choice gets the home's most common skirting as a suggestion,
 * never by itself.
 *
 * Which rooms stand outside the question (§ 2): bathroom and balcony. No trade rule says a wooden skirting does not
 * belong there (GVK Säkra Våtrum 2026 rules the membrane, not the board), so the source is Carl's word 8 dec; WC and
 * laundry follow the home. A pre-choice, never a lock: Välj… shows them unticked.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { chosenSkirting, sameSkirting, type RoomSkirting } from '../editor/geometry/roomSurfaces';
import { skirtingSpecFields } from '../editor/sync/roomSurfaceMirror';
import { useFloorMapStore } from '../store';

export { chosenSkirting, sameSkirting };
import { saveRoomFinishToDb } from './roomFinish';
import { roomTypeOf, type RoomType } from './roomType';
import type { SiblingOffer } from './siblings';

/** Room types the question leaves out (Carl 8 dec; no trade source found). */
const OUTSIDE: readonly RoomType[] = ['bathroom', 'balcony'];

/** Write a room's skirting on the plan and, for a room linked to a rooms row, into its details. */
export function writeSkirting(room: FloorMapShape, next: RoomSkirting, onDbError?: () => void): void {
  execute('shape.update', { id: room.id, updates: { metadata: { ...room.metadata, skirting: next } } });
  if (!room.roomId) return;
  void saveRoomFinishToDb(room.roomId, { floor: skirtingSpecFields(next) }).then((ok) => {
    if (!ok) onDbError?.();
  });
}

const roomsOfPlan = (room: FloorMapShape, shapes: FloorMapShape[]) =>
  shapes.filter((s) => s.type === 'room' && s.id !== room.id && (!room.planId || !s.planId || s.planId === room.planId));

/** Bathroom and balcony: left out of the question, shown unticked under Välj…. */
export function standsOutside(room: FloorMapShape, shapes: FloorMapShape[]): boolean {
  return OUTSIDE.includes(roomTypeOf(room, shapes).type);
}

const nameOf = (room: FloorMapShape, t: TFunction) => room.name?.trim() || t('skirtingOffer.unnamed', 'Rum utan namn');

interface OfferInput {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  /** The room's choice before the change (null = nothing chosen). */
  before: RoomSkirting | null;
  after: RoomSkirting;
  /** "70 mm slät", "ingen". */
  words: (s: RoomSkirting | null) => string;
  t: TFunction;
  onDbError?: () => void;
}

/**
 * The question after a choice. A room that shared its skirting with others asks to change them too ("Ändra i de 5
 * andra rummen med samma golvlist?"); otherwise the rooms that differ are offered the same. Null when nothing differs.
 */
export function skirtingOffer({ room, shapes, before, after, words, t, onDbError }: OfferInput): SiblingOffer | null {
  const others = roomsOfPlan(room, shapes).filter((r) => !sameSkirting(chosenSkirting(r), after));
  const target = (r: FloorMapShape, unpicked = false) => ({
    id: r.id,
    label: nameOf(r, t),
    current: words(chosenSkirting(r)),
    unpicked,
    apply: () => {
      // The room as it is now, so nothing changed since the question is lost.
      const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === r.id) ?? r;
      writeSkirting(fresh, { ...after, link: chosenSkirting(fresh)?.link ?? after.link ?? null }, onDbError);
    },
  });

  // Rooms that had what this room had: a change follows them, when asked.
  const followers = before?.on ? others.filter((r) => sameSkirting(chosenSkirting(r), before)) : [];
  if (followers.length > 0) {
    return {
      anchor: 'skirting',
      questionKey: 'skirtingOffer.change',
      questionFallback: 'Ändra i de {{count}} andra rummen med samma golvlist?',
      values: { count: followers.length },
      targets: followers.map((r) => target(r)),
    };
  }

  if (!after.on) return null;
  const inside = others.filter((r) => !standsOutside(r, shapes));
  const outside = others.filter((r) => standsOutside(r, shapes) && !chosenSkirting(r));
  if (inside.length === 0) return null;
  return {
    anchor: 'skirting',
    questionKey: outside.length ? 'skirtingOffer.sameExcept' : 'skirtingOffer.same',
    questionFallback: outside.length ? 'Samma golvlist i {{count}} andra rum? (inte {{names}})' : 'Samma golvlist i {{count}} andra rum?',
    values: { count: inside.length, names: outside.map((r) => nameOf(r, t)).join(', ') },
    targets: [...inside.map((r) => target(r)), ...outside.map((r) => target(r, true))],
  };
}

/**
 * The home's most common skirting, for a room that has none chosen: "Som resten av bostaden: 70 mm slät · Ta med".
 * Only switched-on choices count, and only when at least one other room has one; ties go to the first room drawn.
 */
export function houseSkirting(room: FloorMapShape, shapes: FloorMapShape[]): { skirting: RoomSkirting; rooms: number } | null {
  if (chosenSkirting(room) || standsOutside(room, shapes)) return null;
  const groups: { skirting: RoomSkirting; rooms: number }[] = [];
  for (const r of roomsOfPlan(room, shapes)) {
    const s = chosenSkirting(r);
    if (!s?.on) continue;
    const g = groups.find((x) => sameSkirting(x.skirting, s));
    if (g) g.rooms += 1;
    else groups.push({ skirting: s, rooms: 1 });
  }
  if (groups.length === 0) return null;
  return groups.reduce((a, b) => (b.rooms > a.rooms ? b : a));
}
