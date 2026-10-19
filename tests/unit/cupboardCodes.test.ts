/**
 * A cupboard's code on a Swedish plan (fixtures.ts): the box with SK in it is the pantry, ST the
 * broom cupboard, L the linen cupboard; KS is a fridge, not a cupboard.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFixture } from '@/lib/vectorPlan/fixtures';

const box = { w: 600, h: 600, againstWall: true };

test('a box with a cupboard code is that cupboard, in the kitchen or the hall', () => {
  assert.equal(classifyFixture(box, 'Kök', { text: ['SK'] }).objectId, 'pantry_cabinet');
  assert.equal(classifyFixture(box, 'Kök', { text: ['ST'] }).objectId, 'cleaning_cupboard');
  assert.equal(classifyFixture(box, 'Hall', { text: ['L'] }).objectId, 'linen_cupboard');
  assert.equal(classifyFixture({ w: 600, h: 1200, againstWall: true }, 'Sovrum', { text: ['G'] }).objectId, 'furniture_wardrobe');
});

test('KS is a fridge', () => {
  const c = classifyFixture(box, 'Kök', { text: ['KS'] });
  assert.equal(c.kind, 'appliance');
  assert.equal(c.objectId, 'refrigerator');
});

test('a word that only contains a code is not one', () => {
  assert.notEqual(classifyFixture(box, 'Kök', { text: ['SKÅP 3'] }).objectId, 'pantry_cabinet');
});
