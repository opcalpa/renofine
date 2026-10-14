/**
 * What rev E draws on top of the walls: dimension chains are dropped (with
 * their ticks), a sliding door's leaf closes the opening it covers, and a
 * dash-dot threshold that runs on into another dashed line is cut at the jamb.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropDimensionLines, slidingDoorOpenings, splitChainsAtJambs } from '@/lib/vectorPlan/annotations';
import type { Line } from '@/lib/vectorPlan/rooms';

const line = (ax: number, ay: number, bx: number, by: number, extra: Partial<Line> = {}): Line => {
  const len = Math.hypot(bx - ax, by - ay);
  return { ax, ay, bx, by, ux: (bx - ax) / len, uy: (by - ay) / len, len, layer: '', ...extra };
};
const tick = (x: number, y: number) => line(x - 20, y + 20, x + 20, y - 20);

test('a line with a 45° tick crossing it near each end is a dimension, and goes with its ticks', () => {
  const dim = line(0, 0, 2000, 0);
  const wall = line(0, 500, 2000, 500);
  const kept = dropDimensionLines([dim, tick(20, 0), tick(1980, 0), wall], 42);
  assert.deepEqual(kept, [wall]);
});

test('a wall face whose end merely sits near a tick is kept', () => {
  const face = line(0, 0, 2000, 0);
  // Ticks beside the line, not crossing it.
  const kept = dropDimensionLines([face, tick(20, 60), tick(1980, 60)], 42);
  assert.equal(kept.length, 3);
});

// A 120 mm wall along y = 0..120 with a 700 mm opening at x 1000..1700.
const wallFaces = [line(0, 0, 1000, 0), line(1700, 0, 3000, 0), line(0, 120, 1000, 120), line(1700, 120, 3000, 120)];
const opts = { minOpeningMm: 400, maxDoorMm: 1300, maxWallMm: 400 };

test('a sliding leaf over the opening that runs on into the wall closes it, face to face', () => {
  const leaf = [line(1300, 50, 2100, 50), line(1300, 90, 2100, 90)];
  const quads = slidingDoorOpenings([...wallFaces, ...leaf], opts);
  assert.equal(quads.length, 1);
  const xs = quads[0].map((p) => Math.round(p.x)), ys = quads[0].map((p) => Math.round(p.y));
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [1000, 1700]);
  assert.deepEqual([Math.min(...ys), Math.max(...ys)], [0, 120]);
});

test('a leaf over a gap narrower than a door is a cabinet front, not a sliding door', () => {
  const faces = [line(0, 0, 1000, 0), line(1470, 0, 3000, 0), line(0, 120, 1000, 120), line(1470, 120, 3000, 120)];
  const leaf = [line(1200, 50, 2000, 50), line(1200, 90, 2000, 90)];
  assert.equal(slidingDoorOpenings([...faces, ...leaf], opts).length, 0);
});

test('glass that stops at the jambs is a window, not a sliding door', () => {
  const glass = [line(1000, 50, 1700, 50), line(1000, 70, 1700, 70)];
  assert.equal(slidingDoorOpenings([...wallFaces, ...glass], opts).length, 0);
});

test('a threshold that runs on into a dashed edge is cut where a jamb meets it', () => {
  const chain = line(0, 0, 1650, 0);
  const jamb = line(910, -600, 910, 0);
  const pieces = splitChainsAtJambs([chain], [jamb], 400);
  assert.deepEqual(pieces.map((p) => [Math.round(p.ax), Math.round(p.bx)]), [[0, 910], [910, 1650]]);
});

test('a chain without a jamb along it stays whole', () => {
  const chain = line(0, 0, 900, 0);
  assert.deepEqual(splitChainsAtJambs([chain], [line(450, 300, 450, 900)], 400), [chain]);
});
