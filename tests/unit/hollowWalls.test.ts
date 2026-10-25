/**
 * Hollow walls and the thin pen (hollowWalls.ts, BACKLOG
 * picture-import-broker-plan-corridor-kitchen-2026-10-25): a broker plan that draws its walls as
 * two thin lines, in the same pen as the kitchen counter. The walls become thick ink, the counter
 * and the wardrobe drop out so the rooms grow under them, and the windows and the outer face stay
 * shut so no room runs out onto the paper.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropThinInk, fillHollowWalls } from '@/lib/rasterPlan/hollowWalls';

const W = 600, H = 420;

function sheet() {
  const ink = new Uint8Array(W * H);
  const set = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < W && y < H) ink[y * W + x] = 1; };
  const h = (x0: number, x1: number, y: number) => { for (let x = x0; x <= x1; x++) set(x, y); };
  const v = (x: number, y0: number, y1: number) => { for (let y = y0; y <= y1; y++) set(x, y); };
  return { ink, h, v, at: (x: number, y: number) => ink[y * W + x] };
}

/**
 * A flat 500 × 300 px with hollow walls 10 px apart: an outer wall all round (a window of three
 * lines in its bottom side), an inner wall at x = 300 with a 60 px doorway, a kitchen counter
 * 45 px deep against the right wall whose front runs in line with nothing, and a wardrobe box.
 */
function flat() {
  const s = sheet();
  const { h, v } = s;
  // Outer wall: outer face and inner face, 10 px apart.
  h(50, 550, 50); h(60, 540, 60);
  h(50, 550, 360); h(60, 540, 350);
  v(50, 50, 360); v(60, 60, 350);
  v(550, 50, 360); v(540, 60, 350);
  // A window in the bottom wall, x 150–230: the faces stop, three glazing lines cross the gap.
  for (let x = 151; x < 230; x++) { s.ink[360 * W + x] = 0; s.ink[350 * W + x] = 0; }
  v(150, 350, 360); v(230, 350, 360);
  h(150, 230, 352); h(150, 230, 355); h(150, 230, 358);
  // Inner wall at x 300–310 with a doorway y 180–240.
  v(300, 60, 180); v(310, 60, 180); h(300, 310, 180);
  v(300, 240, 350); v(310, 240, 350); h(300, 310, 240);
  // Counter against the right wall: 45 px deep, y 120–330.
  h(495, 540, 120); h(495, 540, 330); v(495, 120, 330);
  // Wardrobe 30 × 60 against the left wall, as they are drawn.
  h(60, 90, 100); h(60, 90, 160); v(90, 100, 160);
  return s;
}

test('a hollow wall is filled between its two lines; a counter and a wardrobe are not', () => {
  const s = flat();
  const filled = fillHollowWalls(s.ink, W, H);
  assert.ok(filled > 0);
  assert.equal(s.at(55, 200), 1, 'outer wall, left side');
  assert.equal(s.at(305, 100), 1, 'inner wall');
  assert.equal(s.at(400, 55), 1, 'outer wall, top');
  assert.equal(s.at(517, 220), 0, 'counter inside stays white');
  assert.equal(s.at(75, 130), 0, 'wardrobe inside stays white');
  assert.equal(s.at(305, 210), 0, 'the doorway stays open');
});

test('a plan drawn with solid walls is left alone', () => {
  const s = sheet();
  for (let y = 50; y <= 360; y++) for (let x = 50; x <= 550; x++) {
    const wall = x < 62 || x > 538 || y < 62 || y > 348;
    if (wall) s.ink[y * W + x] = 1;
  }
  assert.equal(fillHollowWalls(s.ink, W, H), 0);
});

test('the thin pen drops out, the walls and the window stay, and no room is open to the paper', () => {
  const s = flat();
  fillHollowWalls(s.ink, W, H);
  assert.equal(dropThinInk(s.ink, W, H), true);
  assert.equal(s.at(495, 220), 0, 'counter front gone: the kitchen floor runs under it');
  assert.equal(s.at(90, 130), 0, 'wardrobe front gone');
  assert.equal(s.at(305, 100), 1, 'inner wall kept');
  // Flood from the sheet's edge: it must not reach inside the flat.
  const seen = new Uint8Array(W * H);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= 0 && !seen[j] && !s.ink[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  assert.equal(seen[200 * W + 200], 0, 'left room shut from the paper');
  assert.equal(seen[200 * W + 450], 0, 'kitchen shut from the paper');
});

test('a counter front in line with a wall end is not taken for a window', () => {
  const s = flat();
  // A short inner wall from the top down to y 120, the counter's front carrying on in its line.
  s.v(440, 60, 120); s.v(450, 60, 120); s.h(440, 450, 120);
  s.v(445, 121, 350);
  fillHollowWalls(s.ink, W, H);
  dropThinInk(s.ink, W, H);
  assert.equal(s.at(445, 250), 0, 'the front is no wall: the floor runs on past it');
});
