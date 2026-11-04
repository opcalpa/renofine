/**
 * F406 (beslut 27 okt): the wall panel wrote the centre line with no word, the plan the inside.
 * A wall's length is the inside on the side you see it from, and every other figure says what it is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallLengthReadout } from '@/components/floormap/editor/geometry/wallLengthReadout';
import type { FloorMapShape } from '@/components/floormap/types';

// World units: 1 = 10 mm. A room 2 400 × 3 100 inside, 150 mm walls, centre lines 2 550 × 3 250.
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', thicknessMM: 150, coordinates: { x1, y1, x2, y2 } }) as unknown as FloorMapShape;
const room = (id: string, name: string, pts: [number, number][]) =>
  ({ id, type: 'room', name, coordinates: { points: pts.map(([x, y]) => ({ x, y })) } }) as unknown as FloorMapShape;
const walls = [wall('top', 0, 0, 255, 0), wall('right', 255, 0, 255, 325), wall('bottom', 255, 325, 0, 325), wall('left', 0, 325, 0, 0)];
const kitchen = room('k', 'Kök', [[7.5, 7.5], [247.5, 7.5], [247.5, 317.5], [7.5, 317.5]]);

test('a wall with a room on one side reads its inside, named after the room', () => {
  const r = wallLengthReadout([...walls, kitchen], walls[0], 'inside');
  assert.deepEqual(r, { kind: 'inside', mm: 2400, room: 'Kök' });
});

test('set to the centre line, the panel says centre line', () => {
  assert.deepEqual(wallLengthReadout([...walls, kitchen], walls[0], 'centre'), { kind: 'centre', mm: 2550 });
});

test('a free wall with no room beside it reads its centre line, and says so', () => {
  assert.deepEqual(wallLengthReadout(walls, walls[0], 'inside'), { kind: 'centre', mm: 2550 });
});

test('a wall between two rooms that read differently names both, the reader\'s room first', () => {
  // A hall above the kitchen, wider: the top wall is the kitchen's 2 400 and longer seen from the hall.
  const hallWalls = [wall('h-top', -100, -200, 355, -200), wall('h-left', -100, -200, -100, 0), wall('h-right', 355, -200, 355, 0), wall('h-bot-l', -100, 0, 0, 0), wall('h-bot-r', 255, 0, 355, 0)];
  const hall = room('h', 'Hall', [[-92.5, -192.5], [347.5, -192.5], [347.5, -7.5], [-92.5, -7.5]]);
  const shapes = [...walls, ...hallWalls, kitchen, hall];
  const r = wallLengthReadout(shapes, walls[0], 'inside', 'h');
  assert.equal(r?.kind, 'twoRooms');
  if (r?.kind !== 'twoRooms') return;
  assert.equal(r.sides[0].room, 'Hall');
  assert.equal(r.sides[1].room, 'Kök');
  assert.equal(r.sides[1].mm, 2400);
  assert.notEqual(r.sides[0].mm, 2400);
});

// Beslut 4 nov § 3: a wall along Kök, Hall and Vardagsrum read "7 500 mm invändigt mot Kök" (three samples).
const long = wall('long', 0, 0, 0, 700);
const along = [
  room('a', 'Kök', [[7.5, 7.5], [247.5, 7.5], [247.5, 192.5], [7.5, 192.5]]),
  room('b', 'Hall', [[7.5, 207.5], [247.5, 207.5], [247.5, 302.5], [7.5, 302.5]]),
  room('c', 'Vardagsrum', [[7.5, 317.5], [247.5, 317.5], [247.5, 692.5], [7.5, 692.5]]),
];

test('a face along several rooms reads the whole inside and names none of them', () => {
  const r = wallLengthReadout([long, ...along], long, 'inside');
  assert.equal(r?.kind, 'inside');
  if (r?.kind !== 'inside') return;
  assert.equal(r.room, null);
});

test('standing in one of those rooms, the wall reads that room\'s part and the whole', () => {
  const r = wallLengthReadout([long, ...along], long, 'inside', 'b');
  assert.equal(r?.kind, 'part');
  if (r?.kind !== 'part') return;
  assert.equal(r.room, 'Hall');
  assert.equal(r.mm, 950);
  assert.ok(r.whole > r.mm);
});

test('the room a face is read toward is the longest part, not a sample', () => {
  const r = wallLengthReadout([long, ...along], long, 'inside', 'c');
  assert.equal(r?.kind, 'part');
  if (r?.kind !== 'part') return;
  assert.equal(r.room, 'Vardagsrum');
  assert.equal(r.mm, 3750);
});
