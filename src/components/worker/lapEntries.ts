/**
 * The room's instructions as one row of laps the worker leafs through (kort instruktioner-en-lista-tva-linser,
 * 18 nov): the room's own note first, then its walls', then every object with a written instruction in the
 * order the drawing numbers them. Each lap has a sort, derived and never filled in: the room, its walls, or
 * the object's trade (El, VVS, Kök …).
 */
import { normalizeWorkCategory } from '@/lib/workCategories';
import type { NumberedInstruction, PlanNote } from './instructionNumbers';
import type { FloorPlanObject, WallObject } from './roomObjectShared';

export interface Lap {
  key: string;
  /** 'room', 'wall' or a trade id ('electrical', 'plumbing' …); 'other' when the object has none. */
  sort: string;
  kind: 'room' | 'wall' | 'object';
  /** The room the note is in, on a whole-job sheet. */
  place: string | null;
  /** That room's id, when known, so a whole-job plan can light it. */
  roomId: string | null;
  /** The object's name; null for the room's and the walls' notes. */
  thing: string | null;
  text: string;
  /** The text as written, when `text` is its translation. */
  original: string | null;
  /** The drawing object it is about, so the plan can ring it. */
  objectId: string | null;
  n: number | null;
}

/** More than this and the list becomes one lap at a time; fewer read faster as a list. */
export const LAP_ABOVE = 3;

export function instructionLaps(
  planNotes: PlanNote[] = [],
  instructions: NumberedInstruction[] = [],
  floor: FloorPlanObject[] = [],
  wall: WallObject[] = [],
  /** On a whole-job sheet: a room's name and id both ways, so every lap knows its room. */
  rooms: { id: string; name: string | null }[] = []
): Lap[] {
  const idOf = (name: string | null | undefined) => (name ? rooms.find((r) => r.name === name)?.id ?? null : null);
  const nameOf = (id: string | null) => (id ? rooms.find((r) => r.id === id)?.name ?? null : null);
  const notes = [...planNotes].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'room' ? -1 : 1));
  const fromNotes: Lap[] = notes.map((p, i) => ({
    key: `note-${i}`,
    sort: p.kind,
    kind: p.kind,
    place: p.place ?? null,
    roomId: idOf(p.place),
    thing: null,
    text: p.translatedText || p.text,
    original: p.translatedText ? p.text : null,
    objectId: null,
    n: null,
  }));
  const category = new Map<string, string>();
  const roomOf = new Map<string, string | null>();
  for (const o of [...floor, ...wall]) {
    category.set(o.id, normalizeWorkCategory(o.category) ?? 'other');
    roomOf.set(o.id, o.roomId);
  }
  const fromObjects: Lap[] = instructions.map((i) => ({
    key: i.id,
    sort: category.get(i.id) ?? 'other',
    kind: 'object',
    place: rooms.length ? nameOf(roomOf.get(i.id) ?? null) : null,
    roomId: roomOf.get(i.id) ?? null,
    thing: i.title,
    text: i.text,
    original: i.original ?? null,
    objectId: i.id,
    n: i.n,
  }));
  return [...fromNotes, ...fromObjects];
}

/** The sorts present, in the order they first appear, with how many laps each has. */
export function lapSorts(laps: Lap[]): { sort: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const l of laps) counts.set(l.sort, (counts.get(l.sort) ?? 0) + 1);
  return [...counts].map(([sort, count]) => ({ sort, count }));
}
