/**
 * A chimney drawn as a solid black block in a picture's walls (Killinge) is found as a block; the
 * walls themselves, however thick the drawing makes them, are not (solidBlocks.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solidBlocks } from '@/lib/rasterPlan/solidBlocks';

const W = 300, H = 300;

function sheet(block: boolean) {
  const ink = new Uint8Array(W * H), gray = new Uint8Array(W * H).fill(240);
  const put = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { ink[y * W + x] = 1; gray[y * W + x] = 10; }
  };
  // A box of 10 px walls with a cross wall.
  put(20, 20, 280, 29); put(20, 271, 280, 280); put(20, 20, 29, 280); put(271, 20, 280, 280); put(150, 20, 159, 280);
  if (block) put(200, 20, 249, 59);
  return { ink, gray };
}

test('a solid black block in the walls is found at its size', () => {
  const { ink, gray } = sheet(true);
  const blocks = solidBlocks(ink, gray, W, H);
  assert.equal(blocks.length, 1);
  const [b] = blocks;
  assert.ok(Math.abs(b.x0 - 200) <= 3 && Math.abs(b.x1 - 249) <= 3 && Math.abs(b.y1 - 59) <= 3, JSON.stringify(b));
});

test('walls alone are no block', () => {
  const { ink, gray } = sheet(false);
  assert.equal(solidBlocks(ink, gray, W, H).length, 0);
});

test('a dark wash is no chimney', () => {
  const { ink, gray } = sheet(true);
  for (let y = 20; y <= 59; y++) for (let x = 200; x <= 249; x++) gray[y * W + x] = 120;
  assert.equal(solidBlocks(ink, gray, W, H).length, 0);
});
