/**
 * A traced wall that would cut through a room already on the plan is left
 * out; one along the room's edge, or outside it, goes in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { cutsRoom } from '@/components/floormap/editor/geometry/foreignRooms';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (x1: number, y1: number, x2: number, y2: number) =>
  ({ id: 'w', type: 'wall', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = {
  id: 'r', type: 'room',
  coordinates: { points: [{ x: 0, y: 0 }, { x: 5000 * K, y: 0 }, { x: 5000 * K, y: 6000 * K }, { x: 0, y: 6000 * K }] },
} as unknown as FloorMapShape;

test('a wall across the room cuts it', () => assert.equal(cutsRoom(wall(0, 3000, 5000, 3000), [room]), true));
test('a wall along its edge does not', () => assert.equal(cutsRoom(wall(0, 50, 5000, 50), [room]), false));
test('a wall outside it does not', () => assert.equal(cutsRoom(wall(6000, 0, 6000, 6000), [room]), false));
