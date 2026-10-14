/**
 * The demo drawing copied into the visitor's own project: every shape gets a
 * new id (the demo's rows keep theirs), references between shapes follow,
 * and links to the demo's room rows are dropped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyShapesForNewPlan } from '@/services/demoDrawingCopy';
import type { FloorMapShape } from '@/components/floormap/types';

const WALL = '11111111-1111-4111-8111-111111111111';
const DOOR = '22222222-2222-4222-8222-222222222222';
const ROOM = '33333333-3333-4333-8333-333333333333';
const DEMO_ROOM_ROW = '44444444-4444-4444-8444-444444444444';

const shapes = [
  { id: WALL, type: 'wall', planId: 'demo', coordinates: { x1: 0, y1: 0, x2: 100, y2: 0 } },
  { id: DOOR, type: 'opening', planId: 'demo', parentWallId: WALL, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 } },
  { id: ROOM, type: 'room', planId: 'demo', roomId: DEMO_ROOM_ROW, coordinates: { points: [] } },
] as unknown as FloorMapShape[];

test('every shape gets a new id and the new plan', () => {
  const copy = copyShapesForNewPlan(shapes, 'mine');
  for (const s of copy) {
    assert.ok(![WALL, DOOR, ROOM].includes(s.id), `kept ${s.id}`);
    assert.equal(s.planId, 'mine');
  }
  assert.equal(new Set(copy.map((s) => s.id)).size, 3);
});

test('the door still hangs on the copied wall', () => {
  const [wall, door] = copyShapesForNewPlan(shapes, 'mine');
  assert.equal(door.parentWallId, wall.id);
});

test('links to the demo’s room rows are dropped', () => {
  const room = copyShapesForNewPlan(shapes, 'mine')[2];
  assert.equal(room.roomId, undefined);
  assert.ok(!JSON.stringify(room).includes(DEMO_ROOM_ROW));
});
