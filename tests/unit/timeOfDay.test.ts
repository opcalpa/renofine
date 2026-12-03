/** One rule for every greeting (nattsvep): before five is night, five to noon morning, to five afternoon, then evening. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeOfDay } from '@/lib/timeOfDay';

test('the hours of the day, the same for the start page, the dashboard and Renaida', () => {
  assert.deepEqual([0, 4, 5, 11, 12, 16, 17, 23].map(timeOfDay), ['night', 'night', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
});
