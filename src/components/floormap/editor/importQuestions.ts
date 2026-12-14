/**
 * After an import lands: a few questions where the reader itself was unsure
 * and the answer can be given by looking (BACKLOG import-questions-on-canvas).
 *
 * Three kinds, all from what the reader already says about itself:
 *   - a wall the drawing hardly draws (`inkShare` under WALL_INK): is there a wall here?
 *   - a room the drawing gave no name ("Rum 6"): what kind of room is it?
 *   - a fixture it could not classify (`fixtureKind: 'object'`): what stands here?
 * Multiple choice, the reader's best guess first, at most MAX_QUESTIONS per
 * import. Every answer is logged as a labelled example (drawing_import_answered).
 */

import i18n from '@/i18n/config';
import type { FloorMapShape, PolygonCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { getUnifiedObjectById } from '../objectLibrary';
import { roomTypeFromName, roomTypeOf, type RoomType } from '../utils/roomType';
import { pointInPolygon } from './geometry/pointInPolygon';
import { importsOnPlan } from './importMerge';
import { execute } from './core/commands';
import { worldToMm } from './core/units';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { answerCheck, checksFor } from './importSelfCheck';

export const MAX_QUESTIONS = 8;
/** A wall with less of its length drawn than this is asked about (0–3 per sale plan, 20 okt). */
export const WALL_INK = 0.6;
/** Answers to "Vägg här?". */
export const WALL = { remove: 'remove_wall', keep: 'keep_wall' } as const;

export interface QuestionChoice {
  id: string;
  label: string;
}

export interface ImportQuestion {
  /** The shape asked about: marked on the plan. */
  shapeId: string;
  /** More shapes the same row is about, marked and answered with it. */
  also?: string[];
  /** room_size, room_leak and object_outside are the plan's own checks (importSelfCheck), the rest the reader's doubts. */
  kind: 'room_name' | 'fixture_kind' | 'room_size' | 'room_leak' | 'object_outside' | 'wall_ink';
  text: string;
  /** Best guess first. */
  choices: QuestionChoice[];
}

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

const ROOM_CHOICES: RoomType[] = ['bedroom', 'living', 'kitchen', 'bathroom', 'wc', 'hall', 'storage', 'laundry'];

/** A room's likeliest type from its size and shape, when nothing else says. */
function roomGuess(areaM2: number, narrowMm: number): RoomType {
  // Long and narrow, bigger than a cupboard: a hall or a passage, whatever its area.
  if (areaM2 >= 4 && narrowMm < 2200) return 'hall';
  if (areaM2 < 2.5) return 'storage';
  if (areaM2 < 4) return 'wc';
  if (areaM2 < 6) return 'bathroom';
  if (areaM2 < 15) return 'bedroom';
  return 'living';
}

/** What stands in a room says more than its size: a bathtub makes a bathroom of 3.9 m². */
const ROOM_BY_FURNISHING: { room: RoomType; kinds: string[]; objects: string[] }[] = [
  { room: 'bathroom', kinds: ['bathtub'], objects: ['plumbing_bathtub', 'plumbing_shower'] },
  { room: 'wc', kinds: ['toilet'], objects: ['plumbing_toilet'] },
  { room: 'kitchen', kinds: ['kitchen_unit'], objects: ['base_cabinet', 'dishwasher', 'stove', 'stove_4burner'] },
];

function furnishingGuess(room: FloorMapShape, shapes: FloorMapShape[]): RoomType | null {
  const pts = pointsOf(room);
  const inside = shapes.filter((s) => {
    if (s.type === 'room' || s.type === 'wall') return false;
    const at = centreOf(s);
    return !!at && pointInPolygon(at, pts);
  });
  for (const rule of ROOM_BY_FURNISHING) {
    const hit = inside.some(
      (s) => rule.kinds.includes(s.metadata?.fixtureKind as string) || rule.objects.includes(s.metadata?.unifiedObjectId as string),
    );
    if (hit) return rule.room;
  }
  return null;
}

/** What a fixture can be, by the kind of room it stands in. Library object ids. */
const FIXTURE_CHOICES: Record<'wet' | 'kitchen' | 'other', { id: string; key: string; fallback: string }[]> = {
  wet: [
    { id: 'plumbing_sink', key: 'floormap.fixtures.basin', fallback: 'Tvättställ' },
    { id: 'plumbing_toilet', key: 'floormap.fixtures.toilet', fallback: 'WC' },
    { id: 'plumbing_washing_machine', key: 'floormap.importQuestions.washer', fallback: 'Tvättmaskin' },
    { id: 'plumbing_shower', key: 'floormap.importQuestions.shower', fallback: 'Dusch' },
    { id: 'plumbing_bathtub', key: 'floormap.fixtures.bathtub', fallback: 'Badkar' },
  ],
  kitchen: [
    { id: 'base_cabinet', key: 'floormap.fixtures.kitchenUnit', fallback: 'Köksinredning' },
    { id: 'dishwasher', key: 'floormap.importQuestions.dishwasher', fallback: 'Diskmaskin' },
  ],
  other: [
    { id: 'furniture_wardrobe', key: 'floormap.fixtures.wardrobe', fallback: 'Garderob' },
    { id: 'plumbing_washing_machine', key: 'floormap.importQuestions.washer', fallback: 'Tvättmaskin' },
  ],
};

/** Keep the object as a plain box: "Något annat". */
export const KEEP = 'keep';

/** A row from the plan's own check rather than a question the reader asks. */
export const isCheck = (q: ImportQuestion) => q.kind === 'room_size' || q.kind === 'room_leak' || q.kind === 'object_outside';
/** Rows about a room: they get "Det här är inget rum". */
export const isRoomRow = (q: ImportQuestion) => q.kind === 'room_name' || q.kind === 'room_size' || q.kind === 'room_leak';

const pointsOf = (s: FloorMapShape) => (s.coordinates as PolygonCoordinates)?.points ?? [];

function roomKindAt(p: { x: number; y: number }, rooms: FloorMapShape[], shapes: FloorMapShape[]): 'wet' | 'kitchen' | 'other' {
  const room = rooms.find((r) => pointsOf(r).length >= 3 && pointInPolygon(p, pointsOf(r)));
  if (!room) return 'other';
  const type = roomTypeOf(room, shapes).type;
  if (type === 'bathroom' || type === 'wc' || type === 'laundry') return 'wet';
  if (type === 'kitchen') return 'kitchen';
  return 'other';
}

function centreOf(s: FloorMapShape): { x: number; y: number } | null {
  const c = s.coordinates as { x?: number; y?: number; width?: number; height?: number; points?: { x: number; y: number }[] };
  if (c?.points?.length) return { x: c.points.reduce((a, p) => a + p.x, 0) / c.points.length, y: c.points.reduce((a, p) => a + p.y, 0) / c.points.length };
  if (typeof c?.x === 'number' && typeof c?.y === 'number') return { x: c.x + (c.width ?? 0) / 2, y: c.y + (c.height ?? 0) / 2 };
  return null;
}

/** The questions for one import, rooms first, capped. */
export function questionsFor(importId: string, shapes: FloorMapShape[]): ImportQuestion[] {
  const mine = shapes.filter((s) => s.metadata?.importId === importId);
  const rooms = shapes.filter((s) => s.type === 'room' && !s.metadata?.detached);
  const out: ImportQuestion[] = [];
  // Walls first: a wall that goes can join two rooms, and then there is one name less to ask.
  for (const wall of mine.filter((s) => s.type === 'wall' && typeof s.metadata?.inkShare === 'number' && (s.metadata.inkShare as number) < WALL_INK)) {
    out.push({
      shapeId: wall.id,
      kind: 'wall_ink',
      text: t('floormap.importQuestions.wall', 'Vägg här? Ritningen har linjer längs {{share}} % av den, så den kan vara gissad.', {
        share: Math.round((wall.metadata!.inkShare as number) * 100),
      }),
      choices: [
        { id: WALL.remove, label: t('floormap.importQuestions.wallRemove', 'Nej, ta bort den') },
        { id: WALL.keep, label: t('floormap.importQuestions.wallKeep', 'Ja, väggen finns') },
      ],
    });
  }
  for (const room of mine.filter((s) => s.type === 'room' && s.metadata?.importUnnamed)) {
    const pts = pointsOf(room);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const narrow = worldToMm(Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
    const guess = furnishingGuess(room, shapes) ?? roomGuess(room.area ?? 0, narrow);
    const order = [guess, ...ROOM_CHOICES.filter((c) => c !== guess)];
    out.push({
      shapeId: room.id,
      kind: 'room_name',
      text: t('floormap.importQuestions.room', 'Vad är det här för rum? Jag kunde inte läsa något namn här.'),
      choices: order.map((id) => ({ id, label: t(`roomTypes.${id}`, id) })),
    });
  }
  for (const obj of mine.filter((s) => s.metadata?.fixtureKind === 'object')) {
    const at = centreOf(obj);
    if (!at) continue;
    const options = FIXTURE_CHOICES[roomKindAt(at, rooms, shapes)];
    out.push({
      shapeId: obj.id,
      kind: 'fixture_kind',
      text: t('floormap.importQuestions.fixture', 'Vad står här?'),
      choices: [
        ...options.map((o) => ({ id: o.id, label: t(o.key, o.fallback) })),
        { id: KEEP, label: t('floormap.importQuestions.keep', 'Något annat') },
      ],
    });
  }
  return out.slice(0, MAX_QUESTIONS);
}

/** The newest import on the plan, if it left questions: what the panel opens with. */
export function pendingQuestions(): { importId: string; name: string | null; questions: ImportQuestion[] } | null {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const latest = importsOnPlan(shapes, currentPlanId)[0];
  if (!latest) return null;
  // The plan's own mistakes before the reader's doubts.
  const questions = [...checksFor(latest.importId, shapes, currentPlanId), ...questionsFor(latest.importId, shapes)].slice(0, MAX_QUESTIONS);
  return questions.length ? { importId: latest.importId, name: latest.name, questions } : null;
}

/**
 * The sort a typed name gives, by the same rule the room record uses
 * ("Korridor" ⇒ hall); a name that says nothing keeps the reader's guess.
 */
export function sortOfName(q: ImportQuestion, name: string): string {
  const byName = roomTypeFromName(name);
  return byName && q.choices.some((c) => c.id === byName) ? byName : q.choices[0].id;
}

/**
 * Apply an answer as one Ångra step and log it. `guessed` = it was the first
 * (the reader's) choice. A chip is the room's SORT; its word is the name unless
 * `ownName` was typed, which then stays whatever chip sets the sort.
 */
export function answer(q: ImportQuestion, choiceId: string, guessed: boolean, ownName?: string): void {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === q.shapeId);
  const typed = ownName?.trim() || undefined;
  analytics.capture(AnalyticsEvents.DRAWING_IMPORT_ANSWERED, {
    item_kind: q.kind,
    reader_guess: q.choices[0]?.id,
    answer: choiceId,
    agreed: guessed,
    own_name: Boolean(typed),
  });
  if (!shape) return;
  if (isCheck(q)) return answerCheck(q, choiceId);
  if (q.kind === 'wall_ink') {
    // Gone, the rooms either side become one (the reconciler); kept, it is asked no more.
    if (choiceId === WALL.remove) execute('shape.delete', { ids: [shape.id], confirmed: true });
    else execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, inkShare: undefined } } });
    return;
  }
  if (q.kind === 'room_name') {
    const label = typed ?? q.choices.find((c) => c.id === choiceId)?.label ?? choiceId;
    const taken = new Set(useFloorMapStore.getState().shapes.filter((s) => s.type === 'room' && s.id !== shape.id).map((s) => s.name));
    let name = label;
    for (let k = 2; taken.has(name); k++) name = `${label} ${k}`;
    execute('shape.update', {
      id: shape.id,
      updates: { name, metadata: { ...shape.metadata, roomType: choiceId, importUnnamed: undefined } },
    });
    // The room is in the project's list already (F801): its row takes the answer too. Loaded late,
    // so the pure parts of this module stay free of the database client.
    const roomId = shape.roomId;
    if (roomId) void import('./sync/roomTableSync').then((m) => m.renameRoomRow(roomId, name));
    return;
  }
  if (choiceId === KEEP) {
    execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, fixtureKind: 'answered' } } });
    return;
  }
  const def = getUnifiedObjectById(choiceId);
  execute('shape.update', {
    id: shape.id,
    updates: {
      name: def ? t(def.nameKey, def.name) : shape.name,
      metadata: { ...shape.metadata, unifiedObjectId: choiceId, fixtureKind: 'answered' },
    },
  });
}

