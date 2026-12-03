/** A task's dates move as a block (nattprov): a new start takes the finish along; a finish before the start is caught. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishAfterNewStart, finishBeforeStart } from '@/components/project/task-details/taskDates';

test('moving the start a week moves the finish a week, across a month', () => {
  assert.equal(finishAfterNewStart('2026-11-27', '2026-12-04', '2026-11-30'), '2026-12-07');
});

test('no start or no finish before: the finish is left as it is', () => {
  assert.equal(finishAfterNewStart(null, '2026-12-04', '2026-11-30'), '2026-11-30');
  assert.equal(finishAfterNewStart('2026-11-27', '2026-12-04', null), null);
});

test('finish before start is caught, the same day is not', () => {
  assert.equal(finishBeforeStart('2026-12-04', '2026-12-03'), true);
  assert.equal(finishBeforeStart('2026-12-04', '2026-12-04'), false);
  assert.equal(finishBeforeStart(null, '2026-12-03'), false);
});
