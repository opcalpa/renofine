/**
 * A wall drawn across a room shaped by hand makes no second room on top of it
 * (blind review 19 Oct: Rum 17 lay over the living room, and the floor area
 * went 139,3 → 157,5 m²). Every loop under the hand-shaped room is that room's;
 * two rooms come from Dela rum.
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
const loop = [wall('top', 0, 0, 6000, 0), wall('right', 6000, 0, 6000, 3000), wall('bottom', 6000, 3000, 0, 3000), wall('left', 0, 3000, 0, 0)];
// Its middle lies left of the new wall at x 4000; the right part is under it too.
const handShaped = {
  id: 'r', type: 'room', planId: 'p', name: 'Vardagsrum', area: 17.4, metadata: { manualShape: true },
  coordinates: { points: [{ x: 50 * K, y: 50 * K }, { x: 5950 * K, y: 50 * K }, { x: 5950 * K, y: 2950 * K }, { x: 50 * K, y: 2950 * K }] },
} as unknown as FloorMapShape;

test('a wall across a hand-shaped room adds no room on top of it', () => {
  const patches = buildRoomReconcilePatches([...loop, wall('cut', 4000, 0, 4000, 3000), handShaped]);
  assert.equal(patches.filter((p) => p.op === 'add').length, 0);
});

test('a loop beside the hand-shaped room still becomes a room', () => {
  const beside = [wall('t2', 7000, 0, 9000, 0), wall('r2', 9000, 0, 9000, 2000), wall('b2', 9000, 2000, 7000, 2000), wall('l2', 7000, 2000, 7000, 0)];
  const patches = buildRoomReconcilePatches([...loop, ...beside, handShaped]);
  assert.equal(patches.filter((p) => p.op === 'add').length, 1);
});
