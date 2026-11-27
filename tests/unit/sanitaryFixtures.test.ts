/**
 * PDF import, sanitary ware: a wall-hung toilet (rounded corners, ~300 × 450,
 * or two sides closed by an arch of curves) and a basin (a box with a drain)
 * come in as WC and Tvättställ even in a room the drawing does not name. A
 * revision cloud's scallops and a drain's quarter circles do not count as a
 * door swing. Millimetres.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFixtures, smallCircles, type FixtureInput, type FixtureLine } from '@/lib/vectorPlan/fixtureShapes';
import { findArches } from '@/lib/vectorPlan/fixtureArches';
import { hostWall } from '@/lib/vectorPlan/fixtureWall';
import { classifyFixture, classifyFixtures, looseCodeFixtures, readTwice } from '@/lib/vectorPlan/fixtures';
import type { DetectedRoom } from '@/lib/vectorPlan/rooms';

const line = (ax: number, ay: number, bx: number, by: number): FixtureLine => ({ ax, ay, bx, by, len: Math.hypot(bx - ax, by - ay), layer: '' });
const arc = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 });
/** A circle of radius r as four quarter curves, the way CAD exports it. */
const circle = (cx: number, cy: number, r: number) => [
  arc(cx, cy + r, cx + r, cy), arc(cx + r, cy, cx, cy - r), arc(cx, cy - r, cx - r, cy), arc(cx - r, cy, cx, cy + r),
];
const box = (x0: number, y0: number, x1: number, y1: number) => [line(x0, y0, x1, y0), line(x1, y0, x1, y1), line(x1, y1, x0, y1), line(x0, y1, x0, y0)];
const room: DetectedRoom = { points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }], areaMm2: 4e6 };
const input = (lines: FixtureLine[], arcs: FixtureInput['arcs'], extra: Partial<FixtureInput> = {}): FixtureInput => ({
  lines, wallLines: new Set(), walls: [], arcs, loops: [], rooms: [room], doors: [], ...extra,
});

test('a drain is a closed chain of small curves; a scallop drawn twice is not', () => {
  assert.equal(smallCircles(circle(500, 500, 20)).length, 1);
  assert.equal(smallCircles([arc(0, 0, 60, 0), arc(60, 0, 0, 0)]).length, 0);
  assert.equal(smallCircles(circle(500, 500, 200)).length, 0, 'a lamp-sized circle is no drain');
});

test('a 300 × 450 box with rounded corners is a wall-hung toilet, smaller than any cabinet', () => {
  // Back on the wall line (y = 1000), front corners rounded with r = 100.
  const lines = [line(1000, 1000, 1293, 1000), line(1000, 1000, 1000, 641), line(1293, 1000, 1293, 641), line(1100, 541, 1193, 541)];
  const arcs = [arc(1000, 641, 1100, 541), arc(1193, 541, 1293, 641)];
  const [f] = findFixtures(input(lines, arcs));
  assert.ok(f, 'found');
  assert.equal(f.rounded, true);
  assert.equal(classifyFixtures([f], [undefined])[0].kind, 'toilet');
});

test('the same box with square corners and no drain stays out (too small for a cabinet)', () => {
  assert.equal(findFixtures(input(box(1000, 541, 1293, 1000), [])).length, 0);
});

test('a hand basin: a small box with a bowl inside and a drain', () => {
  const lines = [...box(100, 400, 382, 835), ...box(160, 418, 364, 817)];
  const fx = findFixtures(input(lines, circle(262, 617, 21)));
  assert.equal(fx.length, 1, 'the bowl folds into the rim, it is not a divider');
  assert.equal(fx[0].drains, 1);
  assert.equal(classifyFixtures(fx, [undefined])[0].kind, 'basin');
});

test('two sides closed by an arch of curves (no straight front line) are a toilet', () => {
  const lines = [line(1080, 1000, 1080, 704), line(1440, 1000, 1440, 704), line(900, 1000, 1800, 1000)];
  const arcs = [arc(1440, 704, 1351, 544), arc(1351, 544, 1169, 544), arc(1169, 544, 1080, 704)];
  const arches = findArches(lines, arcs);
  assert.equal(arches.length, 1);
  assert.deepEqual([arches[0].x0, arches[0].x1, arches[0].y0, arches[0].y1], [1080, 1440, 544, 1000]);
  const [f] = findFixtures(input(lines, arcs));
  assert.equal(classifyFixtures([f], [undefined])[0].kind, 'toilet');
});

