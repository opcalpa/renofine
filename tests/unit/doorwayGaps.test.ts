/**
 * Which gaps a hand-drawn wall leaves are openings between rooms (room-boundaries-and-free-rooms, beslut 2, 20 okt):
 * up to 1 200 mm always, up to 2 000 mm in a long enough wall line, never a slip of the hand or an open plan.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { doorwayGaps } from '@/components/floormap/editor/geometry/doorwayGaps';
import type { FloorMapShape } from '@/components/floormap/types';

useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 1 } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', thicknessMM: 100, coordinates: { x1, y1, x2, y2 } }) as FloorMapShape;

test('a wall stopping 900 mm from the far wall\'s face leaves a doorway, ending on its centre line', () => {
  const far = wall('far', 0, 3000, 5000, 3000);
  const drawn = wall('d', 2000, 0, 2000, 2050);
  const gaps = doorwayGaps([drawn], [far, drawn]);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].widthMm, 900);
  assert.deepEqual(gaps[0].to, { x: 2000, y: 3000 });
});

test('a broken wall line: the gap between the two ends', () => {
  const left = wall('l', 0, 0, 2000, 0);
  const drawn = wall('d', 2900, 0, 6000, 0);
  assert.deepEqual(doorwayGaps([drawn], [left, drawn]).map((g) => g.widthMm), [900]);
});

test('1 500 mm is an opening in a long wall line, the end of a wall in a short one', () => {
  const far = wall('far', 0, 6000, 5000, 6000);
  assert.equal(doorwayGaps([wall('d', 2000, 0, 2000, 4450)], [far, wall('d', 2000, 0, 2000, 4450)]).length, 1);
  const shortFar = wall('far', 0, 2000, 5000, 2000);
  assert.equal(doorwayGaps([wall('d', 2000, 0, 2000, 450)], [shortFar, wall('d', 2000, 0, 2000, 450)]).length, 0);
});

test('a slip of the hand and an open plan are no doorways', () => {
  const far = wall('far', 0, 3000, 5000, 3000);
  assert.equal(doorwayGaps([wall('d', 2000, 0, 2000, 2750)], [far, wall('d', 2000, 0, 2000, 2750)]).length, 0);
  assert.equal(doorwayGaps([wall('d', 2000, 0, 2000, 500)], [far, wall('d', 2000, 0, 2000, 500)]).length, 0);
});
