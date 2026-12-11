/**
 * Ur annonsen (beslut 11 dec § 2, steg a): the listing's ceiling height, living area and room count, set beside
 * what the import found. Nothing is set here; the check says what Ta med would do and what to ask.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { listingCheck, roomsShort } from '@/components/floormap/import/listingFacts';

const U = 0.1;

function wall(id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100 } as FloorMapShape;
}

function room(id: string, name: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape {
  const points = [
    { x: x1 * U, y: y1 * U },
    { x: x2 * U, y: y1 * U },
    { x: x2 * U, y: y2 * U },
    { x: x1 * U, y: y2 * U },
  ];
  return { id, type: 'room', name, area: ((x2 - x1) * (y2 - y1)) / 1e6, coordinates: { points } } as FloorMapShape;
}

// Sovrum | Vardagsrum | Rum 3 in a row, 4 m deep, a balcony outside.
const shapes: FloorMapShape[] = [
  wall('n', 0, 0, 12000, 0),
  wall('s', 0, 4000, 12000, 4000),
  wall('w', 0, 0, 0, 4000),
  wall('e', 12000, 0, 12000, 4000),
  wall('a', 4000, 0, 4000, 4000),
  wall('b', 8000, 0, 8000, 4000),
  room('sov', 'Sovrum', 0, 0, 4000, 4000),
  room('vard', 'Vardagsrum', 4000, 0, 8000, 4000),
  room('r3', 'Arbetshörna', 8000, 0, 12000, 4000),
  room('balk', 'Balkong', 0, 4000, 3000, 5500),
];

test('the ceiling height goes to every wall around an indoor room, never to the balcony', () => {
  const c = listingCheck(shapes, { areaM2: null, rooms: null, ceilingMm: 2700 }, null);
  assert.equal(c.ceiling?.mm, 2700);
  assert.equal(c.ceiling?.rooms, 3);
  assert.deepEqual([...(c.ceiling?.wallIds ?? [])].sort(), ['a', 'b', 'e', 'n', 's', 'w']);
});

test('a ceiling height no room has (under 1.8 m or over 6 m) is not offered', () => {
  assert.equal(listingCheck(shapes, { areaM2: null, rooms: null, ceilingMm: 270 }, null).ceiling, null);
  assert.equal(listingCheck(shapes, { areaM2: null, rooms: null, ceilingMm: 27000 }, null).ceiling, null);
});

test('the rooms a listing counts are the ones lived and slept in; the others are what may be the missing one', () => {
  const c = listingCheck(shapes, { areaM2: null, rooms: 3, ceilingMm: null }, null);
  assert.deepEqual(c.rooms?.found, ['Sovrum', 'Vardagsrum']);
  assert.deepEqual(c.rooms?.candidates.map((x) => x.name), ['Arbetshörna']);
  assert.equal(roomsShort(c.rooms), true);
  assert.equal(roomsShort(listingCheck(shapes, { areaM2: null, rooms: 2, ceilingMm: null }, null).rooms), false);
});

test('the living area is said beside the floor the rooms cover', () => {
  const c = listingCheck(shapes, { areaM2: 50, rooms: null, ceilingMm: null }, null);
  assert.equal(c.area?.statedM2, 50);
  assert.ok((c.area?.floorM2 ?? 0) > 40);
});

test('nothing stated, nothing to check', () => {
  assert.deepEqual(listingCheck(shapes, { areaM2: null, rooms: null, ceilingMm: null }, null), { ceiling: null, area: null, rooms: null });
});
