/**
 * The room's instructions as one row of laps the worker leafs through (kort instruktioner-en-lista-tva-linser,
 * 18 nov): the room's own note first, then its walls', then every object with a written instruction in the
 * order the drawing numbers them. Each lap has a sort, derived and never filled in: the room, its walls, or
 * the object's trade (El, VVS, Kök …).
 */
import { normalizeWorkCategory } from '@/lib/workCategories';
import type { NumberedInstruction, PlanNote, WallLine } from './instructionNumbers';
import type { FloorPlanObject, WallNote, WallObject } from './roomObjectShared';

/**
 * What an instruction is shown with (beslut 18 nov § 26–27), in the order the worker swipes through them:
 * the firm's photos first, then the close-up drawn from the plan, last where it is in the home.
 */
export type LapPicture =
  | { kind: 'photo'; url: string; pins?: { x: number; y: number }[] }
  | { kind: 'wallObject'; wallId: string; objectId: string | null }
  | { kind: 'wall'; wallId: string; roomId: string | null; lengthMM?: number }
  | { kind: 'room'; roomId: string; objectId: string | null; wallLine?: WallLine }
  | { kind: 'home'; roomId: string };

/** A photo the firm sent with the job, with its pins and words: a lap of its own. */
export interface JobPhoto {
  id: string;
  url: string;
  description: string;
  translatedDescription?: string | null;
  pins?: { x: number; y: number }[];
}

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
  /** A wall's note: the wall it is on, so its picture is the wall's elevation. */
  wallId?: string | null;
  /** That wall's place in the plan and its length: the room picture lights it, the elevation has its length. */
  wallLine?: WallLine;
  wallLengthMM?: number;
  /** A photo lap: the photo itself. */
  photo?: JobPhoto;
  /** Written on the wall in the wall view: its first picture is that wall's elevation. */
  fromWallView?: boolean;
  /** The firm's own photos on the instruction and its choice of first picture ('close', 'home', 'photo:N'). */
  ownPhotos?: { url: string }[];
  first?: string;
  pictures: LapPicture[];
}

/** Every instruction is a lap with its picture (beslut 18 nov § 26); the list stays only for none. */
export const LAP_ABOVE = 0;

