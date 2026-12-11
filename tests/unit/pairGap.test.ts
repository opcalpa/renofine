/**
 * Two selected things: the free gap between their facing faces, and the move that types it (Carl 10 dec, the shelves in
 * his own furniture).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { pairGapOfBoxes } from '@/components/floormap/editor/objects/pairGap';
import type { ClearBox } from '@/components/floormap/editor/objects/objectClearance';

const PPM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PPM } });

/** A box in mm: x, y on the plan, z above the floor. */
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): ClearBox => ({
  minX: x0 * PPM, maxX: x1 * PPM, minY: y0 * PPM, maxY: y1 * PPM, bottom: z0, top: z1,
});

test('two shelves in one compartment: the opening between them, underside to top', () => {
  const upper = box(0, 600, 0, 400, 800, 818);
  const lower = box(0, 600, 0, 400, 470, 488);
  const g = pairGapOfBoxes(upper, lower)!;
  assert.equal(g.axis, 'z');
  assert.equal(g.mm, 312);
  assert.equal(g.sign, -1);
  assert.equal(g.from.z, 800);
  assert.equal(g.to.z, 488);
});

test('two cabinets side by side: the gap between their sides, read the same either way round', () => {
  const a = box(0, 600, 0, 600, 0, 870);
  const b = box(750, 1350, 0, 600, 0, 870);
  assert.equal(pairGapOfBoxes(a, b)!.mm, 150);
  assert.equal(pairGapOfBoxes(a, b)!.axis, 'x');
  assert.equal(pairGapOfBoxes(b, a)!.mm, 150);
  assert.equal(pairGapOfBoxes(b, a)!.sign, -1);
});

test('things standing diagonally, touching or inside each other have no single free gap', () => {
  const a = box(0, 600, 0, 600, 0, 870);
  assert.equal(pairGapOfBoxes(a, box(800, 1400, 800, 1400, 0, 870)), null);
  assert.equal(pairGapOfBoxes(a, box(600, 1200, 0, 600, 0, 870)), null);
  assert.equal(pairGapOfBoxes(a, box(100, 500, 100, 500, 100, 500)), null);
});

test('the line runs where both faces are, in the middle of what they share', () => {
  const g = pairGapOfBoxes(box(0, 600, 0, 600, 0, 870), box(750, 1350, 200, 800, 0, 870))!;
  assert.deepEqual(g.from, { x: 600, y: 400, z: 435 });
  assert.deepEqual(g.to, { x: 750, y: 400, z: 435 });
});
