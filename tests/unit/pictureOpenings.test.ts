/**
 * Which doors a picture gets and which nameless areas stay rooms (BACKLOG
 * picture-import-held-out-scoreboard-2026-10-19, beslut A och C 20 okt).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseDoors, reachedRooms } from '@/lib/rasterPlan/snapOpenings';

const box = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];
const door = (x: number, y: number) => ({ x1: x - 450, y1: y, x2: x + 450, y2: y, thicknessMm: 100 });

test('the model\'s doors are used from three raw boxes, the geometry\'s below', () => {
  const geometry = [{ x1: 0, y1: 0, x2: 900, y2: 0 }];
  const model = [door(5000, 0), door(8000, 0), door(11000, 0)];
  assert.equal(chooseDoors(2, model, geometry, []).fromModel, false);
  const chosen = chooseDoors(3, model, geometry, []);
  assert.equal(chosen.fromModel, true);
  assert.equal(chosen.doors.length, 3);
});

test('with the model\'s doors only a passage wider than a door stays, and none on a model door', () => {
  const narrow = { x1: 20000, y1: 0, x2: 20800, y2: 0 };
  const wide = { x1: 30000, y1: 0, x2: 32000, y2: 0 };
  const onDoor = { x1: 4000, y1: 0, x2: 6000, y2: 0 };
  const { passages } = chooseDoors(3, [door(5000, 0), door(8000, 0), door(11000, 0)], [], [narrow, wide, onDoor]);
  assert.deepEqual(passages, [wide]);
});

test('a nameless area no opening leads into is no room; a named room always stays', () => {
  const rooms = [
    { unnamed: false, points: box(0, 0, 4000, 4000) },
    { unnamed: true, points: box(4000, 0, 8000, 4000) },
    { unnamed: true, points: box(20000, 0, 24000, 4000) },
  ];
  // A door in the wall between the room and the hall at x = 4000.
  assert.deepEqual(reachedRooms(rooms, [{ x1: 4000, y1: 1500, x2: 4000, y2: 2400 }]), [true, true, false]);
});
