/**
 * A picture's wall is as thick as its ink and lies on it (beslut 13 dec § 7, S1). The reader gave every wall from
 * a room's outline 100 mm while the drawn band was 150–250: on 17 pictures, 223 of 309 walls stood more than 20 mm
 * thin, and 95 of 133 walls between two rooms left a strip of nothing (median 59 mm) toward the far room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitToInk, toPlanWalls } from '@/lib/vectorPlan/planWalls';
import { inkBandProbe } from '@/lib/rasterPlan/snapToInk';

const MM_PER_PX = 10;
// A 700 × 400 px sheet (7 × 4 m): two rooms with a wall drawn 180 mm thick between them, x 3000–3180 mm.
function sheet(inkAt: (xMm: number, yMm: number) => boolean) {
  const width = 700, height = 400;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!inkAt((x + 0.5) * MM_PER_PX, (y + 0.5) * MM_PER_PX)) continue;
    const i = (y * width + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 0;
  }
  return { width, height, data };
}
const wallBetween = (x: number, y: number) => x >= 3000 && x < 3180 && y >= 200 && y < 3800;
const left = [{ x: 200, y: 200 }, { x: 3000, y: 200 }, { x: 3000, y: 3800 }, { x: 200, y: 3800 }];
const right = [{ x: 3180, y: 200 }, { x: 6800, y: 200 }, { x: 6800, y: 3800 }, { x: 3180, y: 3800 }];
const drawnNear = (inkAt: (x: number, y: number) => boolean) => (p: { x: number; y: number }, _along?: unknown, reachMm = 120) =>
  [-reachMm, 0, reachMm].some((dx) => [-reachMm, 0, reachMm].some((dy) => inkAt(p.x + dx, p.y + dy)));

/** The wall standing between the two rooms: vertical, between x 2900 and 3300. */
const between = (walls: { x1: number; y1: number; x2: number; y2: number; thicknessMm: number }[]) =>
  walls.filter((w) => Math.abs(w.x1 - w.x2) < 1 && w.x1 > 2900 && w.x1 < 3300 && Math.abs(w.y2 - w.y1) > 2000);

test('the wall between two rooms takes its drawn thickness, and both faces lie on the ink', () => {
  const img = sheet(wallBetween);
  const { walls } = toPlanWalls([], [], [], [left, right], [], [], 300, [], drawnNear(wallBetween), [], inkBandProbe(img, MM_PER_PX));
  const [w] = between(walls);
  assert.ok(w, JSON.stringify(walls));
  assert.equal(w.thicknessMm, 180);
  assert.ok(Math.abs(w.x1 - 3090) <= 10, `centre on the ink's middle, was ${w.x1}`);
});

test('without the picture the wall stays as the reader made it (100 mm, outside the first room)', () => {
  const { walls } = toPlanWalls([], [], [], [left, right], [], [], 300, [], drawnNear(wallBetween), []);
  const [w] = between(walls);
  assert.equal(w.thicknessMm, 100);
});

test('a wall whose ink is not clear keeps what it was read as', () => {
  // The ink is broken up: drawn on only a third of the wall's length, so no band holds along most of it.
  const broken = (x: number, y: number) => wallBetween(x, y) && y < 1400;
  const img = sheet(broken);
  const { walls } = toPlanWalls([], [], [], [left, right], [], [], 300, [], drawnNear(wallBetween), [], inkBandProbe(img, MM_PER_PX));
  const [w] = between(walls);
  assert.equal(w.thicknessMm, 100);
});

test('the stretch across a window goes with the wall it continues, so the run stays straight', () => {
  // Three pieces of one wall as the reader leaves them: solid, across a window (white on the picture), solid.
  const withWindow = (x: number, y: number) => wallBetween(x, y) && (y < 1600 || y >= 2400);
  const img = sheet(withWindow);
  const piece = (y1: number, y2: number) => ({ x1: 3050, y1, x2: 3050, y2, thicknessMm: 100 });
  const walls = [piece(200, 1600), piece(1600, 2400), piece(2400, 3800)];
  fitToInk(walls, inkBandProbe(img, MM_PER_PX), []);
  for (const w of walls) assert.ok(Math.abs(w.x1 - 3090) <= 10 && w.thicknessMm === 180, `every piece on the ink, was ${JSON.stringify(w)}`);
});
