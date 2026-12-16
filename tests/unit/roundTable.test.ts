/**
 * Form Rund on a table (library-shape-variants-2026-11-30): an oval in the plan that fills the size, a round top in
 * 3D on four legs inside the rim. Ben (Carl 16 dec: Fyra ben · Två pelare · En pelare) is a pick, never the size: a small round table keeps its
 * four legs until another base is chosen. Kantig stays the table it was.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureElevation, furnitureSolids, furniturePlan } from '@/components/floormap/objectLibrary/grammar/furnitureRules';

test('Rund draws an oval in the plan that fills the size', () => {
  const prims = furniturePlan({ kind: 'table' }, { w: 1400, d: 900 }, true);
  assert.equal(prims.length, 1);
  assert.deepEqual(prims[0], { t: 'ellipse', x: 700, y: 450, rx: 700, ry: 450, line: 'outline', fill: 'paper' });
});

test('a round dining table: a round top, four legs inside the rim', () => {
  const s = furnitureSolids({ kind: 'table' }, { w: 1200, d: 1200, h: 740 }, true)!;
  assert.equal(s.length, 5);
  assert.equal(s[0].round, true);
  for (const leg of s.slice(1)) {
    assert.ok(Math.hypot(leg.x + leg.w / 2 - 600, leg.y + leg.d / 2 - 600) < 600 - leg.w);
    assert.equal(leg.z, 0);
  }
});

test('a small round table keeps four legs: the common table is the default', () => {
  const s = furnitureSolids({ kind: 'table' }, { w: 700, d: 700, h: 450 }, true)!;
  assert.equal(s.length, 5);
});

test('En pelare: one round post and a round foot, under a round top or a square one', () => {
  for (const round of [true, false]) {
    const s = furnitureSolids({ kind: 'table' }, { w: 850, d: 850, h: 450 }, round, undefined, 'pedestal')!;
    assert.equal(s.length, 3);
    assert.equal(!!s[0].round, round);
    assert.ok(s.slice(1).every((b) => b.round && Math.abs(b.x + b.w / 2 - 425) < 1));
  }
});

test('the wall view draws the same base as 3D', () => {
  const legs = furnitureElevation({ kind: 'table' }, { w: 850, d: 450 }, undefined, true);
  const pedestal = furnitureElevation({ kind: 'table' }, { w: 850, d: 450 }, undefined, true, undefined, 0, undefined, 'pedestal');
  assert.equal(legs.length, 3);
  assert.equal(pedestal.length, 3);
  assert.notDeepEqual(legs, pedestal);
});

test('Två pelare: a post in from each end, the corners free', () => {
  const s = furnitureSolids({ kind: 'table' }, { w: 1800, d: 900, h: 740 }, false, undefined, 'twin')!;
  assert.equal(s.length, 5);
  const posts = s.slice(1).filter((b) => b.z > 0);
  assert.equal(posts.length, 2);
  for (const p of posts) assert.ok(p.x > 200 && p.x + p.w < 1600 && Math.abs(p.y + p.d / 2 - 450) < 1);
  assert.ok(s.slice(1).every((b) => b.y > 100 && b.y + b.d < 800));
});

test('Kantig stays the table it was', () => {
  assert.ok(!furnitureSolids({ kind: 'table' }, { w: 1400, d: 900, h: 740 })!.some((b) => b.round));
});
