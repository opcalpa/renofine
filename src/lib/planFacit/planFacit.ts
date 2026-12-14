/**
 * How far a plan is from a home as it is (dom 14 dec § 10.3 A, kort photo-chain-facit-and-counter): a facit says,
 * per room, which things stand there (counted by family, so a wall-hung toilet is a toilet), whether the ceiling
 * colour comes down the wall, and what kind each opening between two rooms is. `handgreppTo` lists what a person
 * would still do by hand to get there: one row per thing to add, remove or move, per opening to change, per
 * ceiling line, per thing standing in a doorway.
 *
 * Any home: the facit is written once from a plan a person has put right (`facitFromShapes`), and any later plan of
 * the same home (a new import, a new photo reading) is measured against it. Places are not compared, only which room
 * a thing is in: where on the wall is the next question, and a counter that wanted millimetres would count noise.
 */
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';
import { pointInPolygon } from '@/components/floormap/editor/geometry/pointInPolygon';
import { objectInDoorwayFindings } from '@/components/floormap/editor/review/objectInDoorwayFindings';
import { familyOf } from '@/components/floormap/photos/photoProposal';

export interface PlanFacit {
  about?: string;
  rooms: Record<string, { things: Record<string, number>; ceilingLine: boolean }>;
  /** Openings with a room on both sides; windows to the outside are not counted. */
  openings: { rooms: [string, string]; kind: string }[];
  /** "ROOM:family" that nobody has checked (a broker's furniture symbol no photo shows): not counted either way. */
  unknown?: string[];
}

export type Handgrepp =
  | { kind: 'room-missing'; room: string }
  | { kind: 'add' | 'remove'; room: string; thing: string }
  | { kind: 'move'; from: string; to: string; thing: string }
  | { kind: 'opening'; rooms: [string, string]; is: string | null; should: string | null }
  | { kind: 'ceiling-line'; room: string; should: boolean }
  | { kind: 'out-of-doorway'; thing: string };

type Pt = { x: number; y: number };
const ROOM_SIDE_MM = 300;
/** A door, a sliding door and a balcony door all close; a passage does not. That is the difference a person fixes. */
const kindOf = (s: FloorMapShape) => (s.openingKind === 'passage' || s.openingKind === 'window' || s.openingKind === 'niche' ? s.openingKind : 'door');

function roomsOf(shapes: FloorMapShape[]) {
  return shapes
    .filter((s) => s.type === 'room' && s.name)
    .map((s) => ({ name: s.name as string, pts: ((s.coordinates as { points?: Pt[] }).points ?? []), shape: s }));
}

function thingId(s: FloorMapShape): string | null {
  const id = (s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId;
  return s.type !== 'room' && s.type !== 'wall' && s.type !== 'opening' && id ? familyOf(id) : null;
}

function thingAt(s: FloorMapShape): Pt | null {
  const m = s.metadata as { placementX?: number; placementY?: number } | undefined;
  if (typeof m?.placementX === 'number' && typeof m?.placementY === 'number') return { x: m.placementX, y: m.placementY };
  return (s.coordinates as { points?: Pt[] }).points?.[0] ?? null;
}

function openingRooms(o: FloorMapShape, rooms: ReturnType<typeof roomsOf>, pxPerMm: number): [string, string] | null {
  const c = o.coordinates as LineCoordinates;
  const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!len) return null;
  const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
  const n = { x: -(c.y2 - c.y1) / len, y: (c.x2 - c.x1) / len };
  const d = ROOM_SIDE_MM * pxPerMm;
  const side = (k: number) => rooms.find((r) => pointInPolygon({ x: mid.x + n.x * d * k, y: mid.y + n.y * d * k }, r.pts))?.name;
  const a = side(1), b = side(-1);
  return a && b && a !== b ? ([a, b].sort() as [string, string]) : null;
}

function read(shapes: FloorMapShape[], pxPerMm: number) {
  const rooms = roomsOf(shapes);
  const things = new Map<string, Map<string, number>>();
  for (const s of shapes) {
    const id = thingId(s), at = thingAt(s);
    if (!id || !at) continue;
    const room = rooms.find((r) => pointInPolygon(at, r.pts))?.name ?? '';
    const m = things.get(room) ?? new Map<string, number>();
    m.set(id, (m.get(id) ?? 0) + 1);
    things.set(room, m);
  }
  const openings = new Map<string, string[]>();
  for (const o of shapes.filter((s) => s.type === 'opening')) {
    const pair = openingRooms(o, rooms, pxPerMm);
    if (!pair) continue;
    const k = pair.join('|');
    openings.set(k, [...(openings.get(k) ?? []), kindOf(o)].sort());
  }
  return { rooms, things, openings };
}

