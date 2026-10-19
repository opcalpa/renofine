/**
 * guest-can-draw: the demo planner's visitor events go once per visit, and
 * never outside the demo.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeEvent, setPlannerHome } from '@/components/floormap/editor/sync/plannerHomeEvents';

test('outside the demo nothing is sent', () => {
  setPlannerHome(false);
  assert.equal(homeEvent('started'), false);
});

test('in the demo each event goes once per visit', () => {
  setPlannerHome(true);
  assert.equal(homeEvent('opened_3d'), true);
  assert.equal(homeEvent('opened_3d'), false);
  assert.equal(homeEvent('imported_own', { via: 'button' }), true);
  setPlannerHome(false);
});
