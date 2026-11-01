/**
 * A room's size typed the Swedish way (blind review 1 nov: "2,4" became 24 mm and the bathroom 0,000004 m²).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typedLengthMm } from '@/components/project/overview/GuestPlanningSection';

test('metres with a comma or a point, millimetres when the figure is large', () => {
  assert.equal(typedLengthMm('2,4'), 2400);
  assert.equal(typedLengthMm('2.4'), 2400);
  assert.equal(typedLengthMm('1,85'), 1850);
  assert.equal(typedLengthMm('2400'), 2400);
  assert.equal(typedLengthMm(' 2 400 '), 2400);
  assert.equal(typedLengthMm(''), null);
  assert.equal(typedLengthMm('abc'), null);
});
