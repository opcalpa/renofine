/**
 * Slå ihop rum takes only what lies between the two rooms, never a wall that also bounds a third
 * (BACKLOG planner-merge-rooms-2026-10-20).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { wallsBetween } from '@/components/floormap/editor/geometry/mergeRooms';
import type { FloorMapShape } from '@/components/floormap/types';

useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 1 } });

const room = (id: string, x0: number, x1: number): FloorMapShape =>
  ({ id, type: 'room', planId: 'p', coordinates: { points: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 3000 }, { x: x0, y: 3000 }] } }) as FloorMapShape;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1, y1, x2, y2 } }) as FloorMapShape;

test('only the wall between the two rooms is taken', () => {
  // Three rooms in a row: a | b | c. The wall a|b lies between a and b only; b|c is not theirs.
  const a = room('a', 0, 2950), b = room('b', 3050, 5950), c = room('c', 6050, 9000);
  const ab = wall('ab', 3000, 0, 3000, 3000), bc = wall('bc', 6000, 0, 6000, 3000);
  const top = wall('top', 0, -50, 9000, -50);
  assert.deepEqual(wallsBetween(a, b, [a, b, c, ab, bc, top]).map((w) => w.id), ['ab']);
});

test('a wall that also bounds a third room stays', () => {
  // c sits under the joint, against the same wall: taking it would open c too.
  const a = room('a', 0, 2950), b = room('b', 3050, 5950);
  const c = { ...room('c', 2960, 3040), coordinates: { points: [{ x: 3050, y: 1000 }, { x: 3100, y: 1000 }, { x: 3100, y: 2000 }, { x: 3050, y: 2000 }] } } as FloorMapShape;
  const ab = wall('ab', 3000, 0, 3000, 3000);
  assert.deepEqual(wallsBetween(a, b, [a, b, c, ab]), []);
});
