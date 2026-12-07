/**
 * The window in Carl's 294 mm wall running 12° off x was missing from the wall view (6 dec): its line lies on the wall's
 * centre, 147 mm from the room edge, and a fixed 150 mm reach plus a quadrant-blind angle test lost it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alongSameLine, openingReach } from '@/components/floormap/elevation/openingOnEdge';

test('the reach follows the wall: half its thickness and a margin, never under 150 mm', () => {
  assert.equal(openingReach(294, 1), 207);
  assert.equal(openingReach(400, 1), 260);
  assert.equal(openingReach(100, 1), 150);
  assert.equal(openingReach(undefined, 2), 300);
});

test('a line and its reverse are along the same line in every quadrant', () => {
  // Carl's slanted wall: (10081, 24394) → (13447, 25102); the window drawn the same way, the room edge the other way.
  const window = { start: { x: 10225, y: 24424 }, end: { x: 12337, y: 24868 } };
  const edgeReversed = { start: { x: 13300, y: 25220 }, end: { x: 10100, y: 24547 } };
  assert.equal(alongSameLine(window, edgeReversed), true);
  // Just under -180° against just under 180°: the old |a − b| test called these crossing.
  assert.equal(alongSameLine({ start: { x: 0, y: 0 }, end: { x: -100, y: -1 } }, { start: { x: 0, y: 0 }, end: { x: -100, y: 1 } }), true);
  assert.equal(alongSameLine({ start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }, { start: { x: 0, y: 0 }, end: { x: 0, y: 100 } }), false);
});
