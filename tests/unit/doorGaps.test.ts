/**
 * Doors in a picture's walls: a door-wide gap in a thick wall between two rooms is a door straight
 * across the wall, never the rooms' aslant meeting line through it, and a window gap with a room
 * on each side is a door between them (BACKLOG picture-import-hand-sketches-2026-10-19, point 3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doorsInWalls, wallGaps } from '@/lib/rasterPlan/doorGaps';

const W = 400, H = 400;

/** A 10 px wall along y = 95..104 across the sheet, with a gap at x = 80..119; rooms above and below. */
function sheet() {
  const ink = new Uint8Array(W * H);
  const labels = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wall = y >= 95 && y <= 104;
    if (wall && (x < 80 || x > 119)) ink[y * W + x] = 1;
    else labels[y * W + x] = y < 100 ? 1 : 2;
  }
  return { ink, labels };
}

test('a door-wide gap in a thick wall is found, across the wall at its middle', () => {
  const gaps = wallGaps(sheet().ink, W, H);
  assert.equal(gaps.length, 1);
  const [g] = gaps;
  assert.deepEqual([g.x1, g.x2, g.y1, g.y2], [80, 120, 99.5, 99.5]);
  assert.equal(g.thickness, 10);
});

test('the gap two rooms meet in becomes their door, replacing the aslant meeting line', () => {
  const { ink, labels } = sheet();
  const aslant = { x1: 85, y1: 96, x2: 115, y2: 103, a: 0, b: 1 };
  const { doors } = doorsInWalls([], [], ink, labels, W, H, [aslant]);
  assert.equal(doors.length, 1);
  assert.deepEqual([doors[0].y1, doors[0].y2, Math.min(doors[0].a, doors[0].b), Math.max(doors[0].a, doors[0].b)], [99.5, 99.5, 0, 1]);
});

test('a closed window gap with a room on each side is a door between them, not a window', () => {
  const { ink, labels } = sheet();
  for (let y = 95; y <= 104; y++) for (let x = 80; x <= 119; x++) ink[y * W + x] = 1;
  const window = { x1: 80, y1: 99.5, x2: 120, y2: 99.5, thickness: 10 };
  const { doors, between } = doorsInWalls([window], [], ink, labels, W, H, []);
  assert.equal(between.has(window), true);
  assert.equal(doors.length, 1);
});

test('a gap far wider than a door is no door', () => {
  const ink = new Uint8Array(W * H);
  for (let y = 95; y <= 104; y++) for (let x = 0; x < W; x++) if (x < 100 || x > 299) ink[y * W + x] = 1;
  assert.equal(wallGaps(ink, W, H).length, 0);
});
