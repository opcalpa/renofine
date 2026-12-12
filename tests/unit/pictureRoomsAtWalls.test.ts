/**
 * A read picture's rooms end at their walls (12 dec, Gotlandsgatan): a filled wall is no room's floor, two rooms
 * that meet on open floor meet in the wall's line, and a home with no way out gets its hall's window as front door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { squareRoomsToLines } from '../../src/lib/rasterPlan/cells';
import { meetAtWallEnds } from '../../src/lib/rasterPlan/doorGaps';
import { entranceAmongWindows } from '../../src/lib/rasterPlan/entrance';

const W = 200, H = 160;
const grid = () => ({ labels: new Int32Array(W * H), ink: new Uint8Array(W * H) });
const fill = (a: Int32Array | Uint8Array, x0: number, y0: number, x1: number, y1: number, v: number) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * W + x] = v;
};
const seg = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 });
const box = (pts: { x: number; y: number }[]) => ({ x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) });

test('a filled wall is no room\'s floor: not by the row of floor along its face, and not as a pocket', () => {
  const { labels, ink } = grid();
  // One room, 20..180 × 20..100, on a wall 30 px thick under it (100..130) and outside below that.
  fill(labels, 20, 20, 180, 100, 1);
  fill(ink, 20, 100, 180, 130, 1);
  // The growth's last row lies on the wall's first row of pixels, and the wall is cut in three by lines from elsewhere.
  fill(labels, 20, 100, 180, 101, 1);
  fill(ink, 20, 100, 180, 101, 0);
  const lines = [seg(20, 20, 180, 20), seg(20, 100, 180, 100), seg(20, 130, 180, 130), seg(20, 20, 20, 130), seg(180, 20, 180, 130), seg(80, 20, 80, 130), seg(120, 20, 120, 130)];
  const { outlines } = squareRoomsToLines(labels, ink, W, H, 1, lines, { merge: 2, thin: 4 });
  assert.deepEqual(box(outlines[0]!), { x0: 20, x1: 180, y0: 20, y1: 100 });
});

test('two rooms that met past an opening between two wall ends meet in the wall\'s line', () => {
  const { labels, ink } = grid();
  // A wall along y 76..84 with an opening 85..115 (wider than a door there: 30 px of a 200 px sheet); a cross wall at each far end so the wall ends are thick ends.
  fill(ink, 10, 76, 85, 84, 1);
  fill(ink, 115, 76, 190, 84, 1);
  // Room 1 above grew 20 px past the line; room 2 below.
  fill(labels, 10, 10, 190, 76, 1);
  fill(labels, 85, 76, 115, 104, 1);
  fill(labels, 10, 84, 85, 150, 2);
  fill(labels, 115, 84, 190, 150, 2);
  fill(labels, 85, 104, 115, 150, 2);
  const met = meetAtWallEnds(labels, ink, W, H, new Map([[1, 40 * W + 100], [2, 130 * W + 100]]));
  assert.equal(met.length, 1);
  assert.equal(labels[95 * W + 100], 2, 'the floor beyond the wall\'s line is the room\'s on that side');
  assert.equal(labels[60 * W + 100], 1);
});

test('one room on both sides of an opening and nobody beyond is open plan: left as grown', () => {
  const { labels, ink } = grid();
  fill(ink, 10, 76, 85, 84, 1);
  fill(ink, 115, 76, 190, 84, 1);
  fill(labels, 10, 10, 190, 76, 1);
  fill(labels, 85, 76, 115, 84, 1);
  fill(labels, 10, 84, 190, 150, 1);
  assert.equal(meetAtWallEnds(labels, ink, W, H, new Map([[1, 40 * W + 100]])).length, 0);
  assert.equal(labels[120 * W + 100], 1);
});

const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

test('a home with no way out: the hall\'s one door-wide window is the front door', () => {
  const rooms = [{ name: 'Kapprum', points: rect(0, 0, 1500, 3000) }, { name: 'Kök', points: rect(1600, 0, 5000, 3000) }];
  const hallWindow = { x1: 300, y1: -100, x2: 1300, y2: -100, thicknessMm: 200 };
  const kitchenWindow = { x1: 5100, y1: 800, x2: 5100, y2: 1800, thicknessMm: 200 };
  const between = { x1: 1550, y1: 1000, x2: 1550, y2: 1900 };
  assert.equal(entranceAmongWindows([kitchenWindow, hallWindow], [between], rooms), 1);
});

test('a home that has a door out, or a hall with two such windows, is left alone', () => {
  const rooms = [{ name: 'Hall', points: rect(0, 0, 1500, 3000) }, { name: 'Kök', points: rect(1600, 0, 5000, 3000) }];
  const top = { x1: 300, y1: -100, x2: 1300, y2: -100, thicknessMm: 200 };
  const bottom = { x1: 300, y1: 3100, x2: 1300, y2: 3100, thicknessMm: 200 };
  const frontDoor = { x1: -100, y1: 1000, x2: -100, y2: 1900 };
  assert.equal(entranceAmongWindows([top], [frontDoor], rooms), -1, 'the reading found the way out');
  assert.equal(entranceAmongWindows([top, bottom], [], rooms), -1, 'two candidates: the picture does not say which');
  assert.equal(entranceAmongWindows([{ x1: 5100, y1: 800, x2: 5100, y2: 1800, thicknessMm: 200 }], [], rooms), -1, 'a kitchen window is a window');
});
