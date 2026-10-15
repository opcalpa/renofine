/**
 * A room no closed wall loop holds still follows the walls it lies against
 * (Cowork F208): the corners against a moved wall move across it, the area
 * follows, and a wall sliding along itself changes nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { buildFreeRoomFollowPatches } from '@/components/floormap/editor/geometry/freeRoomFollow';
import type { Patch } from '@/components/floormap/editor/core/patches';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1; // world units per mm
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const line = (x1: number, y1: number, x2: number, y2: number) => ({ x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K });
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, coordinates: line(0, 0, 3000, 0) } as unknown as FloorMapShape;
// 3 × 2 m measured to the wall's inner face, 50 mm below its centreline.
const room = (bound = false) =>
  ({
    id: 'r',
    type: 'room',
    planId: 'p',
    area: 6,
    metadata: bound ? { boundToWalls: true } : { source: 'vector-pdf' },
    coordinates: { points: [{ x: 0, y: 50 * K }, { x: 3000 * K, y: 50 * K }, { x: 3000 * K, y: 2050 * K }, { x: 0, y: 2050 * K }] },
  }) as unknown as FloorMapShape;
const move = (to: ReturnType<typeof line>): Patch[] => [{ op: 'update', id: 'w', before: { coordinates: wall.coordinates }, after: { coordinates: to } }];

test('a free room grows with the wall pulled away from it', () => {
  const [p] = buildFreeRoomFollowPatches(move(line(0, -500, 3000, -500)), [wall, room()]);
  assert.ok(p && p.op === 'update');
  const pts = (p.after.coordinates as { points: { x: number; y: number }[] }).points;
  assert.equal(Math.round(pts[0].y / K), -450);
  assert.equal(Math.round(pts[1].y / K), -450);
  assert.equal(Math.round(pts[2].y / K), 2050);
  assert.equal(p.after.area, 7.5);
});

test('a bound room is left to the reconciler', () => {
  assert.equal(buildFreeRoomFollowPatches(move(line(0, -500, 3000, -500)), [wall, room(true)]).length, 0);
});

test('a wall sliding along itself changes no room', () => {
  assert.equal(buildFreeRoomFollowPatches(move(line(400, 0, 3400, 0)), [wall, room()]).length, 0);
});

test('a room a metre away from the moved wall stays put', () => {
  const far = { ...room(), coordinates: { points: [{ x: 0, y: 1000 * K }, { x: 3000 * K, y: 1000 * K }, { x: 3000 * K, y: 3000 * K }, { x: 0, y: 3000 * K }] } } as unknown as FloorMapShape;
  assert.equal(buildFreeRoomFollowPatches(move(line(0, -500, 3000, -500)), [wall, far]).length, 0);
});

test('a wall end dragged alone moves only the corner at that end, all the way; the rest stays (no diagonals, Carl 15 okt)', () => {
  const withMid = {
    ...room(),
    coordinates: { points: [{ x: 0, y: 50 * K }, { x: 1500 * K, y: 50 * K }, { x: 3000 * K, y: 50 * K }, { x: 3000 * K, y: 2050 * K }, { x: 0, y: 2050 * K }] },
  } as unknown as FloorMapShape;
  const [p] = buildFreeRoomFollowPatches(move(line(0, 0, 3400, -300)), [wall, withMid]);
  assert.ok(p && p.op === 'update');
  const pts = (p.after.coordinates as { points: { x: number; y: number }[] }).points.map((q) => [Math.round(q.x / K), Math.round(q.y / K)]);
  assert.deepEqual(pts, [[0, 50], [1500, 50], [3400, -250], [3000, 2050], [0, 2050]]);
});
