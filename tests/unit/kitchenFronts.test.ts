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
