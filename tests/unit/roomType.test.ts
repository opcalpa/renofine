/**
 * The room type is guessed in a fixed order — name, then fixtures, then
 * "other" — and a type chosen by hand always wins. Jossi's rev E as the
 * yardstick: nine rooms and two balconies.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessRoomType, roomTypeAfterRename, roomTypeFromName, roomTypeOf, type FixtureSign } from '@/components/floormap/utils/roomType';
import type { FloorMapShape } from '@/components/floormap/types';

test('the name decides, in every language we speak', () => {
  const cases: [string, string][] = [
    ['Kök/vardagsrum', 'kitchen'], ['Kitchen', 'kitchen'], ['Küche', 'kitchen'], ['Cuisine', 'kitchen'], ['Cocina', 'kitchen'],
    ['Badrum', 'bathroom'], ['WC/D', 'bathroom'], ['Bathroom', 'bathroom'], ['Salle de bain', 'bathroom'], ['Baño', 'bathroom'],
    ['WC', 'wc'], ['Toalett', 'wc'], ['Gäst-WC', 'wc'],
    ['Tvättstuga', 'laundry'], ['Laundry', 'laundry'],
    ['Hall 1', 'hall'], ['Entré', 'hall'], ['Korridor', 'hall'], ['Flur', 'hall'],
    ['Förråd', 'storage'], ['Klädkammare', 'storage'],
    ['Vardagsrum', 'living'], ['Living room', 'living'], ['Wohnzimmer', 'living'],
    ['Sovrum', 'bedroom'], ['Master bedroom', 'bedroom'], ['Chambre', 'bedroom'],
    ['Balkong 1', 'balcony'], ['Altan', 'balcony'], ['Terrasse', 'balcony'],
  ];
  for (const [name, type] of cases) assert.equal(roomTypeFromName(name), type, name);
});

test('a word inside another word is not that word', () => {
  assert.equal(roomTypeFromName('Ateljé'), null);
  assert.equal(roomTypeFromName('Hallonbuske'), null);
});

test('a numbered room says nothing by its name: the fixtures speak first, then a bedroom only when a sheet wrote it', () => {
  assert.deepEqual(guessRoomType('Rum 3', ['shower', 'toilet']), { type: 'bathroom', from: 'fixtures' });
  assert.deepEqual(guessRoomType('Rum 3', ['toilet']), { type: 'wc', from: 'fixtures' });
  assert.deepEqual(guessRoomType('Rum 3', ['kitchen', 'washer']), { type: 'kitchen', from: 'fixtures' });
  assert.deepEqual(guessRoomType('Rum 3', ['washer']), { type: 'laundry', from: 'fixtures' });
  assert.deepEqual(guessRoomType('Rum 3', [], true), { type: 'bedroom', from: 'name' });
  // The editor's own "Rum 1" is not guessed (blind review 22 okt: "Sovrum · gissat ur namnet").
  assert.deepEqual(guessRoomType('Rum 1', []), { type: 'other', from: 'none' });
  assert.deepEqual(guessRoomType('', []), { type: 'other', from: 'none' });
});

test('the name beats the fixtures: a bathtub in "Sovrum" leaves it a bedroom', () => {
  assert.deepEqual(guessRoomType('Sovrum', ['shower']), { type: 'bedroom', from: 'name' });
});

test("rev E: the nine rooms and two balconies get the types Jossi's drawing gives them", () => {
  const revE: [string, FixtureSign[], string][] = [
    ['Rum 1', [], 'bedroom'],
    ['Rum 2', [], 'bedroom'],
    ['Rum 3', [], 'bedroom'],
    ['Hall 1', [], 'hall'],
    ['Hall 2', [], 'hall'],
    ['Badrum', ['shower'], 'bathroom'],
    ['WC', [], 'wc'],
    ['Kök/vardagsrum', ['kitchen', 'kitchen'], 'kitchen'],
    ['Tvätt', [], 'laundry'],
    ['Balkong 1', [], 'balcony'],
    ['Balkong 2', [], 'balcony'],
  ];
  for (const [name, signs, type] of revE) assert.equal(guessRoomType(name, signs, true).type, type, name);
  // Without a text layer (Jossi's PDFs draw their text as strokes) the import names rooms "Rum N": the fixtures carry it.
  assert.equal(guessRoomType('Rum 6', ['shower']).type, 'bathroom');
  assert.equal(guessRoomType('Rum 8', ['kitchen', 'kitchen', 'kitchen']).type, 'kitchen');
});

const square = { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] };
const room = (name: string, metadata: Record<string, unknown> = {}): FloorMapShape => ({ id: name, type: 'room', name, coordinates: square, metadata });
const object = (unifiedObjectId: string, x: number, y: number): FloorMapShape => ({
  id: `${unifiedObjectId}-${x}`,
  type: 'freehand',
  coordinates: { points: [] },
  metadata: { isUnifiedObject: true, unifiedObjectId, placementX: x, placementY: y },
});

test('fixtures count only when they stand in the room', () => {
  assert.equal(roomTypeOf(room('Rum 3'), [object('plumbing_toilet', 50, 50)]).type, 'wc');
  assert.equal(roomTypeOf(room('Rum 3'), [object('plumbing_toilet', 500, 50)]).type, 'other');
  assert.equal(roomTypeOf(room('Rum 3', { importId: 'i' }), [object('plumbing_toilet', 500, 50)]).type, 'bedroom');
  assert.equal(roomTypeOf(room('Rum 3', { importId: 'i', importUnnamed: true })).type, 'other');
  assert.equal(roomTypeOf(room('Rum 3'), [object('plumbing_bathtub', 20, 20), object('plumbing_toilet', 50, 50)]).type, 'bathroom');
});

test('a chosen type wins over name and fixtures, and an old import flag still means balcony', () => {
  assert.deepEqual(roomTypeOf(room('Badrum', { roomType: 'laundry' })), { type: 'laundry', from: 'chosen' });
  assert.deepEqual(roomTypeOf(room('Rum 4', { outdoor: true })), { type: 'balcony', from: 'chosen' });
  assert.deepEqual(roomTypeOf(room('Rum 4', { roomType: 'nonsense' })), { type: 'other', from: 'none' });
});

test('a rename keeps the type unless the new name tells another (fynd 3b)', () => {
  // "Kök" renamed to something that says nothing stays a kitchen, now stored.
  assert.equal(roomTypeAfterRename(room('Kök'), 'Rum 2'), 'kitchen');
  // A new name that tells a type decides again.
  assert.equal(roomTypeAfterRename(room('Kök', { roomType: 'laundry' }), 'Badrum'), undefined);
  // A chosen type is kept, also a balcony from the old import flag.
  assert.equal(roomTypeAfterRename(room('Rum 4', { roomType: 'storage' }), 'Ateljé'), 'storage');
  assert.equal(roomTypeAfterRename(room('Rum 4', { outdoor: true }), 'Uteplats norr'), undefined);
  assert.equal(roomTypeAfterRename(room('Rum 4', { outdoor: true }), 'Norr'), 'balcony');
  // Nothing known: nothing stored.
  assert.equal(roomTypeAfterRename(room('Rum 1'), 'Ateljé'), undefined);
});
