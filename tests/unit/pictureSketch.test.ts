/**
 * Photos and sketches through the picture rung (BACKLOG picture-import-walls-only-where-drawn,
 * night of 18–19 Oct 2026, seven hand-drawn plans): the vision model's room labels are taken as
 * rooms in any words, sizes written as two sides scale the plan, a name printed on furniture
 * moves to the room around it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oversizeSeeds, readPicturePlan, seedsFromTexts, sizeM2, splitLabel, totalM2FromTexts, typicalMmPerPx } from '@/lib/rasterPlan/picturePlan';
import { seedRooms } from '@/lib/rasterPlan/seeds';
import type { RasterImage } from '@/lib/rasterPlan/lines';

/** White paper with a grey ramp along the bottom row, so the ink threshold falls between ink and paper as on a scan. */
function blank(width: number, height: number): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let x = 0; x < width; x++) {
    const i = ((height - 1) * width + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round((x / width) * 255);
  }
  return { width, height, data };
}
function ink(img: RasterImage, x0: number, y0: number, x1: number, y1: number) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * img.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 20;
    }
}
function strokeRect(img: RasterImage, x0: number, y0: number, x1: number, y1: number, t = 2) {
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
  assert.deepEqual(splitLabel('Sovrum 13,1'), { name: 'Sovrum', m2: 13.1 });
  assert.deepEqual(splitLabel('Sovrum 2'), { name: 'Sovrum 2' });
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

test("a name printed on a piece of furniture names the room around it", () => {
  const img = blank(300, 300);
  strokeRect(img, 60, 60, 240, 240); // the room, on a sheet with paper around it
  strokeRect(img, 130, 130, 170, 170); // a table, the name written on it
  strokeRect(img, 190, 80, 230, 110); // a second piece, so the room is not just the frame
  const plan = seedRooms(img, [{ name: 'Living', x: 150, y: 150 }], { straighten: false });
  const living = plan.rooms.find((r) => r.name === 'Living' && !r.unnamed);
  assert.ok(living, 'the room keeps the name');
  assert.ok(living.areaPx > 10 * 1600, `living is the room, not the table (${living.areaPx} px)`);
  assert.equal(plan.rooms.filter((r) => r.unnamed).length, 0);
});

test('a name on furniture in a room another name took starts again beside the piece and shares the floor', () => {
  const img = blank(400, 300);
  strokeRect(img, 40, 40, 360, 260); // one open room: kitchen and family room
  strokeRect(img, 90, 120, 150, 170); // the island, KITCHEN written on it
  const plan = seedRooms(img, [{ name: 'Kitchen', x: 120, y: 145 }, { name: 'Family', x: 300, y: 150 }], { straighten: false });
  const kitchen = plan.rooms.find((r) => r.name === 'Kitchen');
  assert.ok(kitchen && kitchen.areaPx > 4 * 60 * 50, `the kitchen is the floor around the island (${kitchen?.areaPx} px)`);
  assert.ok(plan.rooms.some((r) => r.name === 'Family' && r.areaPx > 4 * 60 * 50));
});

test('a WC written in the bowl names the small room around it', () => {
  const img = blank(400, 300);
  strokeRect(img, 40, 40, 360, 260); // the flat
  ink(img, 310, 40, 311, 90); // a WC in the corner, closed: 2 % of the sheet
  ink(img, 310, 90, 360, 91);
  strokeRect(img, 325, 52, 343, 72); // the bowl, "WC" written in it
  const plan = seedRooms(img, [{ name: 'Hall', x: 150, y: 150 }, { name: 'WC', x: 334, y: 62 }], { straighten: false, minRoomShare: 0.05 }); // too small to be a room on its own
  const wc = plan.rooms.find((r) => r.name === 'WC' && !r.unnamed);
  assert.ok(wc && wc.areaPx > 1500, `the WC is its room, not the bowl (${wc?.areaPx} px)`);
});

test('a WC that grew out through its door into the hall is cut at the door; the hall is its own room', () => {
  const img = blank(800, 600); // big enough that a door is narrower than the growth's widest clearance
  strokeRect(img, 40, 40, 360, 260); // the flat, 25 mm per px
  ink(img, 100, 40, 101, 100); // the WC, 1.5 × 1.5 m, door 750 mm into the hall below
  ink(img, 40, 100, 60, 101);
  ink(img, 90, 100, 101, 101);
  ink(img, 180, 40, 181, 260); // the bedroom beyond a closed wall
  const seeds = [{ name: 'WC', x: 70, y: 70 }, { name: 'Sovrum', x: 270, y: 150 }];
  const before = readPicturePlan(img, seeds, { writtenMmPerPx: 25, noSplit: true });
  assert.ok(before.rooms.find((r) => r.name === 'WC')!.m2 > 10, 'without the cut the WC takes the hall');
  const picture = readPicturePlan(img, seeds, { writtenMmPerPx: 25 });
  const wc = picture.rooms.find((r) => r.name === 'WC' && !r.unnamed)!;
  assert.ok(wc.m2 > 1 && wc.m2 < 4, `the WC is the WC (${wc.m2.toFixed(1)} m²)`);
  const hall = picture.rooms.filter((r) => r.unnamed);
  assert.equal(hall.length, 1);
  assert.ok(hall[0].m2 > 8, `the hall is a room of its own (${hall[0].m2.toFixed(1)} m²)`);
});

test('a combined name is as large as its parts: "Vardagsrum/Kök" of 43 m² is not oversize', () => {
  const room = (name: string, m2: number, seed: number) => ({ name, unnamed: false, points: [], areaPx: m2 * 1e6 / 625, seed });
  const out = oversizeSeeds({ rooms: [room('Vardagsrum/Kök', 43, 0), room('Tvätt', 20, 1), room('Balkong', 60, 2)] }, 25);
  assert.deepEqual(out.map((o) => o.seed), [1]);
});

test('a closed room nobody named, in the corner of the plan, is a room; a bed against the facade is not', () => {
  const img = blank(400, 300);
  strokeRect(img, 20, 20, 380, 280); // the flat
  ink(img, 200, 20, 202, 280); // wall between the two named rooms
  ink(img, 300, 20, 302, 120); // a closet-sized room in the far corner, closed
  ink(img, 300, 118, 380, 120);
  strokeRect(img, 22, 120, 80, 200); // a bed against the facade in the left room
  const picture = readPicturePlan(img, [{ name: 'Sovrum', x: 110, y: 100 }, { name: 'Kök', x: 240, y: 220 }], { writtenMmPerPx: 25 });
  const unnamed = picture.rooms.filter((r) => r.unnamed);
  assert.equal(unnamed.length, 1, `one unnamed room (${unnamed.map((r) => r.m2.toFixed(1)).join(', ')})`);
  assert.ok(unnamed[0].m2 > 1 && unnamed[0].m2 < 8, `the corner room, not the bed (${unnamed[0].m2.toFixed(1)} m²)`);
});
