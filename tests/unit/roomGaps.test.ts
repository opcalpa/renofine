/**
 * Why a room does not follow its walls: the gap in the loop around it, and the
 * change that closes it when it is a drawing slip (≤ 150 mm).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { roomGap } from '@/components/floormap/editor/geometry/roomGaps';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = (metadata: Record<string, unknown> = {}) =>
  ({
    id: 'r', type: 'room', planId: 'p', roomId: 'row', metadata,
    coordinates: { points: [{ x: 50 * K, y: 50 * K }, { x: 2950 * K, y: 50 * K }, { x: 2950 * K, y: 1950 * K }, { x: 50 * K, y: 1950 * K }] },
  }) as unknown as FloorMapShape;
// A 3 × 2 m loop whose last wall stops `gap` mm short of the first wall's start.
const loop = (gap: number) => [
  wall('top', 0, 0, 3000, 0),
  wall('right', 3000, 0, 3000, 2000),
  wall('bottom', 3000, 2000, 0, 2000),
  wall('left', 0, 2000, 0, gap),
];

test('a 100 mm slip is the gap, and closing it joins the two ends', () => {
  const shapes = [...loop(100), room()];
  const gap = roomGap(shapes[4], shapes, 'p');
  assert.ok(gap);
  assert.equal(gap.mm, 100);
  // The left wall (which the gap continues) grows to the corner; the top wall stays straight.
  assert.equal(gap.close?.length, 1);
  assert.equal(gap.close![0].id, 'left');
  assert.deepEqual(gap.close![0].updates.coordinates, { x1: 0, y1: 2000 * K, x2: 0, y2: 0 });
});

test('a gap wider than a slip is shown, not closed', () => {
  const shapes = [...loop(900), room()];
  const gap = roomGap(shapes[4], shapes, 'p');
  assert.ok(gap);
  assert.equal(gap.mm, 900);
  assert.equal(gap.close, null);
});

test('a room bound to its walls, or a closed loop, has no gap', () => {
  const shapes = [...loop(100), room({ boundToWalls: true })];
  assert.equal(roomGap(shapes[4], shapes, 'p'), null);
  const closed = [...loop(0), room()];
  assert.equal(roomGap(closed[4], closed, 'p'), null);
});

test('an end stopping 315 mm short of a wall grows straight on to it', () => {
  const shapes = [
    wall('top', -1000, 0, 3000, 0),
    wall('right', 3000, 0, 3000, 2000),
    wall('bottom', 3000, 2000, 0, 2000),
    wall('left', 0, 2000, 0, 315),
    room(),
  ];
  const gap = roomGap(shapes[4], shapes, 'p');
  assert.ok(gap);
  assert.equal(gap.mm, 315);
  assert.equal(gap.kind, 'extend');
  assert.deepEqual(gap.close![0].updates.coordinates, { x1: 0, y1: 2000 * K, x2: 0, y2: 0 });
});
