/**
 * The box that selects in 3D and Mät in 3D (dom 11 dec, kort box-select-in-3d-2026-12-11; beslut linjalen 10 dec).
 *
 *   B1 Hyllorna  three shelves on a wall in the box → the three shelves, nothing else
 *   B2 Riktning  left to right takes what lies wholly inside, right to left what the box touches
 *   B3 Bakom     a thing behind the camera, or behind a wall from the eye, is not taken
 *   B4 Möbeln    a part brings its whole möbel; in the möbel view the parts are taken
 *   M1 Fäster    a measure holds to a box corner and the middle of an edge, and a wall's face end at the top
 *   M2 Shift     the end keeps one direction
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import type { SceneObject } from '@/components/floormap/3d/utils/sceneObjects';
import { boxPicks, withWholeFurniture, type P3 } from '@/components/floormap/3d/utils/boxSelect';
import { alongOneWay, distanceMM, measurePoints, nearestPoint } from '@/components/floormap/3d/utils/measureSnap';

const thing = (id: string, x: number, z: number, bottom: number, w = 800, d = 250, h = 18, rot = 0): SceneObject =>
  ({ id, centerX: x, centerY: z, width: w, depth: d, height: h, bottom, rotationDeg: rot, color: null, surface: 'paper', footprint: null }) as unknown as SceneObject;

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1, y1, x2, y2 }, thicknessMM: 100, heightMM: 2400 }) as unknown as FloorMapShape;

// Looking at the wall z = 0 from the room (z > 0): screen x = world x / 10, screen y = (3000 − height) / 10.
const front = (p: P3) => ({ x: p.x / 10 + 500, y: (3000 - p.y) / 10, behind: p.z > 6000 });
const eye: P3 = { x: 0, y: 1500, z: 6000 };
const backWall = wall('w', -3000, 0, 3000, 0);
const shelves = [thing('s1', 0, 175, 800), thing('s2', 0, 175, 1200), thing('s3', 0, 175, 1600)];

test('B1 three shelves on a wall: the box takes the three shelves', () => {
  const rect = { x1: 400, y1: 100, x2: 600, y2: 250 };
  assert.deepEqual(boxPicks(shelves, rect, false, front, eye, [backWall]), ['s1', 's2', 's3']);
});

test('B2 left to right takes only what lies wholly inside; right to left what it touches', () => {
  // Over the middle of the shelves only: their ends stick out.
  const rect = { x1: 480, y1: 100, x2: 520, y2: 250 };
  assert.deepEqual(boxPicks(shelves, rect, false, front, eye, [backWall]), []);
  assert.deepEqual(boxPicks(shelves, rect, true, front, eye, [backWall]), ['s1', 's2', 's3']);
  // Around the top two only.
  const top = { x1: 400, y1: 100, x2: 600, y2: 200 };
  assert.deepEqual(boxPicks(shelves, top, false, front, eye, [backWall]), ['s2', 's3']);
});

test('B3 behind the camera or behind a wall: not taken', () => {
  const rect = { x1: 0, y1: 0, x2: 2000, y2: 2000 };
  const behindCam = thing('b', 0, 7000, 0, 600, 600, 900);
  assert.deepEqual(boxPicks([behindCam], rect, true, front, eye, []), []);
  // A cabinet in the next room, on the other side of the wall the eye looks at.
  const nextRoom = thing('n', 0, -1000, 0, 600, 600, 900);
  assert.deepEqual(boxPicks([nextRoom], rect, true, front, eye, [backWall]), []);
  assert.deepEqual(boxPicks([nextRoom], rect, true, front, eye, []), ['n']);
});

test('B4 a part brings its möbel; the möbel view takes the parts', () => {
  const shapes = [
    { id: 'a', groupId: 'g' },
    { id: 'b', groupId: 'g' },
    { id: 'c', groupId: 'g', locked: true },
    { id: 'x' },
  ] as unknown as FloorMapShape[];
  assert.deepEqual(withWholeFurniture(['a'], shapes, false).sort(), ['a', 'b']);
  assert.deepEqual(withWholeFurniture(['a'], shapes, true), ['a']);
  assert.deepEqual(withWholeFurniture(['x'], shapes, false), ['x']);
});

test('M1 a measure holds to corners, edge middles and a wall face at the top', () => {
  const pts = measurePoints([thing('s', 0, 175, 800)], [backWall]);
  const has = (p: P3) => pts.some((q) => Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6 && Math.abs(q.z - p.z) < 1e-6);
  assert.ok(has({ x: -400, y: 800, z: 50 }), 'corner');
  assert.ok(has({ x: 0, y: 818, z: 300 }), 'middle of the front top edge');
  assert.ok(has({ x: 3000, y: 2400, z: 50 }), 'the wall face end at the top (room side)');
  // The pointer 5 px from the top front-left corner holds to it; 30 px away holds nothing.
  const corner = { x: -400, y: 818, z: 300 };
  const at = front(corner);
  const held = nearestPoint(pts, { x: at.x + 5, y: at.y }, front)!;
  assert.deepEqual([Math.round(held.x), Math.round(held.y)], [-400, 818]);
  assert.equal(nearestPoint(pts, { x: at.x + 300, y: at.y + 300 }, front), null);
});

test('M2 Shift keeps the measure one way; the distance is in whole mm', () => {
  const from = { x: 0, y: 818, z: 175 };
  assert.deepEqual(alongOneWay(from, { x: 30, y: 1200, z: 160 }), { x: 0, y: 1200, z: 175 });
  assert.equal(distanceMM(from, { x: 0, y: 1200, z: 175 }), 382);
});
