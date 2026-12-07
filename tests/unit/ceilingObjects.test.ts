/**
 * Ceiling objects in the wall view hang from the ceiling line: a lamp, a
 * downlight and a spot track sit with their top at the room's ceiling, a
 * pendant its rod lower, and they follow when the ceiling is higher.
 * Before, they stood on a height above the floor and floated over the ceiling.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { freeObjectsInView } from '@/components/floormap/elevation/freeObjects';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const pt = (x: number, y: number) => ({ x: x * K, y: y * K });
const room = [pt(0, 0), pt(4000, 0), pt(4000, 3000), pt(0, 3000)];
const edge = { start: pt(0, 0), end: pt(4000, 0) };
const object = (unifiedObjectId: string, x: number, y: number, metadata: Record<string, unknown> = {}) =>
  ({
    id: unifiedObjectId,
    type: 'freehand',
    coordinates: { points: [] },
    metadata: { isUnifiedObject: true, unifiedObjectId, placementX: x * K, placementY: y * K, ...metadata },
  }) as unknown as FloorMapShape;
const view = (shapes: FloorMapShape[], ceilingMM: number) => freeObjectsInView(shapes, room, edge, pt(2000, 100), K, null, ceilingMM);

test('a lamp, a downlight and a spot track hang with their top at the ceiling line', () => {
  for (const id of ['ceiling_lamp', 'downlight', 'spot_track']) {
    const [o] = view([object(id, 2000, 100)], 2700);
    assert.ok(o, id);
    assert.equal(o.bottomMM + o.heightMM, 2700, id);
    assert.deepEqual(o.ceiling, { pendantMM: 0 }, id);
  }
});

test('a pendant hangs its rod lower, and everything follows a higher ceiling', () => {
  const [p] = view([object('ceiling_lamp', 2000, 100, { pendantMM: 400 })], 2700);
  assert.equal(p.bottomMM + p.heightMM, 2300);
  const [t] = view([object('spot_track', 2000, 100)], 3100);
  assert.equal(t.bottomMM + t.heightMM, 3100);
});

test('an object standing on the floor keeps its own height above the floor', () => {
  const [o] = view([object('furniture_desk', 2000, 350)], 2700);
  assert.equal(o.ceiling, undefined);
  assert.equal(o.bottomMM, 0);
});

test('the wall view draws what stands against the wall, not what stands free in the room', () => {
  const near = view([object('furniture_desk', 2000, 300 + 140)], 2700);
  assert.equal(near.length, 1, 'a desk 140 mm out stands against the wall');
  assert.equal(view([object('furniture_desk', 2000, 300 + 200)], 2700).length, 0, '200 mm out is free');
  assert.equal(view([object('furniture_dining_table', 2000, 1500)], 2700).length, 0, 'a dining table mid-room');
  assert.equal(view([object('ceiling_lamp', 2000, 1500)], 2700).length, 0, 'a lamp over the table');
});
