/**
 * Window gaps in a broker's plan (windowGaps.ts): a gap in a thick wall with faint lines drawn
 * across it, in the wall's direction, becomes wall. A door left open, the floor tone and a ruled
 * notebook's line running on across the page stay as they are.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeWindowGaps } from '@/lib/rasterPlan/windowGaps';

const PAPER = 241, FLOOR = 206, WALL = 1, GLASS = 181;

/** A grey picture on paper, with a horizontal wall y 40–50 across x 20–380. */
function plan(W = 400, H = 300) {
  const gray = new Uint8Array(W * H).fill(PAPER);
  const rect = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) gray[y * W + x] = v;
  };
  rect(20, 51, 380, 250, FLOOR); // the room's floor tone under the wall
  rect(20, 40, 380, 50, WALL);
  return { W, H, gray, rect };
}

function close(gray: Uint8Array, W: number, H: number) {
  const thr = 123;
  const ink = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) ink[i] = gray[i] < thr ? 1 : 0;
  const n = closeWindowGaps(ink, gray, W, H, thr).windows.length;
  return { ink, n };
}

test('a window: glass lines across the gap close it, the whole wall band', () => {
  const { W, H, gray, rect } = plan();
  rect(150, 40, 189, 50, 255); // the gap, white (a 1.2 m window on a 12 m sheet)
  rect(150, 44, 189, 44, GLASS); // two glass lines in the wall's direction
  rect(150, 46, 189, 46, GLASS);
  const { ink, n } = close(gray, W, H);
  assert.equal(n > 0, true);
  for (const y of [40, 45, 50]) assert.equal(ink[y * W + 170], 1, `wall band at y ${y}`);
});

test('a door left open has no line across it and stays open', () => {
  const { W, H, gray, rect } = plan();
  rect(150, 40, 190, 50, FLOOR); // the floor runs on through the door
  const { ink, n } = close(gray, W, H);
  assert.equal(n, 0);
  assert.equal(ink[45 * W + 170], 0);
});

test("a ruled notebook line crossing a door runs on past the wall: not a window", () => {
  const { W, H, gray, rect } = plan();
  rect(150, 40, 190, 50, 255); // the door gap
  for (let x = 0; x < W; x++) if (gray[45 * W + x] !== WALL) gray[45 * W + x] = GLASS; // the page's line
  const { ink } = close(gray, W, H);
  assert.equal(ink[45 * W + 170], 0);
});

test('a furniture line between two walls across its way is not a window', () => {
  const { W, H, gray, rect } = plan();
  rect(100, 51, 110, 250, WALL); // two walls standing on the first, 160 px apart
  rect(270, 51, 280, 250, WALL);
  rect(111, 150, 269, 150, GLASS); // a worktop's front from wall to wall
  const { ink } = close(gray, W, H);
  assert.equal(ink[149 * W + 190], 0);
  assert.equal(ink[150 * W + 190], 0);
});
