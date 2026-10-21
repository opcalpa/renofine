/**
 * planner-cad-basics-polish: perpendicular and extension snaps. A wall drawn
 * towards another meets it square when the pointer comes near the foot of the
 * square; past a wall's end the pointer finds that wall's own line.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';
import { extensionSnap, perpendicularSnap } from '@/components/floormap/editor/snapping/SnapEngine';

type WallLine = FloorMapShape & { coordinates: LineCoordinates };
const wall = (x1: number, y1: number, x2: number, y2: number): WallLine =>
  ({ id: `w${x1}${y1}${x2}${y2}`, type: 'wall', coordinates: { x1, y1, x2, y2 } }) as WallLine;

test('perpendicular: the pointer near the foot lands on it, square to the wall', () => {
  const lines = [wall(0, 0, 1000, 0)];
  const hit = perpendicularSnap({ x: 304, y: 6 }, { x: 300, y: 400 }, lines, 10);
  assert.ok(hit);
  assert.deepEqual(hit!.p, { x: 300, y: 0 });
  assert.equal(hit!.angle, 0);
});

test('perpendicular: far from the foot, or a foot past the wall end, is no snap', () => {
  const lines = [wall(0, 0, 1000, 0)];
  assert.equal(perpendicularSnap({ x: 340, y: 6 }, { x: 300, y: 400 }, lines, 10), null);
  assert.equal(perpendicularSnap({ x: 1200, y: 2 }, { x: 1200, y: 400 }, lines, 10), null);
});

test('extension: past the end, near the wall line, the point lands on the line with a guide from that end', () => {
  const lines = [wall(0, 0, 1000, 0)];
  const hit = extensionSnap({ x: 1500, y: 5 }, lines, 8, null);
  assert.ok(hit);
  assert.deepEqual(hit!.p, { x: 1500, y: 0 });
  assert.deepEqual(hit!.from, { x: 1000, y: 0 });
});

test('extension: on the wall itself it stays out of the way', () => {
  const lines = [wall(0, 0, 1000, 0)];
  assert.equal(extensionSnap({ x: 500, y: 3 }, lines, 8, null), null);
});

test('extension: works along a slanted wall, and with an angle lock the locked ray meets the line', () => {
  const lines = [wall(0, 0, 100, 100)];
  const free = extensionSnap({ x: 203, y: 197 }, lines, 8, null);
  assert.ok(free);
  assert.ok(Math.abs(free!.p.x - 200) < 1e-9 && Math.abs(free!.p.y - 200) < 1e-9);
  const locked = extensionSnap({ x: 300, y: 296 }, lines, 8, { anchor: { x: 0, y: 300 }, angle: 0 });
  assert.ok(locked);
  assert.ok(Math.abs(locked!.p.x - 300) < 1e-9 && Math.abs(locked!.p.y - 300) < 1e-9);
});
