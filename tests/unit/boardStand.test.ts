/**
 * Building in 3D (build-in-3d-lift-and-boards-2026-11-30): "Ställ på kant" keeps length × width × thickness, and a
 * board is never pushed out of another board (a seat on its feet), while a chair still is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardStandOf, boardStandUpdates } from '@/components/floormap/editor/objects/boardStand';
import { clearanceOthers } from '@/components/floormap/editor/objects/objectClearance';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const object = (id: string, unifiedObjectId: string, x: number, w: number, d: number, h: number): FloorMapShape =>
  ({
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [{ x: x - w / 20, y: -d / 20 }, { x: x + w / 20, y: -d / 20 }, { x: x + w / 20, y: d / 20 }, { x: x - w / 20, y: d / 20 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId, placementX: x, placementY: 0, scale: 1, rotation: 0, customWidthMM: w, customDepthMM: d, elevationHeight: h, elevationBottom: 0 },
  }) as unknown as FloorMapShape;

test('a board lying 1200 × 400 × 18 stands on edge 1200 long, 400 high, 18 deep, and lies down again', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const board = object('b', 'custom_box', 0, 1200, 400, 18);
  assert.equal(boardStandOf(board), 'flat');
  const up = { ...board, ...boardStandUpdates(board, [board]) } as FloorMapShape;
  const s = objectSize(up)!;
  assert.deepEqual([Math.round(s.width), Math.round(s.height ?? 0), Math.round(s.depth ?? 0)], [1200, 400, 18]);
  assert.equal(boardStandOf(up), 'edge');
  const down = { ...up, ...boardStandUpdates(up, [up]) } as FloorMapShape;
  const d = objectSize(down)!;
  assert.deepEqual([Math.round(d.width), Math.round(d.depth ?? 0), Math.round(d.height ?? 0)], [1200, 400, 18]);
  assert.equal(down.metadata?.boardMount, undefined);
});

test('a chair is no board: no button', () => {
  assert.equal(boardStandOf(object('c', 'furniture_armchair', 0, 700, 700, 800)), null);
});

test('boards are built together: a board keeps clear of a chair but not of another board, and lands on it', () => {
  const seat = object('s', 'custom_box', 0, 1200, 400, 18);
  const foot = object('f', 'custom_box', 0, 400, 18, 400);
  const chair = object('c', 'furniture_armchair', 0, 700, 700, 800);
  const ids = (b: ReturnType<typeof clearanceOthers>) => b.length;
  assert.equal(ids(clearanceOthers(seat, [seat, foot, chair])), 1);
  assert.equal(ids(clearanceOthers(seat, [seat, foot, chair], new Set(), true)), 2);
});

import { gripLimits } from '@/components/floormap/editor/objects/objectSize';
import { stepMM } from '@/components/floormap/3d/utils/objectGrips';

test('a board is drawn thin with its grips: 10 mm steps down to 6 mm, a chair keeps 50 (Carl 30 nov)', () => {
  const board = object('b', 'custom_box', 0, 1200, 400, 18);
  const lim = gripLimits(board);
  assert.deepEqual(lim, { min: 6, step: 10 });
  assert.equal(stepMM(18, false, lim.min, lim.step), 20);
  assert.equal(stepMM(2, false, lim.min, lim.step), 6);
  assert.deepEqual(gripLimits(object('c', 'furniture_armchair', 0, 700, 700, 800)), { min: 50, step: 50 });
});
