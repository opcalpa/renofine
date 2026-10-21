/**
 * Carl 21 okt: "Det du skrev in är det som står på ritningen, och det snickaren mäter på plats."
 * The room tool takes 2 400 × 3 100 as the inside; the plan wrote the centre lines (2 550). A length
 * is the face on the side it is written: the room's inside inward, the outside outward.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faceLengths, faceToCentreMm, wallFaceLengthMm } from '@/components/floormap/editor/geometry/faceLength';
import { dimensionLabels } from '@/components/floormap/editor/geometry/dimensionLabels';
import { dimensionRuns } from '@/components/floormap/editor/geometry/wallRun';
import type { FloorMapShape } from '@/components/floormap/types';

// World units: 1 = 10 mm.
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 150) =>
  ({ id, type: 'wall', thicknessMM, coordinates: { x1, y1, x2, y2 } }) as unknown as FloorMapShape;
const runOf = (w: FloorMapShape) => {
  const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
  return { ids: [w.id], a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 } };
};
const mm = (world: number) => Math.round(world * 10);

// The room tool's 2 400 × 3 100 inside with 150 mm walls: centre lines 2 550 × 3 250, clockwise.
const room = [
  wall('top', 0, 0, 255, 0),
  wall('right', 255, 0, 255, 325),
  wall('bottom', 255, 325, 0, 325),
  wall('left', 0, 325, 0, 0),
];

test('a room drawn 2 400 × 3 100 inside reads 2 400 and 3 100 inward, 2 700 and 3 400 outward', () => {
  const byId = Object.fromEntries(room.map((w) => [w.id, faceLengths(runOf(w), room)]));
  for (const id of ['top', 'bottom']) assert.deepEqual([mm(byId[id].front), mm(byId[id].back)], [2400, 2700], id);
  for (const id of ['right', 'left']) assert.deepEqual([mm(byId[id].front), mm(byId[id].back)], [3100, 3400], id);
});

test('each label on the plan writes the face it stands beside', () => {
  const labels = dimensionLabels(dimensionRuns(room, room), 1, [], [], (run) => faceLengths(run, room));
  assert.equal(labels.length, 4);
  for (const d of labels) {
    const inside = d.face === 'front'; // clockwise loop: the front faces the room
    const long = d.wallId === 'right' || d.wallId === 'left';
    const expected = long ? (inside ? '3 100 mm' : '3 400 mm') : inside ? '2 400 mm' : '2 700 mm';
    assert.equal(d.text.replace(/\s/g, ' '), expected.replace(/\s/g, ' '), `${d.wallId} ${d.face}`);
  }
  // Above the top wall is outside the room: its figure is the outside.
  assert.equal(labels.find((d) => d.wallId === 'top')?.face, 'back');
});

test('without face lengths the plan reads centre lines, as with "Mittlinjen"', () => {
  const labels = dimensionLabels(dimensionRuns(room, room), 1);
  assert.match(labels.find((d) => d.wallId === 'top')!.text, /^2\s550 mm$/);
});

test('a free wall reads its own length on both sides', () => {
  const w = wall('w', 0, 0, 300, 0);
  const f = faceLengths(runOf(w), [w]);
  assert.deepEqual([mm(f.front), mm(f.back)], [3000, 3000]);
});

test('a wall between two rooms reads each room\'s inside, from the side it is written', () => {
  // Two rooms side by side, the middle wall standing against the middles of the top and bottom walls.
  const walls = [
    wall('top', 0, 0, 500, 0),
    wall('bottom', 500, 300, 0, 300),
    wall('left', 0, 300, 0, 0),
    wall('right', 500, 0, 500, 300),
    wall('mid', 250, 0, 250, 300, 100),
  ];
  const f = faceLengths(runOf(walls[4]), walls);
  // 3 000 between centre lines less half of a 150 wall at each end, on both sides.
  assert.deepEqual([mm(f.front), mm(f.back)], [2850, 2850]);
});

test('a corner of two thicknesses takes half of the other wall', () => {
  const walls = [wall('a', 0, 0, 300, 0, 100), wall('b', 300, 0, 300, 200, 200)];
  const f = faceLengths(runOf(walls[0]), walls);
  // Inside the corner the 200 wall takes 100 mm; outside it adds 100 mm.
  assert.deepEqual([mm(f.front), mm(f.back)], [2900, 3100]);
});

test('walls that do not meet (an imported gap) read the centre line at that end', () => {
  const walls = [wall('a', 0, 0, 300, 0), wall('b', 306, 0, 306, 200)];
  const f = faceLengths(runOf(walls[0]), walls);
  assert.deepEqual([mm(f.front), mm(f.back)], [3000, 3000]);
});

test('typing 2 600 on the inside gives the centre line that makes the inside 2 600', () => {
  assert.equal(wallFaceLengthMm(room, 'top', 'front'), 2400);
  assert.equal(Math.round(faceToCentreMm(room, 'top', 'front', 2600)!), 2750);
  assert.equal(Math.round(faceToCentreMm(room, 'top', 'back', 2600)!), 2450);
});

test('a wall with the room on one side is read from the room: all four say what was typed', () => {
  const labels = dimensionLabels(dimensionRuns(room, room), 1, [], [], (run) => ({
    ...faceLengths(run, room),
    halfThickness: 7.5,
    roomSide: 'front',
  }));
  assert.deepEqual(labels.map((d) => d.text.replace(/\s/g, ' ')).sort(), ['2 400 mm', '2 400 mm', '3 100 mm', '3 100 mm']);
  assert.ok(labels.every((d) => d.face === 'front'));
});

test("the figure stands clear of a thick wall's face", () => {
  const top = [room[0]];
  const [thin] = dimensionLabels(dimensionRuns(top, top), 1, [], [], () => ({ front: 255, back: 255, halfThickness: 0 }));
  const [thick] = dimensionLabels(dimensionRuns(top, top), 1, [], [], () => ({ front: 255, back: 255, halfThickness: 7.5 }));
  assert.equal(Math.abs(thick.offsetY) - Math.abs(thin.offsetY), 7.5 + 3);
});
