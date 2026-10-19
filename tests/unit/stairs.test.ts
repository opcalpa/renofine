/**
 * Stairs in line work (stairs.ts): a row of evenly spaced, equally long nosings is a flight at its
 * own size, the walking line's arrow says which way it climbs, and a tile grid (the same row
 * crossed by a second one) is no stair.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findStairs, type StairLine } from '@/lib/vectorPlan/stairs';

const line = (ax: number, ay: number, bx: number, by: number): StairLine => ({ ax, ay, bx, by, len: Math.hypot(bx - ax, by - ay) });

/** Ten nosings 1 000 mm wide, 270 mm apart, from y = 0 down. */
const nosings = () => Array.from({ length: 10 }, (_, i) => line(0, i * 270, 1000, i * 270));

test('a row of nosings is a flight at its own size', () => {
  const [s, ...rest] = findStairs(nosings());
  assert.equal(rest.length, 0);
  assert.equal(Math.round(s.across), 1000);
  assert.equal(Math.round(s.along), 2700);
  assert.equal(s.steps, 10);
  assert.equal(s.arrow, false);
});

test('the arrow at the bottom end makes it climb down the sheet', () => {
  const tip = { x: 500, y: 2400 };
  const arrow = [line(500, 0, 500, 2400), line(tip.x, tip.y, 420, 2280), line(tip.x, tip.y, 580, 2280)];
  const [s] = findStairs([...nosings(), ...arrow]);
  assert.equal(s.arrow, true);
  assert.equal(s.rotationDeg, 180);
});

test('nosings along y make a flight that runs along x', () => {
  const vertical = Array.from({ length: 8 }, (_, i) => line(i * 250, 0, i * 250, 900));
  const [s] = findStairs(vertical);
  assert.equal(s.rotationDeg % 180, 90);
  assert.equal(Math.round(s.across), 900);
});

test('a tile grid is no stair', () => {
  const rows = Array.from({ length: 8 }, (_, i) => line(0, i * 300, 1200, i * 300));
  const cols = Array.from({ length: 5 }, (_, i) => line(i * 300, 0, i * 300, 2100));
  assert.equal(findStairs([...rows, ...cols]).length, 0);
});

test('lines too far apart or too long are no stair', () => {
  assert.equal(findStairs(Array.from({ length: 8 }, (_, i) => line(0, i * 600, 1000, i * 600))).length, 0);
  assert.equal(findStairs(Array.from({ length: 8 }, (_, i) => line(0, i * 270, 3000, i * 270))).length, 0);
});
