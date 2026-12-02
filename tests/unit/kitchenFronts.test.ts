/**
 * "Samma kulör" in a kitchen reaches every front (Carl 1 dec: "ändra på alla skåp och fronter i hela köket ... front
 * lucka på diskmaskin, kyl och frys"), not only the units of the same kind.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wearsKitchenFront } from '@/components/floormap/utils/siblings';
import type { FloorMapShape } from '@/components/floormap/types';

const unit = (unifiedObjectId: string, metadata: Record<string, unknown> = {}): FloorMapShape =>
  ({ id: unifiedObjectId, type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId, ...metadata } }) as unknown as FloorMapShape;

test('kitchen fronts: cabinets high and low, a panelled dishwasher, an integrated fridge; not a free-standing fridge or an oven', () => {
  for (const id of ['base_cabinet', 'wall_cabinet', 'tall_cabinet', 'dishwasher']) assert.equal(wearsKitchenFront(unit(id)), true, id);
  assert.equal(wearsKitchenFront(unit('fridge_freezer', { integrated: true })), true);
  assert.equal(wearsKitchenFront(unit('fridge_freezer', { integrated: false })), false);
  assert.equal(wearsKitchenFront(unit('oven')), false);
});

// Carl 1 dec: the fronts that take the kitchen's colour must show it in 3D too. 3D paints the wall view's front
// (frontTexture: base = the object's tint, a 'tone' fill = the tint), so no prim may cover the face in a fixed colour.
test('kitchen fronts in 3D: the picked colour is the face, never covered by a fixed fill', async () => {
  const { objectTint, objectGrammarContext, getObjectDef } = await import('@/components/floormap/editor/objects/objectModel');
  const { elevationPrims } = await import('@/components/floormap/objectLibrary/grammar/rules');
  const { fillColor } = await import('@/components/floormap/objectLibrary/grammar/toSymbol');
  const green = '#2f4f3a';
  const cases: [string, Record<string, unknown>][] = [
    ['base_cabinet', {}],
    ['wall_cabinet', { elevationBottom: 1400 }],
    ['dishwasher', {}],
    ['fridge_freezer', { integrated: true }],
  ];
  for (const [id, meta] of cases) {
    const shape = { ...unit(id, meta), color: green } as FloorMapShape;
    assert.equal(objectTint(shape), green, `${id}: 3D tint`);
    const spec = getObjectDef(shape)?.grammar;
    assert.ok(spec, id);
    const def = getObjectDef(shape)!;
    const w = def.dimensions.width;
    const h = def.dimensions.height;
    const face = w * h;
    for (const p of elevationPrims(spec!, { w, d: h }, objectGrammarContext(shape))) {
      if (p.t !== 'rect' || !p.fill) continue;
      const fill = fillColor(p.fill, green);
      if (fill === green) continue;
      assert.ok((p.w * p.h) / face < 0.3, `${id}: a ${p.fill} rect covers ${Math.round(((p.w * p.h) / face) * 100)} % of the front`);
    }
  }
});
