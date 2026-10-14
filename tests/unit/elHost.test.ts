/**
 * PDF import, electrical: an outlet or switch drawn a hand off the wall lands
 * on the wall's face, at any wall angle, and an outlet takes the wall behind
 * its dome, not the one in front of it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elHost } from '@/lib/vectorPlan/fixtureWall';

const wall = (x1: number, y1: number, x2: number, y2: number, t = 100) => ({ x1, y1, x2, y2, thicknessMm: t });

test('a switch 250 mm off a wall face is hosted by that wall, on its side', () => {
  const h = elHost({ x: 2000, y: 300 }, undefined, 80, 45, [wall(0, 0, 4000, 0)]);
  assert.ok(h);
  assert.equal(h.wallIndex, 0);
  assert.ok(h.perpendicularOffset + 45 / 2 > 0, 'on the side the switch was drawn');
  assert.ok(Math.abs(h.distanceFromWallStart + 40 - 2000) < 1);
});

test('a slanted façade hosts its outlet', () => {
  const h = elHost({ x: 1000, y: 300 }, undefined, 80, 45, [wall(0, 0, 3000, 600)]);
  assert.ok(h, 'hosted');
  assert.ok(Math.abs(h.rotationDeg - (Math.atan2(600, 3000) * 180) / Math.PI) < 0.01);
});

test('an outlet takes the wall behind its dome', () => {
  // Two walls 2 m apart; the outlet sits by the lower one, its dome facing up into the room.
  const walls = [wall(0, 0, 4000, 0), wall(0, 600, 4000, 600)];
  const h = elHost({ x: 2000, y: 540 }, { x: 0, y: -1 }, 80, 45, walls);
  assert.equal(h?.wallIndex, 1);
});

test('nothing within reach: no host', () => {
  assert.equal(elHost({ x: 2000, y: 2000 }, undefined, 80, 45, [wall(0, 0, 4000, 0)]), null);
});
