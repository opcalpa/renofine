/**
 * A thicker wall keeps its room's side still (BACKLOG planner-polish-after-import-2026-10-19 punkt 8).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { thicknessShift } from '@/components/floormap/editor/geometry/wallThickness';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const room = (y0: number, y1: number, id = 'r') =>
  ({ id, type: 'room', planId: 'p', coordinates: { points: [{ x: 0, y: y0 * K }, { x: 4000 * K, y: y0 * K }, { x: 4000 * K, y: y1 * K }, { x: 0, y: y1 * K }] } }) as unknown as FloorMapShape;

test('a room below: the wall moves up by half the change, its lower face stays', () => {
  const s = thicknessShift(wall, [wall, room(50, 3000)], 300);
  assert.ok(s);
  assert.equal(Math.round(s.dy / K), -100);
  assert.equal(Math.round(s.dx / K), 0);
});

test('thinner: the wall moves toward the room by half the change, the face still stays', () => {
  const s = thicknessShift(wall, [wall, room(50, 3000)], 60);
  assert.equal(Math.round(s!.dy / K), 20);
});

test('rooms on both sides: the centre line stays', () => {
  assert.equal(thicknessShift(wall, [wall, room(50, 3000), room(-3000, -50, 'r2')], 300), null);
});

test('no room: the centre line stays', () => {
  assert.equal(thicknessShift(wall, [wall], 300), null);
});
