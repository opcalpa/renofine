/**
 * Flytta en vägg med ett grepp (dom 3 dec § 1.5): the room's inner measure on each side of a wall, and the move that
 * makes a typed one true.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { shiftForGap, shiftSteps, wallGaps, wallNormal } from '@/components/floormap/3d/utils/wallShift';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 100): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1, y1, x2, y2 }, thicknessMM }) as FloorMapShape;

// A room 4000 × 3000 (centre lines), walls 100 thick, and a partition at x = 2500.
const walls = [
  wall('north', 0, 0, 4000, 0),
  wall('east', 4000, 0, 4000, 3000),
  wall('south', 4000, 3000, 0, 3000),
  wall('west', 0, 3000, 0, 0),
  wall('mid', 2500, 0, 2500, 3000),
];

test('the inner measure on each side is face to face with the nearest wall across', () => {
  const mid = walls[4];
  const gaps = wallGaps(mid, walls);
  // mid runs +y, so its +1 normal points to -x (west): 2500 − 50 − 50 = 2400; east: 1500 − 100 = 1400.
  assert.deepEqual(wallNormal(mid), { x: -1, y: 0 });
  assert.deepEqual(gaps.find((g) => g.side === 1), { side: 1, mm: 2400, otherId: 'west' });
  assert.deepEqual(gaps.find((g) => g.side === -1), { side: -1, mm: 1400, otherId: 'east' });
});

test('a wall not standing across (no overlap along it) is not the room’s measure', () => {
  const short = wall('short', 1000, 5000, 1000, 6000);
  assert.deepEqual(wallGaps(walls[4], [...walls.slice(0, 4), walls[4], short]).length, 2);
  assert.equal(wallGaps(short, walls).length, 0);
});

test('a typed inner measure moves the wall by the difference, toward that side', () => {
  const gaps = wallGaps(walls[4], walls);
  const east = gaps.find((g) => g.side === -1)!;
  // East 1400 → 1600: the wall moves 200 away from the east wall, toward its +1 side (west).
  assert.equal(shiftForGap(east, 1600), 200);
  const west = gaps.find((g) => g.side === 1)!;
  assert.equal(shiftForGap(west, 2000), 400);
});

test('a drag goes in whole steps of 50 mm, in the scene’s or the plan’s units', () => {
  assert.equal(shiftSteps(124), 100);
  assert.equal(shiftSteps(126), 150);
  assert.equal(shiftSteps(12.6, 0.1), 150);
  assert.equal(shiftSteps(-24), -0);
});
