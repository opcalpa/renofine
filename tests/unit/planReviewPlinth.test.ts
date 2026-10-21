/**
 * Se över ritningen, sort 4 (cabinet-plinth-height-and-run): floor cabinets with
 * no plinth chosen (neither `plinthMM` nor `legsMM`) are listed, one finding per
 * wall; a cabinet placed now is given `plinthMM` when placed and never listed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { buildObjectShape, worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import type { FloorMapShape } from '@/components/floormap/types';

const U = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U } });
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function unit(id: string, defId: string, from: number, height: number, bottom: number, meta: Record<string, unknown> = {}): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width: 600, depth: 600, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id, type: 'freehand', planId: 'p', rotation, wallRelative,
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom, ...meta },
  } as unknown as FloorMapShape;
}
const plinthFindings = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'plinth');

test('floor cabinets drawn before, with no plinth chosen, are one finding for their wall', () => {
  const shapes = [wall, unit('a', 'base_cabinet', 0, 870, 0), unit('b', 'base_cabinet', 600, 870, 0)];
  const [f, ...rest] = plinthFindings(shapes);
  assert.equal(rest.length, 0);
  assert.deepEqual(f.shapeIds, ['a', 'b']);
  assert.equal(f.text.key, 'planReview.plinth');
  assert.equal(f.text.vars?.count, 2);
  assert.equal(f.fix, undefined, 'the choice is the person’s, in Utseende');
});

test('a chosen plinth, legs, an old row on the floor and a wall cabinet are not listed', () => {
  const shapes = [
    wall,
    unit('p', 'base_cabinet', 0, 870, 0, { plinthMM: 150 }),
    unit('l', 'base_cabinet', 600, 870, 0, { plinthMM: 0, legsMM: 150 }),
    unit('o', 'base_cabinet', 1200, 720, 0, { plinthMM: 0 }),
    unit('u', 'wall_cabinet', 0, 700, 1400),
  ];
  assert.equal(plinthFindings(shapes).length, 0);
});

test('a cabinet placed now is given the standard plinth as its choice; a wall cabinet is not', () => {
  const base = buildObjectShape(getUnifiedObjectById('base_cabinet')!, { x: 0, y: 0 }, 0, 'p', null, 1);
  assert.equal(base.metadata?.plinthMM, 150);
  const upper = buildObjectShape(getUnifiedObjectById('wall_cabinet')!, { x: 0, y: 0 }, 0, 'p', null, 1);
  assert.equal(upper.metadata?.plinthMM, undefined);
  assert.equal(plinthFindings([wall, base]).length, 0);
});
