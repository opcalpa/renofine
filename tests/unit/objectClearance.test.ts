/**
 * 3D moves (object-move-too-easy-3d-2026-11-26): a box dropped inside another slides out to the nearest free place
 * edge to edge, a shelf over the bed is no clash, and the arrows follow the camera.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearShift, type ClearBox } from '@/components/floormap/editor/objects/objectClearance';
import { arrowDirection, nudgeStepMM } from '@/components/floormap/3d/utils/nudge3d';

const box = (minX: number, minY: number, maxX: number, maxY: number, bottom = 0, top = 500): ClearBox => ({ minX, minY, maxX, maxY, bottom, top });

test('clear already: no shift', () => {
  assert.deepEqual(clearShift(box(0, 0, 10, 10), [box(20, 0, 30, 10)]), { dx: 0, dy: 0 });
});

test('a cupboard dropped into the bed slides out the nearest way, edge to edge', () => {
  const bed = box(0, 0, 160, 200);
  const s = clearShift(box(150, 50, 180, 80), [bed]);
  assert.deepEqual(s, { dx: 10, dy: 0 });
});

test('a shelf over the bed is no clash, and touching is not either', () => {
  const bed = box(0, 0, 160, 200, 0, 550);
  assert.deepEqual(clearShift(box(10, 0, 90, 30, 1200, 1230), [bed]), { dx: 0, dy: 0 });
  assert.deepEqual(clearShift(box(160, 0, 200, 40), [bed]), { dx: 0, dy: 0 });
});

test('between two, it finds the side that is free of both', () => {
  const left = box(0, 0, 50, 50);
  const right = box(60, 0, 110, 50);
  const s = clearShift(box(45, 10, 65, 30), [left, right]);
  const moved = box(45 + s.dx, 10 + s.dy, 65 + s.dx, 30 + s.dy);
  for (const o of [left, right]) {
    const overlap = Math.min(moved.maxX, o.maxX) - Math.max(moved.minX, o.minX) > 0.01 && Math.min(moved.maxY, o.maxY) - Math.max(moved.minY, o.minY) > 0.01;
    assert.equal(overlap, false);
  }
});

test('arrows follow the camera: looking along +x, → moves along +y on the plan', () => {
  assert.deepEqual(arrowDirection('ArrowUp', { x: 1, z: 0.2 }), { x: 1, y: 0 });
  assert.deepEqual(arrowDirection('ArrowRight', { x: 1, z: 0.2 }), { x: 0, y: 1 });
  assert.deepEqual(arrowDirection('ArrowRight', { x: 0, z: -1 }), { x: 1, y: 0 });
  assert.equal(arrowDirection('a', { x: 1, z: 0 }), null);
});

test('steps: 10 mm, Shift 100, Alt 1', () => {
  assert.equal(nudgeStepMM({ altKey: false, shiftKey: false }), 10);
  assert.equal(nudgeStepMM({ altKey: false, shiftKey: true }), 100);
  assert.equal(nudgeStepMM({ altKey: true, shiftKey: true }), 1);
});

import { landBottom } from '@/components/floormap/editor/objects/objectClearance';

test('the lift lands: a seat lifted near the feet' + "'" + ' tops sits on them, and up against the underside of a shelf', () => {
  const feet = box(0, 0, 100, 40, 0, 400);
  const seat = box(0, 0, 100, 40);
  assert.equal(landBottom(430, 18, seat, [feet]), 400);
  assert.equal(landBottom(372, 18, seat, [feet]), 400);
  // Far from it: no landing.
  assert.equal(landBottom(600, 18, seat, [feet]), 600);
  const shelf = box(0, 0, 100, 40, 1200, 1218);
  assert.equal(landBottom(1150, 40, seat, [shelf]), 1160);
  // Beside it on the plan, nothing to land on.
  assert.equal(landBottom(430, 18, box(200, 0, 300, 40), [feet]), 430);
});

test('pushed against another it stops at the face, never through to the far side (Carl 1 dec)', () => {
  const cupboard = box(0, 0, 60, 60);
  // A board 2 wide driven from the right 40 into the cupboard: without the way back the far side is nearer.
  const board = box(18, 0, 20, 60);
  assert.deepEqual(clearShift(board, [cupboard]), { dx: -20, dy: 0 });
  assert.deepEqual(clearShift(board, [cupboard], { dx: 41, dy: 0 }), { dx: 42, dy: 0 });
});

import { stopVertical } from '@/components/floormap/editor/objects/objectClearance';

test('the lift stops under a shelf and on a top, never through (Carl 1 dec: "upp och ned")', () => {
  const shelf = box(0, 0, 100, 40, 1200, 1218);
  const seat = box(0, 0, 100, 40);
  // From 400 up to 1500 with a 300 high box: held with its top under the shelf.
  assert.equal(stopVertical(400, 1500, 300, seat, [shelf]), 900);
  // From above the shelf down to the floor: held on its top.
  assert.equal(stopVertical(1400, 0, 300, seat, [shelf]), 1218);
  // Beside it on the plan: free.
  assert.equal(stopVertical(400, 1500, 300, box(200, 0, 300, 40), [shelf]), 1500);
});

test('a shelf lifted out over its gables comes down again: a sliver of overlap under a millimetre is a touch', async () => {
  const { useFloorMapStore } = await import('@/components/floormap/store');
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  // Gables 0–1.8 and 73.8–75.6 (plan units, 0.1 per mm); the shelf reaches 0.05 (half a mm) into each.
  const gables: ClearBox[] = [
    { minX: 0, maxX: 1.8, minY: 0, maxY: 25.8, bottom: 0, top: 900 },
    { minX: 73.8, maxX: 75.6, minY: 0, maxY: 25.8, bottom: 0, top: 900 },
  ];
  const shelf: ClearBox = { minX: 1.75, maxX: 73.85, minY: 0, maxY: 25.8, bottom: 900, top: 920 };
  assert.equal(stopVertical(900, 400, 20, shelf, gables), 400);
  // A real overlap (a top laid over the gables) still lands on them.
  assert.equal(stopVertical(900, 400, 20, { ...shelf, minX: 0, maxX: 75.6 }, gables), 900);
});

import { restOnTop } from '@/components/floormap/editor/objects/objectClearance';

test('a board pushed along the wall over the base units rests on the highest top, not inside (Carl 6 dec)', () => {
  // Carl's kitchen: units 80 + 800 and 80 + 820, the board 870–890 over both.
  const units = [box(0, 0, 600, 600, 80, 880), box(600, 0, 1200, 600, 80, 900)];
  assert.equal(restOnTop(box(100, 0, 1100, 600, 870, 890), units), 900);
});

test('clear of everything, or sunk deep (a shelf in a cabinet), it stays', () => {
  const unit = box(0, 0, 600, 600, 80, 880);
  assert.equal(restOnTop(box(0, 0, 600, 600, 880, 900), [unit]), 880);
  assert.equal(restOnTop(box(0, 0, 600, 600, 400, 418), [unit]), 400);
});
