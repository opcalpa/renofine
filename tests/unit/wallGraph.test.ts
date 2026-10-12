/**
 * The wall graph turns centreline walls into rooms. These pin the cases that
 * broke on real plans (12 Oct 2026): a T-junction, a wall drawn across
 * another, a loose half-wall, and the room measured to the walls' inner faces.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import type { FloorMapShape } from '@/components/floormap/types';

const PX_PER_MM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PX_PER_MM } });

let n = 0;
/** A wall between two points given in mm, 100 mm thick unless said otherwise. */
const wall = (x1: number, y1: number, x2: number, y2: number, thicknessMM = 100): FloorMapShape =>
  ({
    id: `w${++n}`,
    type: 'wall',
    planId: 'p',
    coordinates: { x1: x1 * PX_PER_MM, y1: y1 * PX_PER_MM, x2: x2 * PX_PER_MM, y2: y2 * PX_PER_MM },
    thicknessMM,
  }) as FloorMapShape;

/** Areas of the detected rooms in m², measured at the centreline, smallest first. */
const roomsM2 = (shapes: FloorMapShape[]) =>
  getWallGraph(shapes, 'p')
    .faces.map((f) => f.area / (PX_PER_MM * PX_PER_MM) / 1e6)
    .sort((a, b) => a - b);

const box = (w: number, h: number, t = 100) => [wall(0, 0, w, 0, t), wall(w, 0, w, h, t), wall(w, h, 0, h, t), wall(0, h, 0, 0, t)];

test('four walls in a ring make one room', () => {
  const rooms = roomsM2(box(4000, 3000));
  assert.equal(rooms.length, 1);
  assert.ok(Math.abs(rooms[0] - 12) < 0.01, `got ${rooms[0]}`);
});

test('the room is measured to the walls’ inner faces, not the centreline', () => {
  const face = getWallGraph(box(4000, 3000, 200), 'p').faces[0];
  const innerM2 = face.innerArea / (PX_PER_MM * PX_PER_MM) / 1e6;
  // 200 mm walls: 100 mm in from each side → 3 800 × 2 800.
  assert.ok(Math.abs(innerM2 - 3.8 * 2.8) < 0.02, `inner ${innerM2}`);
});

test('a wall from one side to the other splits the room in two', () => {
  const rooms = roomsM2([...box(4000, 3000), wall(1500, 0, 1500, 3000)]);
  assert.equal(rooms.length, 2);
  assert.ok(Math.abs(rooms[0] - 4.5) < 0.01 && Math.abs(rooms[1] - 7.5) < 0.01, rooms.join(', '));
});

test('a wall ending on the middle of another (T-junction) splits the room', () => {
  // The partition's ends land on the middle of the left and right walls, not on a corner.
  const shapes = [...box(4000, 3000), wall(0, 1000, 4000, 1000)];
  const rooms = roomsM2(shapes);
  assert.equal(rooms.length, 2, rooms.join(', '));
});

test('a wall drawn past the outer wall still splits the room (crossing)', () => {
  const rooms = roomsM2([...box(4000, 3000), wall(2000, -500, 2000, 3500)]);
  assert.equal(rooms.length, 2, rooms.join(', '));
});

test('a loose half-wall inside a room does not create a room', () => {
  const rooms = roomsM2([...box(4000, 3000), wall(2000, 0, 2000, 1200)]);
  assert.equal(rooms.length, 1, rooms.join(', '));
});

test('an open ring (one wall missing) is not a room', () => {
  const [a, b, c] = box(4000, 3000);
  assert.equal(roomsM2([a, b, c]).length, 0);
});

test('two rooms side by side share their wall', () => {
  const shapes = [...box(7000, 3000), wall(4000, 0, 4000, 3000)];
  const rooms = roomsM2(shapes);
  assert.equal(rooms.length, 2);
  assert.ok(Math.abs(rooms[0] - 9) < 0.01 && Math.abs(rooms[1] - 12) < 0.01, rooms.join(', '));
});
