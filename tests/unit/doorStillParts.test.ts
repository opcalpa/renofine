/**
 * A doorway shut while the rooms grow stays shut where it still parts something: two rooms, or a room and the
 * outside (Gotlandsgatan 27 nov: the kapprum ran out to the stairwell through its front door and came in at 1.9 m²).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stillParts } from '@/lib/rasterPlan/doorGaps';

const W = 20, H = 20, OUT = -1;
// A horizontal gap across a wall at y = 10, 4 px thick: above it is y < 8, below it y > 12.
const gap = { x1: 6, y1: 10, x2: 14, y2: 10, thickness: 4 };
const labelled = (above: number, below: number) => {
  const l = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) l[y * W + x] = y < 10 ? above : below;
  return l;
};

test('a door between two rooms parts them', () => assert.equal(stillParts(gap, labelled(1, 2), W, H, OUT), true));
test('a front door parts the room from the outside', () => assert.equal(stillParts(gap, labelled(1, OUT), W, H, OUT), true));
test('a gap with the same room on both sides, or nothing on one, parts nothing', () => {
  assert.equal(stillParts(gap, labelled(1, 1), W, H, OUT), false);
  assert.equal(stillParts(gap, labelled(1, 0), W, H, OUT), false);
  assert.equal(stillParts(gap, labelled(OUT, OUT), W, H, OUT), false);
});
