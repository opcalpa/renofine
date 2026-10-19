/**
 * Dela rum on a room without walls (beslut M, Carl 19 Oct 2026): the line is
 * carried to the room's own outline and cuts it in two, also when it stops
 * short of the edge, also in a concave room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chordThrough, splitAlong, snapToOutline, ringArea } from '@/components/floormap/editor/geometry/splitFreeRoom';

const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];

test('a line from edge to edge cuts a square in two', () => {
  const c = chordThrough(square, { x: 40, y: 0 }, { x: 40, y: 100 });
  assert.ok(c);
  const halves = splitAlong(square, c!);
  assert.ok(halves);
  const areas = halves!.map(ringArea).sort((a, b) => a - b);
  assert.deepEqual(areas, [4000, 6000]);
});

test('a line that stops 87 mm short of the edges is carried to them', () => {
  const c = chordThrough(square, { x: 40, y: 8.7 }, { x: 40, y: 91.3 });
  assert.ok(c);
  assert.equal(Math.round(c!.from.y), 0);
  assert.equal(Math.round(c!.to.y), 100);
  assert.equal(splitAlong(square, c!)!.map(ringArea).reduce((s, a) => s + a, 0), 10000);
});

test('in an L-shaped room the cut stops at the inner corner, not the far wall', () => {
  // L: the upper-right block is missing.
  const L = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const c = chordThrough(L, { x: 10, y: 20 }, { x: 40, y: 20 });
  assert.ok(c);
  assert.equal(Math.round(c!.from.x), 0);
  assert.equal(Math.round(c!.to.x), 50);
  const areas = splitAlong(L, c!)!.map(ringArea).sort((a, b) => a - b);
  assert.deepEqual(areas, [1000, 6500]);
});

test('a line whose middle is outside the room cuts nothing', () => {
  assert.equal(chordThrough(square, { x: 150, y: 0 }, { x: 150, y: 100 }), null);
});

test('the outline snap prefers a corner, then the nearest edge', () => {
  assert.deepEqual(snapToOutline({ x: 3, y: 2 }, square, 5), { point: { x: 0, y: 0 }, corner: true });
  assert.deepEqual(snapToOutline({ x: 40, y: 3 }, square, 5), { point: { x: 40, y: 0 }, corner: false });
  assert.equal(snapToOutline({ x: 40, y: 40 }, square, 5), null);
});
