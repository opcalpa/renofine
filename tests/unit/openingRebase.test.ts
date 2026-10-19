/**
 * Doors and windows stay where they stand when their wall changes length
 * (BACKLOG planner-polish-after-import-2026-10-19 punkt 5).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { buildOpeningRebasePatches } from '@/components/floormap/editor/geometry/openingRebase';
import type { Patch } from '@/components/floormap/editor/core/patches';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const line = (x1: number, y1: number, x2: number, y2: number) => ({ x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K });
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, coordinates: line(0, 0, 4000, 0) } as unknown as FloorMapShape;
// A 900 mm door centred 1000 mm from the start.
const door = { id: 'd', type: 'opening', planId: 'p', parentWallId: 'w', positionOnWall: 0.25, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
const to = (c: ReturnType<typeof line>): Patch[] => [{ op: 'update', id: 'w', before: { coordinates: wall.coordinates }, after: { coordinates: c } }];
const mmFromStart = (patches: Patch[], L: number) => {
  const p = patches[0];
  assert.ok(p && p.op === 'update');
  return Math.round((p.after.positionOnWall as number) * L);
};

test('pulling the far end keeps the door 1000 mm from the still end', () => {
  assert.equal(mmFromStart(buildOpeningRebasePatches(to(line(0, 0, 6000, 0)), [wall, door]), 6000), 1000);
});

test('pulling the near end keeps the door 3000 mm from the far end', () => {
  assert.equal(mmFromStart(buildOpeningRebasePatches(to(line(-2000, 0, 4000, 0)), [wall, door]), 6000), 3000);
});

test('moving the whole wall sideways leaves the door where it is on it', () => {
  assert.equal(buildOpeningRebasePatches(to(line(0, 500, 4000, 500)), [wall, door]).length, 0);
});

test('a wall pulled shorter than the door spot keeps the door on the wall', () => {
  const p = buildOpeningRebasePatches(to(line(2000, 0, 4000, 0)), [wall, door]);
  assert.equal(mmFromStart(p, 2000), 450);
});

test('a door the same edit placed is left alone', () => {
  const slide: Patch = { op: 'update', id: 'd', before: { positionOnWall: 0.25 }, after: { positionOnWall: 0.5 } };
  assert.equal(buildOpeningRebasePatches([...to(line(0, 0, 6000, 0)), slide], [wall, door]).length, 0);
});
