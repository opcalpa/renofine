/**
 * "Välj hela väggen": the pieces a straight wall was split into at T-junctions
 * are found as one run; a corner or a thinner wall ends the run.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { straightRun } from '@/components/floormap/editor/geometry/wallRun';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, t = 120): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1, y1, x2, y2 }, thicknessMM: t }) as FloorMapShape;

test('three collinear pieces of one wall are one run; the T-stub and the corner are not', () => {
  const shapes = [
    wall('a', 0, 0, 100, 0),
    wall('b', 100, 0, 250, 0),
    wall('c', 250, 0, 400, 0),
    wall('stub', 100, 0, 100, 80),
    wall('corner', 400, 0, 400, 300),
  ];
  assert.deepEqual(straightRun(shapes[1], shapes).sort(), ['a', 'b', 'c']);
});

test('a thinner wall carrying on in line is a different wall', () => {
  const shapes = [wall('a', 0, 0, 100, 0, 300), wall('b', 100, 0, 200, 0, 70)];
  assert.deepEqual(straightRun(shapes[0], shapes), ['a']);
});
