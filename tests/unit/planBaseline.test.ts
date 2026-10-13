/**
 * Two tabs on one plan must not erase each other. A save sends only this
 * session's own changes against what it last saw in the database: never
 * deletes a shape it has not seen (the other tab's new door), never rewrites
 * a shape it did not change (the other tab's edit).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDiff, setPlanBaseline, clearPlanBaseline } from '@/components/floormap/utils/planBaseline';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (id: string, x2 = 100): FloorMapShape =>
  ({ id, type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2, y2: 0 }, thicknessMM: 100 }) as FloorMapShape;

test('without a baseline there is no diff (the caller writes the whole plan)', () => {
  clearPlanBaseline('p');
  assert.equal(planDiff('p', [wall('a')]), null);
});

test('nothing changed: nothing is sent', () => {
  setPlanBaseline('p', [wall('a'), wall('b')]);
  assert.deepEqual(planDiff('p', [wall('a'), wall('b')]), { upsert: [], deleteIds: [] });
});

test('a moved wall and a new one are sent, the untouched one is not', () => {
  setPlanBaseline('p', [wall('a'), wall('b')]);
  const diff = planDiff('p', [wall('a', 250), wall('b'), wall('c')])!;
  assert.deepEqual(diff.upsert.map((s) => s.id).sort(), ['a', 'c']);
  assert.deepEqual(diff.deleteIds, []);
});

test('a wall this session deleted is deleted', () => {
  setPlanBaseline('p', [wall('a'), wall('b')]);
  assert.deepEqual(planDiff('p', [wall('a')])!.deleteIds, ['b']);
});

test('the other tab’s new door survives: it is not in this session’s baseline, so it is never deleted', () => {
  // Tab A loaded a and b. Tab B added "door" and saved. Tab A moves a and saves.
  setPlanBaseline('p', [wall('a'), wall('b')]);
  const diff = planDiff('p', [wall('a', 300), wall('b')])!;
  assert.ok(!diff.deleteIds.includes('door'));
  assert.deepEqual(diff.upsert.map((s) => s.id), ['a']);
});

test('after a save the baseline moves: the same state again sends nothing', () => {
  setPlanBaseline('p', [wall('a')]);
  const next = [wall('a', 400), wall('n')];
  assert.equal(planDiff('p', next)!.upsert.length, 2);
  setPlanBaseline('p', next);
  assert.deepEqual(planDiff('p', next), { upsert: [], deleteIds: [] });
});

test('baselines are per plan', () => {
  setPlanBaseline('p', [wall('a')]);
  clearPlanBaseline('q');
  assert.equal(planDiff('q', [wall('a')]), null);
});
