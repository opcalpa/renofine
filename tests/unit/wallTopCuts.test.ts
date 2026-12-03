/**
 * A wall with a shaped top cut, merged or made a railing keeps a top that fits (review 3 dec natt, fynd 2): each
 * piece gets the slope's heights at its cuts, a rounded corner stays at its own end, a shaped wall is not merged
 * into another, and a railing is straight at its own height and gets the slope back when it is a wall again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { splitWallPatches } from '@/components/floormap/editor/geometry/wallSplit';
import { whyNotMergeable } from '@/components/floormap/editor/geometry/wallMerge';
import { wallKindUpdates } from '@/components/floormap/utils/wallKind';
import type { FloorMapShape } from '@/components/floormap/types';

const PPM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PPM } });

const sloping = {
  id: 'w', type: 'wall', thicknessMM: 100, heightMM: 2400,
  coordinates: { x1: 0, y1: 0, x2: 4000 * PPM, y2: 0 },
  wallTop: { startMM: 2400, endMM: 1600, startRadiusMM: 300, endRadiusMM: 200 },
} as FloorMapShape;

test('a sloping wall cut in the middle: each piece has the slope at the cut, the round corners at their own ends', () => {
  let n = 0;
  const { patches } = splitWallPatches(sloping, [0.5], [sloping], () => `p${++n}`);
  const first = patches[0] as { op: 'update'; updates?: Partial<FloorMapShape>; after?: Partial<FloorMapShape> };
  const firstTop = (first.after ?? first.updates)?.wallTop;
  const second = (patches[1] as { op: 'add'; shape: FloorMapShape }).shape;
  assert.deepEqual(firstTop, { startMM: 2400, endMM: 2000, startRadiusMM: 300 });
  assert.deepEqual(second.wallTop, { startMM: 2000, endMM: 1600, endRadiusMM: 200 });
  assert.equal(second.heightMM, 2000);
});

test('a wall with a shaped top is not merged with the next', () => {
  const next = { ...sloping, id: 'v', wallTop: undefined, coordinates: { x1: 4000 * PPM, y1: 0, x2: 6000 * PPM, y2: 0 } } as FloorMapShape;
  assert.equal(whyNotMergeable(sloping, next), 'top');
});

test('a railing is straight at its own height; back to a wall, the slope returns', () => {
  const railing = { ...sloping, ...wallKindUpdates(sloping, 'railing') } as FloorMapShape;
  assert.equal(railing.wallTop, undefined);
  const wallAgain = { ...railing, ...wallKindUpdates(railing, 'wall') } as FloorMapShape;
  assert.deepEqual(wallAgain.wallTop, sloping.wallTop);
  assert.equal(wallAgain.heightMM, 2400);
});
