/**
 * A door's width from a drag on one end: the other end stays; with Shift the
 * middle stays (BACKLOG planner-polish-after-import-2026-10-19 punkt 1–2).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { resizeOpeningFromEnd } from '@/components/floormap/editor/geometry/openingResize';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
// 900 mm door from 1550 to 2450.
const door = { id: 'd', type: 'opening', parentWallId: 'w', positionOnWall: 0.5, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
const at = (mm: number) => ({ x: mm * K, y: 30 * K });
const edges = (r: { positionOnWall: number; widthMM: number } | null) => {
  assert.ok(r);
  const c = r.positionOnWall * 4000;
  return [Math.round(c - r.widthMM / 2), Math.round(c + r.widthMM / 2)];
};

test('dragging the end out widens the door and the start stays', () => {
  assert.deepEqual(edges(resizeOpeningFromEnd(door, wall, 'end', at(2660), { centred: false, free: false })), [1550, 2650]);
});

test('dragging the start in narrows it and the end stays', () => {
  assert.deepEqual(edges(resizeOpeningFromEnd(door, wall, 'start', at(1700), { centred: false, free: false })), [1700, 2450]);
});

test('Shift keeps the middle', () => {
  assert.deepEqual(edges(resizeOpeningFromEnd(door, wall, 'end', at(2600), { centred: true, free: false })), [1400, 2600]);
});

test('never past the wall end', () => {
  assert.deepEqual(edges(resizeOpeningFromEnd(door, wall, 'end', at(5000), { centred: false, free: true })), [1550, 4000]);
});

test('Cmd leaves the width unrounded', () => {
  assert.deepEqual(edges(resizeOpeningFromEnd(door, wall, 'end', at(2623), { centred: false, free: true })), [1550, 2623]);
});

test('the widest a door can be is its wall: what the field explains as "högst 4 000 här"', async () => {
  const { openingMaxWidthMM } = await import('@/components/floormap/editor/geometry/openingGeometry');
  assert.equal(openingMaxWidthMM(door, [wall, door]), 4000);
  assert.equal(openingMaxWidthMM({ ...door, parentWallId: 'gone' } as FloorMapShape, [wall]), null);
});
