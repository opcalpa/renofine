/**
 * The 3D worktop sits over the same run as the wall view's: one slab per run
 * of base units against a wall, its back at the units' backs, the front
 * overhang out past the fronts, the end overhangs on the side you see them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneWorktops } from '@/components/floormap/3d/utils/sceneWorktops';
import type { SceneObject } from '@/components/floormap/3d/utils/sceneObjects';

const unit = (id: string, centerX: number, centerY: number, extra: Partial<SceneObject> = {}): SceneObject => ({
  id, centerX, centerY, width: 600, depth: 600, height: 870, bottom: 0, rotationDeg: 0,
  color: null, surface: 'tone', footprint: null, spec: { kind: 'cabinet' }, wallId: 'w', ...extra,
});

test('three units in a row against one wall: one slab over all of them, fronts facing +y', () => {
  const [w, ...rest] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300), unit('c', 1500, 300)]);
  assert.equal(rest.length, 0);
  assert.deepEqual(w.ids, ['a', 'b', 'c']);
  assert.equal(Math.round(w.length), 1800);
  assert.equal(w.depth, 620);
  assert.equal(Math.round(w.centerX), 900);
  // Back at y = 0 (the units' backs), 620 deep → centre at 310.
  assert.equal(Math.round(w.centerY), 310);
  assert.equal(w.bottom, 870);
});

test('end overhangs: left is the low end as you face the fronts', () => {
  const [w] = sceneWorktops([unit('a', 300, 300, { worktop: { overhangLeftMM: 100 } }), unit('b', 900, 300)]);
  assert.equal(Math.round(w.length), 1300);
  assert.equal(Math.round(w.centerX), 550);
});

test('turned 180°: the run faces −y and its front overhang goes that way', () => {
  const [w] = sceneWorktops([unit('a', 300, 0, { rotationDeg: 180 }), unit('b', 900, 0, { rotationDeg: 180 })]);
  // Backs at y = 300, depth 620 out towards −y → centre at 300 − 310.
  assert.equal(Math.round(w.centerY), -10);
});

test('different walls never share a slab; wall cabinets get none', () => {
  const ws = sceneWorktops([
    unit('a', 300, 300),
    unit('b', 900, 300, { wallId: 'other' }),
    unit('up', 300, 300, { bottom: 1400, height: 700 }),
  ]);
  assert.deepEqual(ws.map((w) => w.ids), [['a'], ['b']]);
});

test('the joints between units, from the slab centre, for the dashed lines in plan', () => {
  const [w] = sceneWorktops([unit('a', 300, 300), unit('b', 900, 300), unit('c', 1500, 300)]);
  assert.deepEqual(w.joints.map(Math.round), [-300, 300]);
  assert.equal(w.unitsDepth, 600);
});
