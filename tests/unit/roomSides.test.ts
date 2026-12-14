/**
 * Dom 14 dec § 4b: the wall view shows a room's whole side. A rectangular room has four sides whatever steps,
 * niches and wall objects it has; a sloped wall is its own; an open stretch is part of its side.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomSides } from '@/components/floormap/elevation/roomSides';

const P = 1; // world units per mm

test('a rectangle has four sides, north east south west, at their full length', () => {
  const sides = roomSides([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], [], P);
  assert.deepEqual(sides.map((s) => s.facing), ['north', 'east', 'south', 'west']);
  assert.deepEqual(sides.map((s) => Math.round(s.lengthMm)), [4000, 3000, 4000, 3000]);
});

test('a niche in the north side stays one side: three parts, the niche 600 mm in', () => {
  // North side: 0–1500 at y 0, a niche 1500–2500 set back to y −600, 2500–4000 at y 0.
  const room = [
    { x: 0, y: 0 }, { x: 1500, y: 0 }, { x: 1500, y: -600 }, { x: 2500, y: -600 }, { x: 2500, y: 0 },
    { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 },
  ];
  const sides = roomSides(room, [], P);
  const north = sides.find((s) => s.facing === 'north')!;
  assert.equal(Math.round(north.lengthMm), 4000);
  assert.deepEqual(north.parts.map((p) => [Math.round(p.fromMm), Math.round(p.toMm), p.depthMm]), [[0, 1500, 0], [1500, 2500, 600], [2500, 4000, 0]]);
  // The niche's two 600 mm returns face east and west: parts of those sides, standing 600 mm out from neither.
  assert.equal(sides.filter((s) => s.facing !== 'slope').length, 4);
});

test('an L-shaped room has four sides, the inner corner as a step', () => {
  const room = [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 2000 }, { x: 2000, y: 2000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 }];
  const sides = roomSides(room, [], P);
  assert.equal(sides.length, 4);
  const south = sides.find((s) => s.facing === 'south')!;
  assert.equal(Math.round(south.lengthMm), 5000);
  assert.equal(south.parts.length, 2);
  // The longer stretch (y 2000, 3 000 mm) is the main plane; the stretch at y 4000 lies 2 000 mm further away.
  assert.deepEqual(south.parts.map((p) => p.depthMm).sort((a, b) => a - b), [0, 2000]);
});

test('a wall more than 10° off the axes is a side of its own', () => {
  const room = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }];
  const sides = roomSides(room, [], P);
  assert.equal(sides.filter((s) => s.facing === 'slope').length, 1);
  assert.equal(sides.length, 5);
});

test('a slightly crooked wall (5°) still belongs to its side', () => {
  const room = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000 + 260, y: 3000 }, { x: 0, y: 3000 }];
  assert.equal(roomSides(room, [], P).length, 4);
});

test('the parts know their walls, and an open stretch has none', () => {
  const room = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
  const walls = [{ id: 'n', x1: -50, y1: -50, x2: 4050, y2: -50, thicknessMM: 100 }];
  const sides = roomSides(room, walls, P);
  assert.deepEqual(sides.find((s) => s.facing === 'north')!.parts[0].wallIds, ['n']);
  assert.deepEqual(sides.find((s) => s.facing === 'south')!.parts[0].wallIds, []);
});

test('the side runs left to right as you face it: facing north, west is left', () => {
  const north = roomSides([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], [], P)[0];
  assert.ok(north.start.x < north.end.x);
});
