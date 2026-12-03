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

// Carl 3 dec: a 1 200 window on a 1 000 wall stuck out past it in the wall view, and its ends could not be dragged.
const shortWall = { ...wall, id: 's', coordinates: { x1: 0, y1: 0, x2: 1000 * K, y2: 0 } } as unknown as FloorMapShape;
const wide = { ...door, parentWallId: 's', metadata: { widthMM: 1200 } } as unknown as FloorMapShape;

test('an opening wider than its wall is drawn as wide as the wall in every view', async () => {
  const { openingPlacement } = await import('@/components/floormap/editor/geometry/openingGeometry');
  const p = openingPlacement(wide, shortWall)!;
  assert.equal(Math.round(p.edgeStart.x / K), 0);
  assert.equal(Math.round(p.edgeEnd.x / K), 1000);
});

test('an opening wider than its wall can still be dragged narrower', () => {
  const r = resizeOpeningFromEnd(wide, shortWall, 'end', at(700), { centred: false, free: false });
  assert.ok(r);
  assert.equal(r.widthMM, 700);
  assert.equal(Math.round(r.positionOnWall * 1000 - r.widthMM / 2), 0);
});

test('sliding a door along its wall: steps of 50 from the start, never past an end', async () => {
  const { openingGaps, slideOpeningTo } = await import('@/components/floormap/editor/geometry/openingResize');
  assert.deepEqual(openingGaps(door, wall), { startMM: 1550, endMM: 1550, widthMM: 900, lengthMM: 4000, insetMM: 0 });
  assert.equal(Math.round(slideOpeningTo(door, wall, 322, false)! * 4000 - 450), 300);
  assert.equal(Math.round(slideOpeningTo(door, wall, 322, true)! * 4000 - 450), 322);
  assert.equal(Math.round(slideOpeningTo(door, wall, -500, false)! * 4000 - 450), 0);
  assert.equal(Math.round(slideOpeningTo(door, wall, 9000, false)! * 4000 + 450), 4000);
});
