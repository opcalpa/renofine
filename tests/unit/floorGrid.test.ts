/**
 * Tiles on a rendered sale plan's bathroom floor (floorGrid.ts): thin lines at one spacing are
 * taken out of the ink; walls, a window's three lines and a cut wall's diagonal hatching stay.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeFloorGrid } from '@/lib/rasterPlan/floorGrid';

function sheet(W: number, H: number) {
  const ink = new Uint8Array(W * H);
  const put = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < W && y < H) ink[y * W + x] = 1;
  };
  return { ink, put };
}

test('a tile grid inside a room goes; the walls around it stay', () => {
  const W = 120, H = 120;
  const { ink, put } = sheet(W, H);
  for (let y = 10; y < 110; y++) for (let x = 10; x < 110; x++) {
    const wall = x < 17 || x >= 103 || y < 17 || y >= 103;
    const tile = (x - 17) % 6 === 0 || (y - 17) % 6 === 0;
    if (wall || tile) put(x, y);
  }
  removeFloorGrid(ink, W, H, 12);
  let inside = 0;
  for (let y = 30; y < 90; y++) for (let x = 30; x < 90; x++) inside += ink[y * W + x];
  assert.equal(inside, 0, 'no tile line left inside the room');
  for (const [x, y] of [[12, 60], [60, 12], [106, 60], [60, 106]]) assert.equal(ink[y * W + x], 1, `wall at ${x},${y}`);
});

test("a window's three lines and a wall's diagonal hatching are not tiles", () => {
  const W = 120, H = 60;
  const { ink, put } = sheet(W, H);
  for (let x = 0; x < W; x++) for (const y of [10, 14, 18]) put(x, y); // window: three lines
  for (let k = 0; k < 20; k++) for (let t = 0; t < 14; t++) put(10 + k * 5 + t, 30 + t); // 45° hatching
  const before = ink.reduce((a, v) => a + v, 0);
  assert.equal(removeFloorGrid(ink, W, H, 12), 0);
  assert.equal(ink.reduce((a, v) => a + v, 0), before);
});
