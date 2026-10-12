/**
 * Photographed or scanned plans: the raster step finds the drawn strokes in
 * pixels. Pinned here: the ink threshold lands between paper and ink, a
 * drawn rectangle comes back as its four sides, a thick wall as two faces
 * (or one band) rather than noise, text-sized marks are dropped, and a
 * printed grid as dark as the drawing is not mistaken for walls.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractRasterLines, otsu, toGray, type RasterImage } from '@/lib/rasterPlan/lines';

function blank(width: number, height: number): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  return { width, height, data };
}
/** Ink a filled box of pixels (x0..x1, y0..y1 inclusive). */
function ink(img: RasterImage, x0: number, y0: number, x1: number, y1: number, level = 20) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * img.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = level;
    }
}
/** A stroked rectangle, `t` px thick. */
function strokeRect(img: RasterImage, x0: number, y0: number, x1: number, y1: number, t = 2) {
  ink(img, x0, y0, x1, y0 + t - 1);
  ink(img, x0, y1 - t + 1, x1, y1);
  ink(img, x0, y0, x0 + t - 1, y1);
  ink(img, x1 - t + 1, y0, x1, y1);
}
const horizontal = (s: { y1: number; y2: number }) => Math.abs(s.y1 - s.y2) < 1;
const len = (s: { x1: number; y1: number; x2: number; y2: number }) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

test('otsu puts the ink threshold between ink and paper (ink is ≤ the threshold)', () => {
  const img = blank(100, 100);
  ink(img, 10, 10, 60, 30, 30);
  const t = otsu(toGray(img));
  assert.ok(t >= 30 && t < 255, `threshold ${t}`);
});

test('a drawn rectangle comes back as its four sides', () => {
  const img = blank(400, 300);
  strokeRect(img, 50, 50, 350, 250);
  const { segments } = extractRasterLines(img);
  const long = segments.filter((s) => len(s) > 150);
  assert.equal(long.filter(horizontal).length, 2, JSON.stringify(long));
  assert.equal(long.filter((s) => !horizontal(s)).length, 2, JSON.stringify(long));
  for (const s of long.filter(horizontal)) assert.ok(Math.abs(len(s) - 300) < 8, `side ${len(s)}`);
});

test('a wall drawn as a thick band is found, not dropped as a filled area', () => {
  const img = blank(600, 400);
  ink(img, 50, 100, 550, 108); // 9 px thick, 500 px long
  const { segments } = extractRasterLines(img);
  const found = segments.filter((s) => horizontal(s) && len(s) > 400);
  assert.ok(found.length >= 1 && found.length <= 2, JSON.stringify(found));
});

test('marks shorter than text size are not strokes', () => {
  const img = blank(400, 300);
  strokeRect(img, 50, 50, 350, 250);
  for (let i = 0; i < 10; i++) ink(img, 100 + i * 15, 150, 104 + i * 15, 151); // "text" dashes, 5 px
  const { segments } = extractRasterLines(img, { dashes: false });
  assert.ok(segments.every((s) => len(s) > 10), JSON.stringify(segments.filter((s) => len(s) <= 10)));
});

// Found 2026-10-13: the grid was recognised but the diagonal pass found its
// lines again at 0° and put them back — a sketch on squared paper got the grid
// as walls.
test('a regular full-width grid as dark as the drawing is dropped', () => {
  const img = blank(500, 500);
  for (let y = 20; y < 500; y += 40) ink(img, 0, y, 499, y);
  strokeRect(img, 100, 110, 400, 390, 3);
  const { segments, info } = extractRasterLines(img);
  assert.ok(info.gridDropped >= 4, `gridDropped ${info.gridDropped}`);
  const fullWidth = segments.filter((s) => horizontal(s) && len(s) > 480);
  assert.equal(fullWidth.length, 0, JSON.stringify(fullWidth));
});
