/**
 * The import's review dock lies on the left (import-review-dock-one-diff-at-a-time): what a question is
 * about is centred in the canvas right of it, filling a share of that part, within the zoom limits.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameInFree } from '@/components/floormap/editor/review/dockFrame';

const free = { x0: 352, y0: 32, x1: 1408, y1: 768 };
const limits = { min: 0.1, max: 3 };

test('a wall is centred right of the dock, never under it', () => {
  const box = { minX: 1000, minY: 500, maxX: 1350, maxY: 515 };
  const cam = frameInFree(box, free, 0.7, limits, 1);
  const left = box.minX * cam.zoom + cam.panX;
  const right = box.maxX * cam.zoom + cam.panX;
  assert.ok(left >= free.x0, `left edge ${left} is right of the dock`);
  assert.ok(Math.abs((left + right) / 2 - (free.x0 + free.x1) / 2) < 0.001);
  assert.ok(Math.abs((right - left) - (free.x1 - free.x0) * 0.7) < 0.001, 'fills 70 % of the free width');
});

test('a small thing is not zoomed past the limit, and a point keeps the zoom it has', () => {
  assert.equal(frameInFree({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, free, 0.7, limits, 1).zoom, 3);
  const point = frameInFree({ minX: 50, minY: 50, maxX: 50, maxY: 50 }, free, 0.7, limits, 0.8);
  assert.equal(point.zoom, 0.8);
  assert.equal(50 * point.zoom + point.panX, (free.x0 + free.x1) / 2);
});

test('a whole plan fits by its taller side when the free part is wide', () => {
  const cam = frameInFree({ minX: 0, minY: 0, maxX: 1000, maxY: 1000 }, free, 0.8, limits, 1);
  assert.ok(Math.abs(cam.zoom - ((768 - 32) * 0.8) / 1000) < 1e-9);
});
