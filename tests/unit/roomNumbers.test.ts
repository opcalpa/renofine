/**
 * A nameless room gets the lowest number no room on the plan carries: eleven rooms are Rum 1–11,
 * not Rum 7 and Rum 17 because the reader or the wall graph counted something else (blind review
 * 19 okt).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeRoomNumbers } from '@/components/floormap/utils/roomName';

test('numbers start at one and skip the ones taken', () => {
  const next = freeRoomNumbers(['Kök', 'Rum 1', 'Room 3', undefined]);
  assert.deepEqual([next(), next(), next()], [2, 4, 5]);
});

test('a room named after its kind and number holds its number too', () => {
  const next = freeRoomNumbers(['Sovrum 2', 'Rum 1']);
  assert.equal(next(), 3);
});

test('names with more words or no number take nothing', () => {
  const next = freeRoomNumbers(['Hall 1 övre', 'Vardagsrum']);
  assert.equal(next(), 1);
});
