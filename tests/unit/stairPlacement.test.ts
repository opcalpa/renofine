/**
 * Where a stair lands (blind review 19 okt): along the room's long side, moved in off the
 * walls; the row knows when it still runs through a wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossesAWall, footprintCorners, stairPlacementIn } from '@/components/floormap/editor/objects/stairPlacement';

// A hall 5 m × 2 m (world units of 10 mm), long side along x.
const hall = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 200 }, { x: 0, y: 200 }];
const straight = { w: 100, d: 405 };

test('a straight stair runs along the hall, not across it', () => {
  const p = stairPlacementIn(hall, { x: 250, y: 100 }, straight);
  // Its run is its own y: turned a quarter, it lies along x.
  assert.equal(Math.abs(p.rotation), 90);
  const xs = footprintCorners(p.center, p.rotation, straight).map((c) => c.x);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 400);
});

test('dropped by a wall, it is moved in so it lies inside the room', () => {
  const p = stairPlacementIn(hall, { x: 480, y: 10 }, straight);
  for (const c of footprintCorners(p.center, p.rotation, straight)) {
    assert.ok(c.x >= -1e-6 && c.x <= 500 + 1e-6 && c.y >= -1e-6 && c.y <= 200 + 1e-6, `${c.x},${c.y}`);
  }
});

test('of the two ways along the long side, the one nearest the wall it was turned by', () => {
  assert.equal(stairPlacementIn(hall, { x: 250, y: 100 }, straight, 80).rotation, 90);
  assert.equal(stairPlacementIn(hall, { x: 250, y: 100 }, straight, -80).rotation, -90);
});

test('longer than the room: centred along it', () => {
  const p = stairPlacementIn([{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 0, y: 200 }], { x: 20, y: 100 }, straight);
  assert.ok(Math.abs(p.center.x - 150) < 1e-6);
});

test('a wall through the footprint is found; walls around it are not', () => {
  const walls = [
    { x1: -6, y1: -6, x2: 506, y2: -6 },
    { x1: 506, y1: -6, x2: 506, y2: 206 },
  ];
  const inside = stairPlacementIn(hall, { x: 250, y: 100 }, straight);
  assert.equal(crossesAWall(footprintCorners(inside.center, inside.rotation, straight), walls), false);
  // Laid across the hall, the 4 m stair passes the top wall.
  assert.equal(crossesAWall(footprintCorners({ x: 250, y: 100 }, 0, straight), walls), true);
});