export function facitFromShapes(shapes: FloorMapShape[], pxPerMm: number, about?: string): PlanFacit {
  const { rooms, things, openings } = read(shapes, pxPerMm);
  return {
    ...(about ? { about } : {}),
    rooms: Object.fromEntries(rooms.map((r) => [r.name, {
      things: Object.fromEntries([...(things.get(r.name) ?? new Map<string, number>())].sort()),
      ceilingLine: Number((r.shape.metadata as { ceiling?: { lineMM?: number } } | undefined)?.ceiling?.lineMM ?? 0) > 0,
    }])),
    openings: [...openings].flatMap(([k, kinds]) => kinds.map((kind) => ({ rooms: k.split('|') as [string, string], kind }))),
  };
}

export function handgreppTo(facit: PlanFacit, shapes: FloorMapShape[], pxPerMm: number, planId: string | null = null): Handgrepp[] {
  const { rooms, things, openings } = read(shapes, pxPerMm);
  const out: Handgrepp[] = [];
  const have = new Set(rooms.map((r) => r.name));
  for (const name of Object.keys(facit.rooms)) if (!have.has(name)) out.push({ kind: 'room-missing', room: name });

  // Things: per family, what each room lacks and has too many of; a lack in one room met by a surplus in another is a move.
  const families = new Set<string>([...Object.values(facit.rooms).flatMap((r) => Object.keys(r.things)), ...[...things.values()].flatMap((m) => [...m.keys()])]);
  const roomNames = new Set<string>([...Object.keys(facit.rooms), ...things.keys()]);
  for (const fam of [...families].sort()) {
    const lack: string[] = [], extra: string[] = [];
    for (const room of [...roomNames].sort()) {
      const d = (facit.rooms[room]?.things[fam] ?? 0) - (things.get(room)?.get(fam) ?? 0);
      if (facit.unknown?.includes(`${room}:${fam}`)) continue;
      for (let i = 0; i < Math.abs(d); i++) (d > 0 ? lack : extra).push(room);
    }
    while (lack.length && extra.length) out.push({ kind: 'move', from: extra.shift() as string, to: lack.shift() as string, thing: fam });
    for (const room of lack) out.push({ kind: 'add', room, thing: fam });
    for (const room of extra) out.push({ kind: 'remove', room, thing: fam });
  }

  // Openings between two rooms: per pair, the kinds that should be against the kinds that are.
  const should = new Map<string, string[]>();
  for (const o of facit.openings) { const k = [...o.rooms].sort().join('|'); should.set(k, [...(should.get(k) ?? []), o.kind]); }
  for (const k of new Set([...should.keys(), ...openings.keys()])) {
    const want = [...(should.get(k) ?? [])], is = [...(openings.get(k) ?? [])];
    for (const kind of [...want]) { const i = is.indexOf(kind); if (i >= 0) { is.splice(i, 1); want.splice(want.indexOf(kind), 1); } }
    const pair = k.split('|') as [string, string];
    while (want.length || is.length) out.push({ kind: 'opening', rooms: pair, is: is.shift() ?? null, should: want.shift() ?? null });
  }

  for (const r of rooms) {
    const want = facit.rooms[r.name]?.ceilingLine;
    const is = Number((r.shape.metadata as { ceiling?: { lineMM?: number } } | undefined)?.ceiling?.lineMM ?? 0) > 0;
    if (want !== undefined && want !== is) out.push({ kind: 'ceiling-line', room: r.name, should: want });
  }

  for (const f of objectInDoorwayFindings(shapes, planId)) {
    const s = shapes.find((x) => f.shapeIds.includes(x.id) && thingId(x));
    out.push({ kind: 'out-of-doorway', thing: s ? (thingId(s) as string) : f.shapeIds[0] });
  }
  return out;
}

/** One line per handgrepp, in Swedish, for a run's printout. */
export function describe(h: Handgrepp): string {
  switch (h.kind) {
    case 'room-missing': return `rummet ${h.room} saknas`;
    case 'add': return `lägg in ${h.thing} i ${h.room}`;
    case 'remove': return `ta bort ${h.thing} i ${h.room || '(utanför rummen)'}`;
    case 'move': return `flytta ${h.thing} från ${h.from || '(utanför rummen)'} till ${h.to}`;
    case 'opening': return `${h.rooms.join('–')}: ${h.is ?? 'ingen'} ska vara ${h.should ?? 'ingen'}`;
    case 'ceiling-line': return `${h.room}: taklinje ${h.should ? 'ska finnas' : 'ska bort'}`;
    case 'out-of-doorway': return `flytta ${h.thing} ur dörröppningen`;
  }
}
