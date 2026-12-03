/**
 * A wall drawn in 3D (beslut 3 dec): it starts on the face it is near, runs square to it, and steps by 50 mm.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endAt, startAt, wallLines } from '../../src/components/floormap/3d/utils/wallDraw';
import type { FloorMapShape } from '../../src/components/floormap/types';

const west = { id: 'w', type: 'wall', thicknessMM: 120, coordinates: { x1: 0, y1: 0, x2: 0, y2: 4000 } } as unknown as FloorMapShape;

test('near a wall it starts on the face, at a whole 50 mm along it', () => {
  const s = startAt({ x: 150, z: 2013 }, wallLines([west]));
  assert.deepEqual(s.at, { x: 60, z: 2000 });
});

test('the end runs square to the wall and steps by 50, or takes the typed length', () => {
  const s = startAt({ x: 150, z: 2000 }, wallLines([west]));
  const run = endAt(s, { x: 60 + 1218, z: 2090 }, null);
  assert.equal(run.length, 1200);
  assert.ok(Math.abs(run.end.x - 1260) < 1e-6 && Math.abs(run.end.z - 2000) < 1e-6);
  assert.equal(endAt(s, { x: 900, z: 2000 }, 1234).length, 1234);
});

test('far from walls it starts on the grid, with the home\'s directions', () => {
  const s = startAt({ x: 2023, z: 977 }, wallLines([west]));
  assert.deepEqual(s.at, { x: 2000, z: 1000 });
  const run = endAt(s, { x: 2010, z: 2480 }, null);
  assert.ok(Math.abs(run.end.x - 2000) < 1e-6 && Math.abs(run.end.z - 2500) < 1e-6);
});