export function instructionLaps(
  planNotes: PlanNote[] = [],
  instructions: NumberedInstruction[] = [],
  floor: FloorPlanObject[] = [],
  wall: WallObject[] = [],
  /** On a whole-job sheet: a room's name and id both ways, so every lap knows its room. */
  rooms: { id: string; name: string | null }[] = [],
  /** Photos the firm sent with the job: each its own lap of the sort "photos". */
  photos: JobPhoto[] = [],
  /** The card's room, for laps that do not name one. */
  homeRoomId: string | null = null,
  /** A whole-job sheet: every object's lap names its room. */
  namePlaces = false,
  /** Notes written on a wall in the wall view: each a lap, pictured by that wall's elevation. */
  wallNotes: WallNote[] = []
): Lap[] {
  const idOf = (name: string | null | undefined) => (name ? rooms.find((r) => r.name === name)?.id ?? null : null);
  const nameOf = (id: string | null) => (id ? rooms.find((r) => r.id === id)?.name ?? null : null);
  const notes = [...planNotes].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'room' ? -1 : 1));
  const fromNotes: Lap[] = notes.map((p, i) => ({
    key: `note-${i}`,
    sort: p.kind,
    kind: p.kind,
    place: p.place ?? null,
    roomId: p.roomId ?? idOf(p.place),
    wallId: p.wallId ?? null,
    wallLine: p.wallLine,
    wallLengthMM: p.wallLengthMM,
    ownPhotos: p.instructionPhotos,
    first: p.instructionFirst,
    thing: null,
    text: p.translatedText || p.text,
    original: p.translatedText ? p.text : null,
    objectId: null,
    n: null,
    pictures: [],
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
    place: namePlaces ? nameOf(roomOf.get(i.id) ?? null) : null,
    roomId: roomOf.get(i.id) ?? null,
    thing: i.title,
    text: i.text,
    original: i.original ?? null,
    objectId: i.id,
    n: i.n,
    pictures: [],
  }));
  const fromPhotos: Lap[] = photos.map((ph) => ({
    key: `photo-${ph.id}`,
    sort: 'photos',
    kind: 'object',
    place: null,
    roomId: null,
    thing: null,
    text: ph.translatedDescription || ph.description,
    original: ph.translatedDescription ? ph.description : null,
    objectId: null,
    n: null,
    photo: ph,
    pictures: [{ kind: 'photo', url: ph.url, pins: ph.pins }],
  }));
  const inScope = (roomId: string) => homeRoomId === null || roomId === homeRoomId;
  const fromWallView: Lap[] = wallNotes
    .filter((n) => n.text.trim() && inScope(n.roomId))
    .map((n) => ({
      key: `wallnote-${n.id}`,
      sort: 'wall',
      kind: 'wall' as const,
      place: namePlaces ? nameOf(n.roomId) : null,
      roomId: n.roomId,
      wallId: n.wallId,
      thing: null,
      text: n.translatedText || n.text,
      original: n.translatedText ? n.text : null,
      objectId: null,
      n: null,
      pictures: [],
      fromWallView: true,
    }));
  const laps = [...fromNotes, ...fromWallView, ...fromObjects, ...fromPhotos];
  const homeRooms = new Set(rooms.map((r) => r.id));
  const objectOf = new Map([...floor, ...wall].map((o) => [o.id, o]));
  const wallOf = new Map(wall.map((o) => [o.id, o.wallId]));
  for (const l of laps) {
    if (l.photo) continue;
    const pics: LapPicture[] = [];
    const object = l.objectId ? objectOf.get(l.objectId) : undefined;
    const own = l.ownPhotos ?? object?.instructionPhotos ?? [];
    own.forEach((ph) => pics.push({ kind: 'photo', url: ph.url }));
    if (object?.imageUrl) pics.push({ kind: 'photo', url: object.imageUrl });
    const roomId = l.roomId ?? object?.roomId ?? homeRoomId;
    if (l.objectId && wallOf.has(l.objectId)) pics.push({ kind: 'wallObject', wallId: wallOf.get(l.objectId)!, objectId: l.objectId });
    // A wall's note answers "which wall" first: the room with that wall lit, then the wall in true length.
    if (l.kind === 'wall' && !l.fromWallView && roomId && l.wallLine) pics.push({ kind: 'room', roomId, objectId: null, wallLine: l.wallLine });
    if (l.fromWallView && l.wallId) pics.push({ kind: 'wallObject', wallId: l.wallId, objectId: null });
    if (l.kind === 'wall' && l.wallId) pics.push({ kind: 'wall', wallId: l.wallId, roomId, lengthMM: l.wallLengthMM });
    if (roomId && !(l.kind === 'wall' && !l.fromWallView && l.wallLine)) {
      pics.push({ kind: 'room', roomId, objectId: l.objectId && !wallOf.has(l.objectId) ? l.objectId : null });
    }
    if (roomId && homeRooms.size > 1) pics.push({ kind: 'home', roomId });
    l.pictures = firstPicture(pics, l.first ?? object?.instructionFirst);
  }
  return laps;
}

/** The firm's "visa först": that picture leads, the rest keep their order. */
export function firstPicture(pics: LapPicture[], first: string | undefined): LapPicture[] {
  if (!first) return pics;
  const at =
    first === 'home'
      ? pics.findIndex((p) => p.kind === 'home')
      : first === 'close'
        ? pics.findIndex((p) => p.kind === 'wall' || p.kind === 'wallObject' || p.kind === 'room')
        : first.startsWith('photo:')
          ? (() => {
              const n = Number(first.slice(6));
              let seen = -1;
              return pics.findIndex((p) => p.kind === 'photo' && ++seen === n);
            })()
          : -1;
  if (at <= 0) return pics;
  return [pics[at], ...pics.slice(0, at), ...pics.slice(at + 1)];
}

/** The sorts present, in the order they first appear, with how many laps each has. */
export function lapSorts(laps: Lap[]): { sort: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const l of laps) counts.set(l.sort, (counts.get(l.sort) ?? 0) + 1);
  return [...counts].map(([sort, count]) => ({ sort, count }));
}
