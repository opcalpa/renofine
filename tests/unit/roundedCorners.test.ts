/**
 * Rounded corners flatten into an arc: a 1 000 square with one 200 corner
 * loses (1 − π/4)·r² of area (less the chords of 8 segments per quarter), a radius too big for its edges
 * shrinks to fit, and no radius leaves the polygon untouched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundPolygon } from '@/components/floormap/editor/geometry/roundedCorners';

const square = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }];
const area = (p: { x: number; y: number }[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

test('no radius: the same polygon', () => {
  assert.equal(roundPolygon(square, null), square);
  assert.equal(roundPolygon(square, [0, 0, 0, 0]), square);
});

test('one rounded corner cuts the corner by (1 − π/4)·r²', () => {
  const r = 200;
  const out = roundPolygon(square, [0, r, 0, 0]);
  const lost = 1_000_000 - area(out);
  assert.ok(Math.abs(lost - (1 - Math.PI / 4) * r * r) < 250, `lost ${lost}`);
  // Every arc point is r from the centre (800, 200).
  const arc = out.slice(1, out.length - 2);
  for (const p of arc) assert.ok(Math.abs(Math.hypot(p.x - 800, p.y - 200) - r) < 1e-6);
});

test('a radius bigger than the edges allow shrinks to fit (both ends of a 1 000 edge: 500 each)', () => {
  const out = roundPolygon(square, [0, 900, 900, 0]);
  const xs = out.map((p) => p.x);
  assert.ok(Math.max(...xs) <= 1000 + 1e-6);
  // The right edge is all arc: two half circles of radius 500 meeting at y = 500.
  assert.ok(out.some((p) => Math.abs(p.x - 1000) < 1e-6 && Math.abs(p.y - 500) < 1e-6));
});
