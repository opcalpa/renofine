/**
 * A room that follows its walls keeps following when a wall is pulled off its
 * corner (Carl 16 Oct, "Glapp 315 mm"): the loop is closed over the gap, the
 * room stays bound and says where the gap is. Too wide a gap frees the room
 * openly. The bridge never makes a room of its own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { buildRoomReconcilePatches } from '@/components/floormap/editor/geometry/roomReconciler';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = () =>
  ({
    id: 'r', type: 'room', planId: 'p', roomId: 'row', name: 'Kök', area: 5.51, metadata: { boundToWalls: true },
    coordinates: { points: [{ x: 50 * K, y: 50 * K }, { x: 2950 * K, y: 50 * K }, { x: 2950 * K, y: 1950 * K }, { x: 50 * K, y: 1950 * K }] },
  }) as unknown as FloorMapShape;
const loop = (gap: number) => [
  wall('top', 0, 0, 3000, 0),
  wall('right', 3000, 0, 3000, 2000),
  wall('bottom', 3000, 2000, 0, 2000),
  wall('left', 0, 2000, 0, gap),
];
const metaOf = (patches: ReturnType<typeof buildRoomReconcilePatches>) => {
  const p = patches.find((x) => x.op === 'update' && x.id === 'r');
  return p && p.op === 'update' ? p.after : null;
};

test('a 300 mm gap: the room stays bound, over the gap', () => {
  const after = metaOf(buildRoomReconcilePatches([...loop(300), room()]));
  assert.ok(after);
  assert.equal(after.metadata?.boundToWalls, true);
  assert.equal(after.metadata?.gapBridged, true);
  // The open side has no wall thickness: a touch more floor than the closed room, not a different room.
  assert.ok(after.area! > 5.4 && after.area! < 6.2, `area ${after.area}`);
});

test('a 700 mm gap: the room is freed openly, keeping its shape', () => {
  const after = metaOf(buildRoomReconcilePatches([...loop(700), room()]));
  assert.ok(after);
  assert.equal(after.metadata?.boundToWalls, false);
  assert.equal(after.coordinates, undefined);
});

test('closing the gap clears the mark', () => {
  const bridged = { ...room(), metadata: { boundToWalls: true, gapBridged: true } } as FloorMapShape;
  const after = metaOf(buildRoomReconcilePatches([...loop(0), bridged]));
  assert.ok(after);
  assert.equal(after.metadata?.gapBridged, undefined);
  assert.equal(after.metadata?.boundToWalls, true);
});

test('a bridge never makes a room of its own', () => {
  const patches = buildRoomReconcilePatches(loop(300));
  assert.equal(patches.filter((p) => p.op === 'add').length, 0);
});

test('a room shaped by hand is left alone', () => {
  const manual = { ...room(), metadata: { manualShape: true } } as FloorMapShape;
  const after = metaOf(buildRoomReconcilePatches([...loop(0), manual]));
  assert.equal(after, null);
});
