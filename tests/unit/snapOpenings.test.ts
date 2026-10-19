/**
 * The vision model's opening boxes snapped to our walls (snapOpenings.ts): the box finds its wall, the opening
 * lies on the wall's centre line as wide as the box along it, and one with no wall in reach is dropped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapOpenings } from '@/lib/rasterPlan/snapOpenings';

const wall = { x1: 0, y1: 0, x2: 5000, y2: 0, thicknessMm: 200 };

test('a window box over a wall lands on its centre line, as wide as the box', () => {
  // 10 mm per px: the box spans x 1000–2200 mm, a little below the line.
  const [w] = snapOpenings([[100, -2, 220, 6]], [wall], 10, 'window');
  assert.deepEqual([Math.round(w.x1), Math.round(w.x2), w.y1, w.y2, w.thicknessMm], [1000, 2200, 0, 0, 200]);
});

test('a door is kept to a door width, two boxes on one spot are one, and a box far from every wall drops', () => {
  const doors = snapOpenings([[100, -5, 102, 5], [101, -5, 103, 5], [100, 300, 180, 380]], [wall], 10, 'door');
  assert.equal(doors.length, 1);
  assert.equal(Math.round(doors[0].x2 - doors[0].x1), 600);
});
