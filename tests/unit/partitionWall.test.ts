/**
 * A partition (shower wall, half wall) closes no room: two rooms either side of a wall become one when
 * the wall is made a partition, and the partition stays a wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { buildRoomReconcilePatches } from '@/components/floormap/editor/geometry/roomReconciler';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import { wallKindOf, wallKindUpdates } from '@/components/floormap/utils/wallKind';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, metadata: Record<string, unknown> = {}) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, metadata, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const box = (x0: number, x1: number) => ({ points: [{ x: x0 * K, y: 50 * K }, { x: x1 * K, y: 50 * K }, { x: x1 * K, y: 1950 * K }, { x: x0 * K, y: 1950 * K }] });
const room = (id: string, name: string, x0: number, x1: number) =>
  ({ id, type: 'room', planId: 'p', name, metadata: { boundToWalls: true }, coordinates: box(x0, x1) }) as unknown as FloorMapShape;
// 4 × 2 m, a wall across at 1 500: Dusch | Bad.
const walls = (mid: Record<string, unknown> = {}) => [
  wall('top', 0, 0, 4000, 0),
  wall('right', 4000, 0, 4000, 2000),
  wall('bottom', 4000, 2000, 0, 2000),
  wall('left', 0, 2000, 0, 0),
  wall('mid', 1500, 0, 1500, 2000, mid),
];

test('a wall across the room makes two faces; as a partition, one', () => {
  assert.equal(getWallGraph(walls(), 'p').faces.length, 2);
  assert.equal(getWallGraph(walls({ wallKind: 'partition' }), 'p').faces.length, 1);
});

test('made a partition, the two rooms become one: the bigger keeps its name, the smaller goes', () => {
  const shapes = [...walls({ wallKind: 'partition' }), room('dusch', 'Dusch', 50, 1450), room('bad', 'Bad', 1550, 3950)];
  const patches = buildRoomReconcilePatches(shapes);
  assert.ok(patches.some((p) => p.op === 'remove' && p.shape.id === 'dusch'));
  assert.ok(!patches.some((p) => p.op === 'remove' && p.shape.id === 'bad'));
});

test('switching a wall to a partition and back keeps its size and sort', () => {
  const w = { ...wall('w', 0, 0, 1000, 0), heightMM: 2100 } as FloorMapShape;
  const p = { ...w, ...wallKindUpdates(w, 'partition') } as FloorMapShape;
  assert.equal(wallKindOf(p), 'partition');
  assert.equal(p.thicknessMM, 100);
  assert.equal(p.heightMM, 2100);
  assert.equal(wallKindOf({ ...p, ...wallKindUpdates(p, 'wall') } as FloorMapShape), 'wall');
});

test('a wall drawn across and then made glass gives the room back (Cowork F805)', async () => {
  const { execute } = await import('@/components/floormap/editor/core/commands');
  const mid = walls().find((w) => w.id === 'mid')!;
  useFloorMapStore.setState({ shapes: [...walls(), room('dusch', 'Dusch', 50, 1450), room('bad', 'Bad', 1550, 3950)] });
  execute('shape.update', { id: 'mid', updates: wallKindUpdates(mid, 'glass') });
  const rooms = useFloorMapStore.getState().shapes.filter((s) => s.type === 'room');
  assert.deepEqual(rooms.map((r) => r.name), ['Bad']);
});
