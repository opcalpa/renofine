/**
 * The placement rule (dom 7 dec): one function says where a moved object ends up, whatever view the hand is in.
 * Rest on what is under it before the clash, and name what it stopped against.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { settleMove, type MoveReach } from '@/components/floormap/editor/objects/settleMove';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const reach: MoveReach = { capture: 15, release: 25, edge: 0.001, alongMm: 1 };

const object = (id: string, def: string, xMM: number, yMM: number, meta: Record<string, unknown> = {}) =>
  ({
    id,
    type: 'freehand',
    coordinates: { points: [] },
    metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation: 0, ...meta },
  }) as unknown as FloorMapShape;

// Carl's run: two base units 80 + 800 and 80 + 820, side by side, 600 deep.
const units = [
  object('u1', 'base_cabinet', 300, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 800 }),
  object('u2', 'base_cabinet', 900, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 820 }),
];
const board = object('b', 'custom_box', 600, 2000, { customWidthMM: 1000, customDepthMM: 600, elevationBottom: 870, elevationHeight: 20 });
const at = (xMM: number, yMM: number) => ({ x: xMM * K, y: yMM * K });

test('a stone board dragged over the base units in the plan lies on the highest, not inside (Carl 6 dec)', () => {
  const s = settleMove({ shape: board, target: at(600, 300), shapes: [...units, board], planId: null, attached: false, free: false, reach });
  assert.equal(s.bottom, 900);
  assert.deepEqual(s.center, at(600, 300));
  assert.equal(s.stoppedBy, undefined);
});

test('a unit pushed into another stops at its face and names it', () => {
  const third = object('u3', 'base_cabinet', 2000, 300, { customWidthMM: 600, customDepthMM: 600, elevationBottom: 80, elevationHeight: 800 });
  const s = settleMove({ shape: third, target: at(1300, 300), shapes: [...units, third], planId: null, attached: false, free: false, reach });
  assert.equal(s.stoppedBy, 'u2');
  assert.ok(Math.abs(s.center.x - at(1500, 300).x) < 1e-6, `stops flush at 1 500 mm, got ${s.center.x / K}`);
});

test('Cmd drags freely: no rest, no stop', () => {
  const s = settleMove({ shape: board, target: at(600, 300), shapes: [...units, board], planId: null, attached: false, free: true, reach });
  assert.equal(s.bottom, undefined);
  assert.deepEqual(s.center, at(600, 300));
});
