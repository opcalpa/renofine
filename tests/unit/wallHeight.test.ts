/** Halvväggen: the plan's ceiling is the height most walls have; a wall clearly below it is low. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gapUnderCeilingMM, planCeilingMM } from '@/components/floormap/editor/geometry/wallHeight';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (heightMM?: number, kind?: string) => ({ type: 'wall', planId: 'p', heightMM, metadata: kind ? { wallKind: kind } : {} }) as unknown as FloorMapShape;

test('the ceiling is the height most walls have, a room boundary not counted', () => {
  assert.equal(planCeilingMM([wall(2600), wall(2600), wall(2150), wall(900, 'boundary'), wall(900, 'boundary')], 'p', 2400), 2600);
  assert.equal(planCeilingMM([wall(), wall(2150)], 'p', 2400), 2400);
  assert.equal(planCeilingMM([], 'p', 2400), 2400);
});

test('a half wall leaves a gap; a wall a hair lower does not', () => {
  assert.equal(gapUnderCeilingMM(wall(2150), 2400, 2400), 250);
  assert.equal(gapUnderCeilingMM(wall(2380), 2400, 2400), null);
  assert.equal(gapUnderCeilingMM(wall(), 2400, 2400), null);
});
