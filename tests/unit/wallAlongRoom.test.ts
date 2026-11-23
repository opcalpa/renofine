/**
 * Andrejs rumsbild (Andrej-kortet punkt 2, 23 nov): a wall's instruction lights only the stretch that faces the room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alongRoom } from '../../src/components/worker/wallAlongRoom';

// World units, 10 mm each: a bath 2 × 2.5 m whose east wall runs on 3 m further along the hall.
const bath = [{ x: 410, y: 0 }, { x: 625, y: 0 }, { x: 625, y: 235 }, { x: 410, y: 235 }];

test('lights only the stretch of a long wall that faces the room', () => {
  assert.deepEqual(alongRoom({ x1: 630, y1: -10, x2: 630, y2: 540 }, bath), { x1: 630, y1: 0, x2: 630, y2: 235 });
});

test('keeps a wall no corner of the room is near', () => {
  const far = { x1: 900, y1: 0, x2: 900, y2: 300 };
  assert.equal(alongRoom(far, bath), far);
});

test('keeps a wall that already ends with the room', () => {
  assert.deepEqual(alongRoom({ x1: 630, y1: 0, x2: 630, y2: 235 }, bath), { x1: 630, y1: 0, x2: 630, y2: 235 });
});
