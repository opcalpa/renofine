/**
 * demo-saves-hit-rls-2026-10-21: the demo planner writes nothing to the project's
 * tables; a signed-in project's planner writes as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setPlannerHome } from '@/components/floormap/editor/sync/plannerHomeEvents';
import { writesToProject } from '@/components/floormap/editor/sync/projectWrites';

test('the demo writes nothing, a project writes', () => {
  setPlannerHome(true);
  assert.equal(writesToProject(), false);
  setPlannerHome(false);
  assert.equal(writesToProject(), true);
});
