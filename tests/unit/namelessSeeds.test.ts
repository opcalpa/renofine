/**
 * A broker's picture with no room names (blind nybörjare 31 okt, e2e/fixtures/maklarbild-tre-rum.png):
 * the rooms its walls close are found without names, one seed each, and grow into three rooms.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedsWithoutNames } from '@/lib/rasterPlan/namelessSeeds';
import { readPicturePlan } from '@/lib/rasterPlan/picturePlan';
import type { RasterImage } from '@/lib/rasterPlan/lines';

function paint(img: RasterImage, x0: number, y0: number, x1: number, y1: number, v: number) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * img.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    }
}

/** The fixture: grey floors, 10 px walls, door gaps of 50 px, windows as white gaps in the outer wall. */
function threeRooms(): RasterImage {
  const img: RasterImage = { width: 600, height: 500, data: new Uint8ClampedArray(600 * 500 * 4).fill(255) };
  paint(img, 0, 0, 599, 499, 242);
  paint(img, 55, 55, 545, 445, 208);
  const wall = (x0: number, y0: number, x1: number, y1: number) => paint(img, x0, y0, x1, y1, 0);
  // Outer wall with window gaps.
  wall(50, 50, 120, 59); wall(230, 50, 380, 59); wall(480, 50, 550, 59);
  wall(50, 440, 140, 449); wall(240, 440, 550, 449);
  wall(50, 50, 59, 140); wall(50, 240, 59, 449);
  wall(541, 50, 550, 300); wall(541, 400, 550, 449);
  // The partition with its door gap, and the wall between the two rooms on the right with its door.
  wall(295, 50, 304, 220); wall(295, 270, 304, 449);
  wall(304, 245, 400, 254); wall(450, 245, 545, 254);
  return img;
}

test('a picture without names: one seed in each room its walls close, none outside', () => {
  const seeds = seedsWithoutNames(threeRooms(), (n) => `Rum ${n}`);
  assert.equal(seeds.length, 3, JSON.stringify(seeds));
  const inLeft = (s: { x: number; y: number }) => s.x > 60 && s.x < 295;
  const inTopRight = (s: { x: number; y: number }) => s.x > 304 && s.y < 245;
  const inBottomRight = (s: { x: number; y: number }) => s.x > 304 && s.y > 254;
  assert.equal(seeds.filter(inLeft).length, 1);
  assert.equal(seeds.filter(inTopRight).length, 1);
  assert.equal(seeds.filter(inBottomRight).length, 1);
  assert.deepEqual(seeds.map((s) => s.name), ['Rum 1', 'Rum 2', 'Rum 3']);
});

test('the seeds grow into the three rooms', () => {
  const img = threeRooms();
  const plan = readPicturePlan(img, seedsWithoutNames(img, (n) => `Rum ${n}`), { thinPen: true });
  const named = plan.rooms.filter((r) => !r.unnamed);
  assert.equal(named.length, 3, JSON.stringify(plan.rooms.map((r) => [r.name, Math.round(r.m2)])));
});
