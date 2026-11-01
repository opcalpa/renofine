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

test('after Rätta the long outer wall reads a figure per room, on the rooms\' side (blind designer 31 okt)', () => {
  // One wall 9 140 long, two partitions ending against its middle from below: three rooms.
  const walls = [wall('outer', 0, 0, 9140, 0), wall('p1', 3500, 0, 3500, 4000), wall('p2', 6500, 0, 6500, 4000)];
  const all = dimensionRuns([walls[0]], walls);
  // The outside keeps its whole length, written only if a room lies there.
  assert.deepEqual(all.filter((r) => r.onlyBesideRoom).map((r) => [r.face, Math.round(r.b.x - r.a.x)]), [['back', 9140]]);
  const runs = all.filter((r) => !r.onlyBesideRoom);
  assert.equal(runs.length, 3);
  assert.deepEqual(runs.map((r) => Math.round(r.b.x - r.a.x)), [3500, 3000, 2640]);
  // y down: the partitions stand at +y, which is the normal (-uy, ux) = (0, 1) of a → b: front.
  assert.ok(runs.every((r) => r.face === 'front'));
});

test('walls ending against both sides: each side reads its own rooms', () => {
  const walls = [wall('mid', 0, 0, 9000, 0), wall('up', 3000, 0, 3000, -3000), wall('down', 6000, 0, 6000, 3000)];
  const runs = dimensionRuns([walls[0]], walls);
  const len = (face: string) => runs.filter((r) => r.face === face).map((r) => Math.round(r.b.x - r.a.x));
  assert.deepEqual(len('back'), [3000, 6000]);
  assert.deepEqual(len('front'), [6000, 3000]);
});
