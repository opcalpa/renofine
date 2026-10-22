/**
 * Våg 4, the stair: a 2 700 storey under a 2 400 ceiling went through the ceiling in the wall view
 * and in 3D, and "Vägg" with the stair selected opened nothing. What rises past the ceiling is
 * dashed in the wall view and cut off in 3D; "Vägg" opens the wall the stair stands against.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { railBelow, stairSolidsBelow } from '@/components/floormap/3d/utils/stairClip';
import { aboveCeiling, stairProfile } from '@/components/floormap/elevation/stairView';
import { objectWallTarget } from '@/components/floormap/editor/objects/objectWall';
import { stairSolids } from '@/components/floormap/objectLibrary/grammar/stairRules';
import type { FloorMapShape } from '@/components/floormap/types';

test('3D: the steps stop at the ceiling, none stands above it', () => {
  const solids = stairSolids({ kind: 'stair', form: 'straight' }, { w: 1000, d: 4050 }, 2700);
  const cut = stairSolidsBelow(solids, 2400);
  assert.ok(cut.length < solids.length || solids.some((s) => s.top > 2400));
  assert.ok(cut.every((s) => s.top <= 2400 && s.bottom < 2400));
  assert.equal(Math.max(...cut.map((s) => s.top)), 2400);
  assert.equal(stairSolidsBelow(solids, undefined), solids, 'no room, no cut');
});

test('3D: the handrail ends where it meets the ceiling', () => {
  const rail = [{ x: 0, y: 0, z: 900 }, { x: 0, y: 1000, z: 1900 }, { x: 0, y: 2000, z: 2900 }, { x: 0, y: 3000, z: 3600 }];
  const cut = railBelow(rail, 2400);
  assert.equal(cut.length, 3);
  assert.deepEqual(cut[2], { x: 0, y: 1500, z: 2400 });
});

test('wall view: what rises past the ceiling is the same drawing, dashed and unfilled', () => {
  const prims = stairProfile({ w: 4050, h: 2700 }, true);
  const above = aboveCeiling(prims);
  assert.equal(above.length, prims.length);
  for (const p of above) {
    if ('line' in p) {
      assert.equal(p.line, 'hidden');
      assert.equal(p.fill, undefined);
    }
  }
});

const room = { id: 'hall', type: 'room', planId: 'p', coordinates: { points: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 200 }, { x: 0, y: 200 }] } } as unknown as FloorMapShape;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ id, type: 'wall', planId: 'p', coordinates: { x1, y1, x2, y2 } }) as unknown as FloorMapShape;
const walls = [wall('top', 0, 0, 500, 0), wall('bottom', 0, 200, 500, 200), wall('left', 0, 0, 0, 200), wall('right', 500, 0, 500, 200)];

test('"Vägg" with a stair selected opens the wall it stands against', () => {
  const stair = { id: 's', type: 'freehand', planId: 'p', coordinates: { points: [{ x: 250, y: 160 }, { x: 251, y: 161 }] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'structure_stair_straight', placementX: 250, placementY: 160 } } as unknown as FloorMapShape;
  assert.deepEqual(objectWallTarget(stair, [room, ...walls, stair], 'p'), { roomShapeId: 'hall', wallId: 'bottom' });
});

test('"Vägg" with a socket selected opens the wall it hangs on; outside every room, nothing', () => {
  const socket = { id: 'o', type: 'freehand', planId: 'p', coordinates: { points: [{ x: 10, y: 100 }, { x: 11, y: 101 }] }, wallRelative: { wallId: 'left', distanceFromWallStart: 1000, perpendicularOffset: 0 }, metadata: { isUnifiedObject: true, unifiedObjectId: 'double_outlet', placementX: 10, placementY: 100 } } as unknown as FloorMapShape;
  assert.deepEqual(objectWallTarget(socket, [room, ...walls, socket], 'p'), { roomShapeId: 'hall', wallId: 'left' });
  const outside = { ...socket, wallRelative: undefined, metadata: { ...socket.metadata, placementX: 900, placementY: 900 } } as unknown as FloorMapShape;
  assert.equal(objectWallTarget(outside, [room, ...walls, outside], 'p'), null);
});