test('a round wall end with long sides is no toilet', () => {
  const lines = [line(0, 1000, 693, 1000), line(0, 1358, 693, 1358), line(0, 1000, 0, 1358)];
  const arcs = [arc(693, 1000, 872, 1179), arc(872, 1179, 693, 1358)];
  assert.equal(findArches(lines, arcs).length, 0);
});

test('a kitchen run outweighs its sink: the sink is a kitchen sink, not a washbasin', () => {
  const unit = { w: 600, h: 600, againstWall: true, inner: true, drains: 1, rounded: false };
  assert.equal(classifyFixture(unit, undefined, { kitchenRoom: true, wetRoom: true }).kind, 'kitchen_sink');
  assert.equal(classifyFixture(unit, 'Kök').kind, 'kitchen_sink');
});

test('a cloud scallop or a toilet corner a leaf away from a hinge does not hide a basin in a door swing', () => {
  const lines = [...box(100, 400, 382, 835), ...box(160, 418, 364, 817)];
  const drain = circle(262, 617, 21);
  // Threshold on x = 900, hinge at (900, 1100), leaf 900; the basin is within the leaf's reach on the left.
  const doors = [{ x1: 900, y1: 1100, x2: 900, y2: 200 }];
  const scallop = arc(150, 900, 180, 860);
  const toiletCorner = arc(200, 900, 300, 800);
  const swingRight = arc(900, 200, 1536, 464);
  assert.equal(findFixtures(input(lines, [...drain, scallop, toiletCorner, swingRight], { doors })).length, 1);
  const swingLeft = arc(900, 200, 264, 464);
  assert.equal(findFixtures(input(lines, [...drain, swingLeft], { doors })).length, 0, 'a real swing over it still hides it');
});

test('what the drawing says becomes the library object: a wall-hung toilet, a sink, a named appliance', () => {
  const toilet = { w: 293, h: 459, againstWall: true, inner: false, drains: 0, rounded: true };
  assert.equal(classifyFixture(toilet, undefined).objectId, 'plumbing_toilet_wall_hung');
  const sink = { w: 600, h: 600, againstWall: true, inner: true, drains: 1, rounded: false };
  assert.equal(classifyFixture(sink, 'Kök').kind, 'kitchen_sink');
  const unit = { w: 600, h: 600, againstWall: true, inner: true };
  assert.equal(classifyFixture(unit, 'Kök', { text: ['DW'] }).objectId, 'dishwasher');
  assert.equal(classifyFixture(unit, 'Kök', { text: ['RF'] }).objectId, 'refrigerator');
  assert.equal(classifyFixture(unit, 'Kök', { text: ['F'] }).objectId, 'freezer');
  assert.equal(classifyFixture(unit, 'Kök', { text: ['OWEN'] }).objectId, 'oven');
  assert.equal(classifyFixture(unit, 'Hall', { text: ['WASHING MACHINE'] }).objectId, 'plumbing_washing_machine');
  assert.equal(classifyFixture(unit, 'Kök', { text: ['MW'] }).objectId, undefined, 'no microwave in the library: a neutral appliance');
});

test('a wall-hung toilet is hosted by the wall behind its short side', () => {
  const toilet = { x: 1146, y: 770, w: 293, h: 459, rotationDeg: 90 as const, layer: '', room: 0, againstWall: true, inner: false, drains: 0, rounded: true };
  // Back wall along x at y = 1050 (face at 1000); side walls 300 mm away on both sides.
  const walls = [
    { x1: 500, y1: 1050, x2: 1800, y2: 1050, thicknessMm: 100 },
    { x1: 650, y1: 0, x2: 650, y2: 1000, thicknessMm: 100 },
    { x1: 1642, y1: 0, x2: 1642, y2: 1000, thicknessMm: 100 },
  ];
  const host = hostWall(toilet, walls);
  assert.equal(host?.wallIndex, 0);
  assert.equal(Math.round(host?.width ?? 0), 293);
  assert.equal(Math.round(host?.depth ?? 0), 459);
  assert.equal(hostWall({ ...toilet, rounded: false }, walls), null, 'a cabinet that size is never hosted across');
});

