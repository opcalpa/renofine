/**
 * The picture rung's walls and furnishings (Carl 2026-10-16, Lazuli LGHT 1601):
 * a grown room meets its neighbour in open floor too, so a wall goes only where
 * the drawing draws one; a store room abbreviated "EV. FRD" is a room; "Plats
 * för TM" is the washing machine's place, not a basin.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outlineWalls } from '@/lib/vectorPlan/outlineWalls';
import { classifyFixture } from '@/lib/vectorPlan/fixtures';
import { isRoomName } from '@/lib/rasterPlan/picturePlan';
import { drawnAt } from '@/lib/rasterPlan/drawn';

const square = (x0: number, y0: number, s: number) => [
  { x: x0, y: y0 }, { x: x0 + s, y: y0 }, { x: x0 + s, y: y0 + s }, { x: x0, y: y0 + s },
];

test('two rooms meeting in open floor get no wall between them; their drawn sides do', () => {
  const kitchen = square(0, 0, 3000);
  const hall = square(3000, 0, 3000);
  // The drawing draws the flat's outline only: nothing along x = 3000.
  const drawn = (p: { x: number; y: number }) => p.x < 100 || p.x > 5900 || p.y < 100 || p.y > 2900;
  const walls = outlineWalls([], [kitchen, hall], [], [], drawn);
  const between = walls.filter((w) => Math.abs(w.x1 - 3000) < 200 && Math.abs(w.x2 - 3000) < 200);
  assert.equal(between.length, 0);
  assert.ok(walls.length >= 4, `the outline is still walled (${walls.length})`);
  // Without the drawing's word, every side is a wall (the line reader's behaviour, unchanged).
  const all = outlineWalls([], [kitchen, hall], [], []);
  assert.ok(all.some((w) => Math.abs(w.x1 - 3000) < 200 && Math.abs(w.x2 - 3000) < 200));
});

test('ink is found near a probe and not in open paper', () => {
  const width = 100, height = 100;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) data.fill(0, (y * width + 50) * 4, (y * width + 50) * 4 + 3);
  const at = drawnAt({ width, height, data }, 25.4);
  assert.ok(at({ x: 51 * 25.4, y: 500 }));
  assert.ok(!at({ x: 20 * 25.4, y: 500 }));
});

test('along a room side, only a solid line is a wall: not a dashed line, not the letters of a name', () => {
  const width = 200, height = 120;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const dot = (x: number, y: number) => data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  for (let x = 10; x < 190; x++) dot(x, 20); // a solid wall line, 4.5 m at 25 mm/px
  for (let x = 10; x < 190; x++) if (x % 10 < 6) dot(x, 60); // a dashed line: 150 mm dashes
  for (let k = 0; k < 8; k++) for (let y = 95; y < 105; y++) dot(30 + k * 7, y); // a word's upright strokes
  for (let x = 30; x < 35; x++) dot(x, 100); // and a short bar
  const at = drawnAt({ width, height, data }, 25);
  const along = { x: 1, y: 0 };
  assert.ok(at({ x: 100 * 25, y: 21 * 25 }, along), 'the solid line');
  assert.ok(!at({ x: 100 * 25, y: 61 * 25 }, along), 'the dashed line');
  assert.ok(!at({ x: 45 * 25, y: 101 * 25 }, along), 'the word');
  // Asked without a direction, any ink is a line (the old question).
  assert.ok(at({ x: 45 * 25, y: 101 * 25 }));
});

test('"EV. FRD" and "FÖRR." are store rooms', () => {
  for (const n of ['EV. FRD', 'FRD', 'Förr.']) assert.ok(isRoomName(n), n);
});

test('"Plats för TM" in a bathroom is the washing machine\'s place, not a basin', () => {
  const f = { w: 600, h: 600, againstWall: true };
  assert.equal(classifyFixture(f, 'BADRUM', { text: ['Plats för TM'] }).kind, 'appliance');
  assert.equal(classifyFixture(f, 'BADRUM', { text: ['Plats', 'för TT'] }).kind, 'appliance');
  assert.equal(classifyFixture(f, 'BADRUM').kind, 'basin');
});
