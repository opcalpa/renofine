/**
 * Möblerat förslag: the photos' furniture stood out in its room by one set of rules, for every room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnishLayout, inside, openStretches, overlaps, type FurnishOpening, type Pt } from '../../src/components/floormap/photos/furnishLayout';

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const BED = { libraryId: 'furniture_bed_double', width: 1600, depth: 2000 };
const SOFA = { libraryId: 'furniture_sofa_3', width: 2100, depth: 900 };
const box = (c: Pt, w: number, d: number, rot: number): Pt[] => {
  const r = (rot * Math.PI) / 180, u = { x: Math.cos(r), y: Math.sin(r) }, n = { x: -u.y, y: u.x };
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: c.x + (u.x * a * w) / 2 + (n.x * b * d) / 2, y: c.y + (u.y * a * w) / 2 + (n.y * b * d) / 2 }));
};

test('a bed in a bedroom stands with its head to the long wall, inside the room, not under the window', () => {
  // 5 × 3.5 m; the window in the long top wall, the door in the right wall.
  const room = rect(0, 0, 5000, 3500);
  const openings: FurnishOpening[] = [
    { a: { x: 2000, y: 0 }, b: { x: 3000, y: 0 }, kind: 'window' },
    { a: { x: 5000, y: 2400 }, b: { x: 5000, y: 3300 }, kind: 'door' },
  ];
  const [bed] = furnishLayout(room, openings, [], [BED]);
  assert.ok(bed, 'the bed is placed');
  const b = box(bed.center, BED.width, BED.depth, bed.rotation);
  assert.ok(b.every((p) => p.x >= -1 && p.x <= 5001 && p.y >= -1 && p.y <= 3501), 'inside the room');
  assert.ok(Math.abs(bed.center.y - (3500 - 1010)) < 5, `head to the bottom long wall, not under the window (y ${bed.center.y})`);
  assert.equal(bed.againstWall, true);
});

test('nothing stands in a door\'s way, or on what is already there', () => {
  const room = rect(0, 0, 4000, 3000);
  const door: FurnishOpening = { a: { x: 1500, y: 3000 }, b: { x: 2400, y: 3000 }, kind: 'door' };
  const existing = rect(0, 0, 1200, 600);
  const placed = furnishLayout(room, [door], [existing], [SOFA, { libraryId: 'furniture_wardrobe', width: 1000, depth: 600 }]);
  assert.equal(placed.length, 2);
  const doorway = rect(1400, 2100, 2500, 3000);
  for (const p of placed) {
    const w = p.libraryId.includes('sofa') ? SOFA : { width: 1000, depth: 600 };
    const b = box(p.center, w.width, w.depth, p.rotation);
    assert.ok(!overlaps(b, doorway), `${p.libraryId} clear of the door`);
    assert.ok(!overlaps(b, existing), `${p.libraryId} clear of what stands there`);
  }
});

test('a living room: sofa on the long wall, coffee table in front, table where it is open, chairs round it', () => {
  const room = rect(0, 0, 6000, 4500);
  const things = [SOFA, { libraryId: 'furniture_coffee_table', width: 1100, depth: 600 }, { libraryId: 'furniture_dining_table', width: 1400, depth: 900 }, ...Array.from({ length: 6 }, () => ({ libraryId: 'furniture_chair', width: 450, depth: 450 }))];
  const placed = furnishLayout(room, [], [], things);
  const ids = placed.map((p) => p.libraryId);
  assert.ok(ids.includes('furniture_sofa_3') && ids.includes('furniture_coffee_table') && ids.includes('furniture_dining_table'));
  assert.equal(ids.filter((i) => i === 'furniture_chair').length, 4, 'no more chairs than the table seats');
  const sofa = placed.find((p) => p.libraryId === 'furniture_sofa_3')!;
  const coffee = placed.find((p) => p.libraryId === 'furniture_coffee_table')!;
  assert.ok(Math.hypot(sofa.center.x - coffee.center.x, sofa.center.y - coffee.center.y) < 1200, 'the coffee table in front of the sofa');
  for (const p of placed) assert.ok(inside(p.center, room));
});

test('a thing that fits nowhere is left out, never squeezed in', () => {
  assert.deepEqual(furnishLayout(rect(0, 0, 1500, 1500), [], [], [BED]), []);
});

test('a side of the room with no wall is a way through: nothing stands against it', () => {
  const room = rect(0, 0, 5000, 4000);
  // Walls on three sides; the top (y 0) is open to the kitchen.
  const walls = [
    { a: { x: 5000, y: 0 }, b: { x: 5000, y: 4000 }, half: 50 },
    { a: { x: 5000, y: 4000 }, b: { x: 0, y: 4000 }, half: 50 },
    { a: { x: 0, y: 4000 }, b: { x: 0, y: 0 }, half: 50 },
  ];
  const open = openStretches(room, walls);
  assert.equal(open.length, 1);
  const [sofa] = furnishLayout(room, open, [], [SOFA]);
  assert.ok(sofa.center.y > 900 + 450, `the sofa not against the open side (y ${sofa.center.y})`);
});

test('a living room open to the kitchen: the sofa steps aside so the dining table and its chairs fit (Gotlandsgatan 13 dec)', () => {
  // 5.1 × 3.9 m; the whole top side open to the kitchen, the hall's opening on the left, two windows on the right.
  const room = rect(0, 0, 5127, 3908);
  const openings: FurnishOpening[] = [
    { a: { x: 0, y: 0 }, b: { x: 5127, y: 0 }, kind: 'passage' },
    { a: { x: 0, y: 300 }, b: { x: 0, y: 1500 }, kind: 'passage' },
    { a: { x: 5127, y: 300 }, b: { x: 5127, y: 900 }, kind: 'window' },
    { a: { x: 5127, y: 2000 }, b: { x: 5127, y: 3000 }, kind: 'window' },
  ];
  const CHAIR = { libraryId: 'furniture_chair', width: 450, depth: 500 };
  const placed = furnishLayout(room, openings, [], [
    SOFA,
    { libraryId: 'furniture_coffee_table', width: 1100, depth: 600 },
    { libraryId: 'furniture_dining_table', width: 1400, depth: 900 },
    CHAIR, CHAIR, CHAIR, CHAIR,
  ]);
  const ids = placed.map((p) => p.libraryId);
  assert.ok(ids.includes('furniture_sofa_3'), 'the sofa stands');
  assert.ok(ids.includes('furniture_dining_table'), `the dining table stands: ${ids.join(', ')}`);
  assert.ok(ids.filter((i) => i === 'furniture_chair').length >= 2, 'chairs round it');
});

test('a chair without a dining table stands at the desk, in front of it, inside the room (kort furnish-desk-chair-small-table)', () => {
  const room = rect(0, 0, 4000, 3000);
  const DESK = { libraryId: 'furniture_desk', width: 1200, depth: 600 };
  const CHAIR = { libraryId: 'furniture_chair', width: 450, depth: 500 };
  const placed = furnishLayout(room, [], [], [DESK, CHAIR]);
  const desk = placed.find((p) => p.libraryId === 'furniture_desk');
  const chair = placed.find((p) => p.libraryId === 'furniture_chair');
  assert.ok(desk && chair, `both stand: ${placed.map((p) => p.libraryId).join(', ')}`);
  const d = Math.hypot(chair.center.x - desk.center.x, chair.center.y - desk.center.y);
  assert.ok(d > 300 && d < 700, `at the desk, ${Math.round(d)} mm from its middle`);
  assert.ok(inside(chair.center, room));
  // Two chairs and no table: one at the desk, the other waits.
  assert.equal(furnishLayout(room, [], [], [DESK, CHAIR, CHAIR]).filter((p) => p.libraryId === 'furniture_chair').length, 1);
});
