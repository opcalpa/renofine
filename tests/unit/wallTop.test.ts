/**
 * A wall's top (omdömesmodellen 3 dec): straight, sloping or with a rounded corner, and the area under it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaUnder, hasShapedTop, heightAlong, heightText, topEdge, wallTopFields, wallTopOf } from '../../src/components/floormap/editor/geometry/wallTop';

test('an ordinary wall is straight at its height, and stays unstored', () => {
  const top = wallTopOf({ heightMM: 1200 });
  assert.deepEqual(top, { start: 1200, end: 1200, startRadius: 0, endRadius: 0 });
  assert.equal(hasShapedTop({ heightMM: 1200 }), false);
  assert.deepEqual(wallTopFields(top), { heightMM: 1200, wallTop: undefined });
});

test('a sloping wall: its height is the highest end, the plan says both', () => {
  const top = { start: 2400, end: 1200, startRadius: 0, endRadius: 0 };
  assert.equal(wallTopFields(top).heightMM, 2400);
  assert.deepEqual(wallTopFields(top).wallTop, { startMM: 2400, endMM: 1200 });
  const edge = topEdge(top, 3000);
  assert.equal(heightAlong(edge, 1500), 1800);
  assert.equal(areaUnder(edge, 0, 3000), 3000 * 1800);
  assert.equal(heightText(top), 'h 1 200–2 400');
});

test('a rounded corner takes the corner off: lower at the end, full height further in', () => {
  const top = { start: 1200, end: 1200, startRadius: 0, endRadius: 400 };
  const edge = topEdge(top, 1200);
  assert.equal(edge[0][0], 0);
  assert.equal(edge[edge.length - 1][0], 1200);
  assert.ok(Math.abs(heightAlong(edge, 1200) - 800) < 1);
  assert.ok(Math.abs(heightAlong(edge, 700) - 1200) < 1);
  // A quarter circle of r 400 cut off the corner: r² − πr²/4.
  const lost = 1200 * 1200 - areaUnder(edge, 0, 1200);
  assert.ok(Math.abs(lost - (400 * 400 - (Math.PI * 400 * 400) / 4)) < 1000);
});

test('a radius too big for the wall is cut to what fits', () => {
  const edge = topEdge({ start: 1000, end: 1000, startRadius: 5000, endRadius: 5000 }, 600);
  for (const [x, y] of edge) {
    assert.ok(x >= -1e-6 && x <= 600 + 1e-6);
    assert.ok(y >= -1e-6 && y <= 1000 + 1e-6);
  }
  assert.ok(Math.abs(heightAlong(edge, 300) - 1000) < 1);
});