test('a code written in one box names that box only, not both halves of a box read as two', () => {
  // Gotlandsgatan 27 nov: one "ST" over two 300-wide halves became "ST ST".
  const half = (x: number) => ({ x, y: 300, w: 300, h: 600, room: 0, againstWall: true, picture: true });
  const kinds = classifyFixtures([half(150), half(450)], ['Kök'], [{ text: 'ST', x: 300, y: 300 }]);
  assert.equal(kinds.filter((k) => k.objectId === 'cleaning_cupboard').length, 1);
});

test('a broker picture: a hob drawn as its rings is a stove, the WC beside a drained basin is a WC', () => {
  // Gotlandsgatan 27 nov: 55 small circles in a 780 square read as a sink; the WC's tank and bowl read as a basin.
  const pic = { againstWall: true, inner: true, picture: true, rotationDeg: 0 as const, layer: '' };
  const kinds = classifyFixtures(
    [
      { ...pic, x: 0, y: 0, w: 782, h: 782, room: 0, drains: 55, rounded: true },
      { ...pic, x: 1000, y: 0, w: 600, h: 782, room: 0, drains: 1, rounded: true },
      { ...pic, x: 0, y: 3000, w: 464, h: 371, room: 1 },
      { ...pic, x: 0, y: 3600, w: 265, h: 570, room: 1, drains: 1, rounded: true },
    ],
    ['Kök', 'Badrum'],
  );
  assert.deepEqual(kinds.map((k) => k.kind), ['stove', 'kitchen_sink', 'toilet', 'basin']);
});

test("a laundry's dry sink stays a sink: a WC belongs in a bathroom", () => {
  const pic = { againstWall: true, inner: true, picture: true, rotationDeg: 0 as const, layer: '' };
  const kinds = classifyFixtures(
    [
      { ...pic, x: 0, y: 0, w: 441, h: 507, room: 0 },
      { ...pic, x: 0, y: 700, w: 400, h: 500, room: 0, drains: 1 },
    ],
    ['Tvättstuga'],
  );
  assert.equal(kinds.filter((k) => k.kind === 'toilet').length, 0);
});

test('one sink read as a chain of three overlapping boxes is one sink, the middle one kept', () => {
  const box = (x: number) => ({ x, y: 0, w: 600, h: 782 });
  const sink = { kind: 'kitchen_sink' as const };
  assert.deepEqual([...readTwice([box(0), box(174), box(348)], [sink, sink, sink])].sort(), [0, 2]);
  // Two boxes side by side (three G wardrobes) are three things.
  const g = { kind: 'wardrobe' as const };
  assert.equal(readTwice([{ x: 0, y: 0, w: 600, h: 700 }, { x: 600, y: 0, w: 600, h: 700 }], [g, g]).size, 0);
});

test('a code with no box around it stands where it is written, in the room it is in or nearest', () => {
  // Gotlandsgatan 27 nov: the hall's G is a cupboard walled in, not a box; it was dropped.
  const rooms = [{ points: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }] }, { points: [{ x: 4000, y: 0 }, { x: 7000, y: 0 }, { x: 7000, y: 3000 }, { x: 4000, y: 3000 }] }];
  const boxed = { x: 1000, y: 1000, w: 600, h: 600 };
  const loose = looseCodeFixtures([{ text: 'G', x: 1000, y: 1000 }, { text: 'G', x: 3400, y: 1500 }, { text: 'KÖK', x: 5000, y: 1000 }], [boxed], rooms);
  assert.equal(loose.length, 1, 'the boxed G and the room name add nothing');
  assert.deepEqual([loose[0].x, loose[0].y, loose[0].room], [3400, 1500, 0]);
});

test('a long box along a kitchen wall holding the sink is the counter, not an unknown box', () => {
  const pic = { againstWall: true, inner: true, picture: true, rotationDeg: 0 as const, layer: '' };
  const kinds = classifyFixtures(
    [
      { ...pic, x: 1000, y: 0, w: 1631, h: 782, room: 0, drains: 11, rounded: true },
      { ...pic, x: 1000, y: 0, w: 600, h: 782, room: 0, drains: 1, rounded: true },
    ],
    ['Kök'],
  );
  assert.deepEqual(kinds.map((k) => k.kind), ['kitchen_unit', 'kitchen_sink']);
});
