/**
 * A rug (Carl 30 nov: "inga mattor?!"): found by searching, Kantig or Rund like a table, flat on the floor in 3D,
 * and never in the way of a copied chair (it may stand on the rug).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureSolids, furniturePlan } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { RUG } from '@/components/floormap/objectLibrary/definitions/furniture';

test('a rug is in the library with its own words', () => {
  assert.equal(RUG.grammar?.kind, 'rug');
  for (const word of ['matta', 'mattor', 'rug', 'rund matta']) assert.ok(RUG.tags?.includes(word), word);
});

test('Kantig: an outline with a border inside it', () => {
  const [outer, border] = furniturePlan({ kind: 'rug' }, { w: 2400, d: 1700 });
  assert.equal(outer.t, 'rect');
  assert.equal(border.t, 'rect');
  assert.equal(border.line, 'hair');
});

test('Rund: an ellipse in an ellipse that fills the size', () => {
  const [outer, inner] = furniturePlan({ kind: 'rug' }, { w: 2000, d: 2000 }, true);
  assert.deepEqual(outer, { t: 'ellipse', x: 1000, y: 1000, rx: 1000, ry: 1000, line: 'outline', fill: 'paper' });
  assert.equal(inner.t, 'ellipse');
});

test('in 3D a rug is one flat piece on the floor', () => {
  const s = furnitureSolids({ kind: 'rug' }, { w: 2400, d: 1700, h: 10 })!;
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].z, s[0].h], [0, 10]);
  assert.equal(furnitureSolids({ kind: 'rug' }, { w: 2000, d: 2000, h: 10 }, true)![0].round, true);
});
