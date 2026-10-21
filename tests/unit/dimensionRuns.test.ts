/**
 * After "Slå ihop rum" (blind review 20 okt) the outer wall kept two figures, 2 600 and 2 681, where
 * the removed wall used to meet it. Pieces of one straight wall are one length where nothing else
 * meets the joint; a joint with a third wall keeps a figure per piece.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionRuns } from '@/components/floormap/editor/geometry/wallRun';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', coordinates: { x1, y1, x2, y2 } }) as unknown as FloorMapShape;

test('two pieces of a straight wall with a free joint read as one length', () => {
  const walls = [wall('a', 0, 0, 26000, 0), wall('b', 26000, 0, 52810, 0)];
  const runs = dimensionRuns(walls, walls);
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].ids.sort(), ['a', 'b']);
  assert.deepEqual([runs[0].a, runs[0].b], [{ x: 0, y: 0 }, { x: 52810, y: 0 }]);
});

test('a wall meeting the joint keeps a figure per piece', () => {
  const walls = [wall('a', 0, 0, 26000, 0), wall('b', 26000, 0, 52810, 0), wall('t', 26000, 0, 26000, 30000)];
  const runs = dimensionRuns(walls, walls);
  assert.equal(runs.length, 3);
});

test('a corner is two lengths', () => {
  const walls = [wall('a', 0, 0, 26000, 0), wall('b', 26000, 0, 26000, 20000)];
  assert.equal(dimensionRuns(walls, walls).length, 2);
});
