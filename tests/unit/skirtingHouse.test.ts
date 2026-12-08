/**
 * Golvlisten i hela bostaden (domen 8 dec § 1–2): a choice in one room offers the same to the rooms that differ,
 * bathroom and balcony unticked; a change in a room that shared its skirting offers to change the others; a room
 * without a choice gets the home's most common as a suggestion; Mängder has one row per sort.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TFunction } from 'i18next';
import type { FloorMapShape } from '@/components/floormap/types';
import { DEFAULT_SKIRTING, type RoomSkirting } from '@/components/floormap/editor/geometry/roomSurfaces';
import { houseSkirting, skirtingOffer } from '@/components/floormap/utils/skirtingOffer';
import { planTakeoff } from '@/components/floormap/editor/takeoff/planTakeoff';

const t = ((_k: string, fallback: string) => fallback) as unknown as TFunction;
const words = (s: RoomSkirting | null) => (s ? `${s.heightMM}` : 'inte vald');

const square = (x: number) => [
  { x, y: 0 },
  { x: x + 300, y: 0 },
  { x: x + 300, y: 300 },
  { x, y: 300 },
];
let n = 0;
const room = (name: string, skirting?: Partial<RoomSkirting>): FloorMapShape =>
  ({ id: name, type: 'room', name, coordinates: { points: square(400 * n++) }, metadata: skirting ? { skirting: { ...DEFAULT_SKIRTING, ...skirting } } : {} }) as unknown as FloorMapShape;

const S70: RoomSkirting = { ...DEFAULT_SKIRTING, heightMM: 70 };
const S95: RoomSkirting = { ...DEFAULT_SKIRTING, heightMM: 95 };

test('a choice offers the same to the rooms that differ; bathroom and balcony stand outside, unticked', () => {
  const hall = room('Hall');
  const shapes = [hall, room('Sovrum'), room('Kök', S70), room('Badrum'), room('Balkong')];
  const offer = skirtingOffer({ room: hall, shapes, before: null, after: S70, words, t })!;
  assert.equal(offer.questionFallback, 'Samma golvlist i {{count}} andra rum? (inte {{names}})');
  assert.equal(offer.values.count, 1);
  assert.equal(offer.values.names, 'Badrum, Balkong');
  assert.deepEqual(offer.targets.map((x) => [x.label, !!x.unpicked]), [['Sovrum', false], ['Badrum', true], ['Balkong', true]]);
});

test('a change in a room that shared its skirting asks about the rooms that had the same', () => {
  const hall = room('Hall', S70);
  const shapes = [hall, room('Sovrum', S70), room('Kök', S70), room('Vardagsrum', S95)];
  const offer = skirtingOffer({ room: hall, shapes, before: S70, after: S95, words, t })!;
  assert.equal(offer.questionFallback, 'Ändra i de {{count}} andra rummen med samma golvlist?');
  assert.deepEqual(offer.targets.map((x) => x.label), ['Sovrum', 'Kök']);
});

test('nothing to offer when every other room already has it', () => {
  const hall = room('Hall');
  assert.equal(skirtingOffer({ room: hall, shapes: [hall, room('Kök', S70)], before: null, after: S70, words, t }), null);
});

test("a room without a choice is offered the home's most common skirting; a bathroom is not", () => {
  const empty = room('Sovrum');
  const bath = room('Badrum');
  const shapes = [empty, bath, room('Hall', S70), room('Kök', S70), room('Vardagsrum', S95)];
  const s = houseSkirting(empty, shapes)!;
  assert.equal(s.skirting.heightMM, 70);
  assert.equal(s.rooms, 2);
  assert.equal(houseSkirting(bath, shapes), null);
  assert.equal(houseSkirting(room('Ensam'), [room('Annat')]), null);
});

test('Mängder: one row per sort with its rooms, unchosen last, switched off left out', () => {
  const shapes = [room('Hall', S70), room('Kök', S70), room('Vardagsrum', S95), room('Badrum'), room('Förråd', { on: false })];
  const sorts = planTakeoff(shapes, null, 2400).skirtings;
  assert.deepEqual(
    sorts.map((g) => [g.skirting?.heightMM ?? null, g.roomIds]),
    [[70, ['Hall', 'Kök']], [95, ['Vardagsrum']], [null, ['Badrum']]],
  );
});
