/** A sink or a hob let go over a base unit goes in the middle of it, on a wall and on an island (review 16 dec). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { placeInWorktopAt } from '@/components/floormap/editor/objects/inWorktop';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 400, y2: 0 }, thicknessMM: 100 } as unknown as FloorMapShape;
const unit = (id: string, x: number, y: number, extra: object = {}) =>
  ({ id, type: 'freehand', coordinates: { points: [{ x, y }, { x: x + 1, y: y + 1 }] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', placementX: x, placementY: y }, rotation: 0, ...extra }) as unknown as FloorMapShape;
const onWall = unit('u', 130, 35, { wallRelative: { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 0, elevationBottom: 0, width: 600, height: 900, depth: 600 } });

test('a sink lands in the middle of the unit, wherever on it it was let go', () => {
  for (const x of [105, 130, 155]) {
    const at = placeInWorktopAt('kitchen_sink', { x, y: 30 }, [wall, onWall], null)!;
    assert.equal(at.wallRelative!.distanceFromWallStart, 1020);
    assert.equal(at.wallRelative!.width, 560);
  }
});
test('beside the unit, and for anything else, the ordinary placing decides', () => {
  assert.equal(placeInWorktopAt('kitchen_sink', { x: 200, y: 30 }, [wall, onWall], null), null);
  assert.equal(placeInWorktopAt('refrigerator', { x: 130, y: 30 }, [wall, onWall], null), null);
});
test('on an island it takes the middle and the turn of the unit', () => {
  const island = unit('i', 250, 250, { rotation: 90 });
  const at = placeInWorktopAt('kitchen_sink', { x: 240, y: 262 }, [wall, island], null)!;
  assert.equal(at.rotation, 90);
  assert.equal(at.wallRelative, null);
});
