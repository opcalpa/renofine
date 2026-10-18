/**
 * Photos and sketches through the picture rung (BACKLOG picture-import-walls-only-where-drawn,
 * night of 18–19 Oct 2026, seven hand-drawn plans): the vision model's room labels are taken as
 * rooms in any words, sizes written as two sides scale the plan, a name printed on furniture
 * moves to the room around it, and one room named twice is one room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedsFromTexts, sizeM2, splitLabel, totalM2FromTexts, typicalMmPerPx } from '@/lib/rasterPlan/picturePlan';
import { mergeSameNamed, seedRooms } from '@/lib/rasterPlan/seeds';
import type { RasterImage } from '@/lib/rasterPlan/lines';

function blank(width: number, height: number): RasterImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
}
function ink(img: RasterImage, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * img.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 20;
    }
}
function strokeRect(img: RasterImage, x0: number, y0: number, x1: number, y1: number, t = 3) {
  ink(img, x0, y0, x1, y0 + t - 1);
  ink(img, x0, y1 - t + 1, x1, y1);
  ink(img, x0, y0, x0 + t - 1, y1);
  ink(img, x1 - t + 1, y0, x1, y1);
}

test('a size written as two sides is an area: feet, metres, millimetres', () => {
  assert.equal(sizeM2("10'x12'")?.m2, 11.1);
  assert.equal(sizeM2('8m × 6m')?.m2, 48);
  assert.equal(sizeM2('3,2 x 4,1 m')?.m2, 13.1);
  assert.equal(sizeM2('3200x4100')?.m2, 13.1);
  assert.equal(sizeM2(`5'x8'7½"`)?.m2, 4);
  assert.equal(sizeM2('18m x 25m'), undefined, 'a whole house is no room');
  assert.deepEqual(splitLabel("Bed Room 10'x12'"), { name: 'Bed Room', m2: 11.1 });
  assert.deepEqual(splitLabel('Sovrum 1 ca 11 m²'), { name: 'Sovrum 1', m2: 11 });
});

test("a room's two sides never pass for the flat's total", () => {
  assert.equal(totalM2FromTexts(['Double Garage 8m × 6m']), null);
  assert.equal(totalM2FromTexts(['HOUSE PLAN', '4 RoK ca 89 m²']), 89);
});

test("the vision model's labels are rooms in the sketch's own words; a PDF's texts still need a room word", () => {
  const texts = [
    { text: 'Den', x: 300, y: 300 },
    { text: 'Formal dining', x: 500, y: 300 },
    { text: 'Bedrm 2', x: 300, y: 500 },
    { text: 'Sit out', x: 500, y: 500 },
  ];
  assert.equal(seedsFromTexts(texts, 1000, 1000, { listed: true }).length, 4);
  assert.equal(seedsFromTexts(texts, 1000, 1000).length, 0);
});

test('names a room apart still belong to one plan when the plan fills the picture', () => {
  // Six rooms on a 430 px screenshot, each name ~140 px from the next: past a fifth of the diagonal.
  const at = [[160, 64], [303, 64], [246, 210], [105, 259], [278, 321], [130, 348]];
  const texts = at.map(([x, y], i) => ({ text: `Room ${String.fromCharCode(65 + i)}`, x, y }));
  assert.equal(seedsFromTexts(texts, 427, 443, { listed: true }).length, 6);
});

test('the typical-room guess scales the named rooms together, and needs two of them', () => {
  const room = (name: string, areaPx: number) => ({ name, unnamed: false, points: [], areaPx });
  // 11 + 22 m² over 3 300 px → 100 mm per px; a 1 m² pocket named "Living" barely moves it.
  assert.equal(Math.round(typicalMmPerPx({ rooms: [room('Bedroom', 1100), room('Living room', 2200)] })!), 100);
  assert.equal(typicalMmPerPx({ rooms: [room('Bedroom', 1100)] }), null);
  assert.equal(typicalMmPerPx({ rooms: [room('Den', 1100), room('Porch', 900)] }), null);
});

test('two regions with one name meeting in open floor become one; across a door they stay two', () => {
  const W = 10, H = 4;
  const label = new Int32Array(W * H);
  // Seeds 1 and 2 ("Kitchen") meet over a full column; 3 and 4 ("Bed") over one pixel.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) label[y * W + x] = x < 3 ? 1 : x < 5 ? 2 : x < 7 ? 3 : 4;
  for (let y = 1; y < H; y++) { label[y * W + 6] = 0; }
  mergeSameNamed(label, [{ name: 'Kitchen' }, { name: 'KITCHEN ' }, { name: 'Bed' }, { name: 'Bed' }], W, H, 3);
  assert.equal(label[4], label[0], 'one kitchen');
  assert.notEqual(label[7], label[5], 'two beds');
});

test("a name printed on a piece of furniture names the room around it", () => {
  const img = blank(200, 200);
  strokeRect(img, 10, 10, 190, 190); // the room
  strokeRect(img, 80, 80, 120, 120); // a table, the name written on it
  strokeRect(img, 140, 30, 180, 60); // a second piece, so the room is not just the frame
  const plan = seedRooms(img, [{ name: 'Living', x: 100, y: 100 }], { straighten: false });
  const living = plan.rooms.find((r) => r.name === 'Living' && !r.unnamed);
  assert.ok(living, 'the room keeps the name');
  assert.ok(living.areaPx > 10 * 1600, `living is the room, not the table (${living.areaPx} px)`);
  assert.equal(plan.rooms.filter((r) => r.unnamed).length, 0);
});
