/**
 * place-object-3d-outside-outer-wall: a click on a wall in 3D puts the object
 * on the wall's face in the room, never on the outside of the house.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { wallCrossedTo, wallSidePoint } from '@/components/floormap/3d/utils/wallPick';

const U = 0.1;
// Two rooms side by side, 0..4000 and 4000..8000 along x, 0..3000 along y; the south outer wall on y = 3000.
const room = (id: string, x0: number, x1: number) =>
  ({ id, type: 'room', coordinates: { points: [{ x: x0 * U, y: 0 }, { x: x1 * U, y: 0 }, { x: x1 * U, y: 3000 * U }, { x: x0 * U, y: 3000 * U }] } }) as unknown as FloorMapShape;
const kitchen = room('kitchen', 0, 4000);
const hall = room('hall', 4000, 8000);
const outer = { id: 'south', type: 'wall', coordinates: { x1: 0, y1: 3000 * U, x2: 8000 * U, y2: 3000 * U }, thicknessMM: 200 } as FloorMapShape;
const between = { id: 'mid', type: 'wall', coordinates: { x1: 4000 * U, y1: 0, x2: 4000 * U, y2: 3000 * U }, thicknessMM: 100 } as FloorMapShape;
const rooms = [kitchen, hall];

test('an outer wall seen from inside the kitchen: the cabinet goes inside, its back on the inner face', () => {
  const at = wallSidePoint(outer, { x: 2000 * U, y: 2900 * U }, { x: 2000 * U, y: 1000 * U }, rooms, null, 350, U)!;
  assert.ok(Math.abs(at.x - 2000 * U) < 1e-6);
  // Wall centre 3000, half 100, half the depth 175, one mm: 2724 from the north.
  assert.ok(Math.abs(at.y - 2724 * U) < 1e-6, String(at.y / U));
});

test('the same outer wall seen from outside (orbit round the house): still inside, the only side with a room', () => {
  const at = wallSidePoint(outer, { x: 2000 * U, y: 3100 * U }, { x: 2000 * U, y: 9000 * U }, rooms, null, 350, U)!;
  assert.ok(at.y < 3000 * U);
});

test('a wall between two rooms: the side the camera sees, unless the view is framed on the other room', () => {
  const fromKitchen = wallSidePoint(between, { x: 3950 * U, y: 1500 * U }, { x: 1000 * U, y: 1500 * U }, rooms, null, 600, U)!;
  assert.ok(fromKitchen.x < 4000 * U);
  const framedOnHall = wallSidePoint(between, { x: 3950 * U, y: 1500 * U }, { x: 1000 * U, y: 1500 * U }, rooms, 'hall', 600, U)!;
  assert.ok(framedOnHall.x > 4000 * U);
});

test('along the wall it stays where the click was, within the wall', () => {
  const at = wallSidePoint(outer, { x: 9000 * U, y: 2950 * U }, { x: 2000 * U, y: 1000 * U }, rooms, null, 350, U)!;
  assert.ok(Math.abs(at.x - 8000 * U) < 1e-6);
});

test('a ray over a wall cut to a stub meets the floor outside: the click counts on the wall it crossed', () => {
  const walls = [outer, between];
  const crossed = wallCrossedTo({ x: 2000 * U, y: 1000 * U }, { x: 2000 * U, y: 9000 * U }, walls, rooms)!;
  assert.equal(crossed.wall.id, 'south');
  assert.ok(Math.abs(crossed.at.y - 3000 * U) < 1e-6);
  // A floor point inside a room is a click on the floor.
  assert.equal(wallCrossedTo({ x: 2000 * U, y: 1000 * U }, { x: 6000 * U, y: 1000 * U }, walls, rooms), null);
});
