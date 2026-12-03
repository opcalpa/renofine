/**
 * The door or window about to be set into a wall in 3D (dom 3 dec § 1.1): under the pointer, in steps of 50 mm,
 * never past the wall's ends, never wider than the wall, with the gaps to the ends.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { openingGhost } from '@/components/floormap/3d/utils/openingGhost';
import type { FloorMapShape } from '@/components/floormap/types';

const PX_PER_MM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PX_PER_MM } });

const wall = (lengthMM: number) =>
  ({ id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: lengthMM * PX_PER_MM, y2: 0 }, thicknessMM: 100 }) as FloorMapShape;

test('a door lands with its left gap in steps of 50 and says both gaps', () => {
  const g = openingGhost(wall(4000), 'door', 1530 / 4000)!;
  assert.equal(g.widthMM, 890);
  assert.equal(g.leftMM % 50, 0);
  assert.equal(g.leftMM + g.widthMM + g.rightMM, 4000);
  assert.equal(g.bottomMM, 0);
});

test('free (Cmd) keeps the spot under the pointer', () => {
  const g = openingGhost(wall(4000), 'door', 1533 / 4000, true)!;
  assert.equal(g.leftMM, 1088);
});

test('near the end it stops at the end', () => {
  const g = openingGhost(wall(3000), 'window', 0.99)!;
  assert.equal(g.rightMM, 0);
  assert.ok(g.bottomMM > 0, 'a window has a sill');
});

test('a short wall gets a window as wide as the wall', () => {
  const g = openingGhost(wall(800), 'window', 0.5)!;
  assert.equal(g.widthMM, 800);
  assert.equal(g.leftMM, 0);
  assert.equal(g.rightMM, 0);
});