/** Skipped: asked no more, left as it is. */
export function skip(q: ImportQuestion): void {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === q.shapeId);
  analytics.capture(AnalyticsEvents.DRAWING_IMPORT_ANSWERED, { item_kind: q.kind, reader_guess: q.choices[0]?.id, answer: 'skip', agreed: false });
  if (!shape) return;
  if (isCheck(q)) return answerCheck(q, 'fine');
  if (q.kind === 'wall_ink') return void execute('shape.update', { id: shape.id, updates: { metadata: { ...shape.metadata, inkShare: undefined } } });
  const metadata = q.kind === 'room_name' ? { ...shape.metadata, importUnnamed: undefined } : { ...shape.metadata, fixtureKind: 'answered' };
  execute('shape.update', { id: shape.id, updates: { metadata } });
}

/** "Det här är inget rum": the area goes (a yard, a stair well read as a room), logged as the reader's mistake. */
export function notARoom(q: ImportQuestion): void {
  analytics.capture(AnalyticsEvents.DRAWING_IMPORT_ANSWERED, { item_kind: q.kind, reader_guess: q.choices[0]?.id, answer: 'not_a_room', agreed: false });
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === q.shapeId);
  if (!shape) return;
  execute('shape.delete', { ids: [q.shapeId], confirmed: true });
  // A row the planner made for it goes with it, so the list does not keep a room that is none (F801).
  const roomId = shape.roomId;
  if (roomId && shape.metadata?.autoRow) void import('./sync/roomTableSync').then((m) => m.deleteAutoRoomRow(roomId));
}

