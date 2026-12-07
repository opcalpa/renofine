/**
 * object-too-big-for-wall (Carl 7 dec, the mirror wider than the bathroom wall): never shrunk by itself; "Se över
 * ritningen" asks, and Rätta fits it to the room's inside along the wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview } from '@/components/floormap/editor/review/planReview';
import { insideAlong } from '@/components/floormap/editor/review/wallFitFindings';
import type { FloorMapShape } from '@/components/floormap/types';

const U = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U } });
// A wall 3 000 long; the bathroom's inside along it runs from 500 to 1 370 (870 mm), 50 in from its centre line.
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 3000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;
const room = {
  id: 'r', type: 'room', planId: 'p', name: 'Badrum',
  coordinates: { points: [{ x: 500 * U, y: 50 * U }, { x: 1370 * U, y: 50 * U }, { x: 1370 * U, y: 2000 * U }, { x: 500 * U, y: 2000 * U }] },
} as FloorMapShape;
const mirror = (start: number, width: number) =>
  ({
    id: 'm', type: 'rectangle', planId: 'p', name: 'Spegel',
    coordinates: { points: [{ x: (start + width / 2) * U, y: 100 * U }, { x: (start + width / 2) * U + 1, y: 100 * U + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'plumbing_mirror', placementX: (start + width / 2) * U, placementY: 100 * U },
    wallRelative: { wallId: 'w', distanceFromWallStart: start, perpendicularOffset: 50, elevationBottom: 1100, width, height: 800, depth: 30 },
  }) as unknown as FloorMapShape;

test("the room's edge along the wall is its inside", () => {
  const r = insideAlong(wall, room)!;
  assert.equal(Math.round(r.a), 500);
  assert.equal(Math.round(r.b), 1370);
});

test('a 1 200 mirror on the 870 wall is a question; Rätta makes it as wide as the wall, never by itself', () => {
  const f = planReview([wall, room, mirror(400, 1200)], 'p').find((x) => x.kind === 'wallFit')!;
  assert.ok(f, 'flagged');
  assert.equal(f.text.key, 'planReview.wallFitWider');
  assert.equal(f.text.vars?.mm, '330');
  const rel = f.fix!.changes[0].updates.wallRelative!;
  assert.equal(Math.round(rel.distanceFromWallStart), 500);
  assert.equal(Math.round(rel.width), 870);
});

test('one that only reaches past an end is moved in, its width kept', () => {
  const f = planReview([wall, room, mirror(1000, 600)], 'p').find((x) => x.kind === 'wallFit')!;
  assert.equal(f.text.key, 'planReview.wallFitPast');
  const rel = f.fix!.changes[0].updates.wallRelative!;
  assert.equal(Math.round(rel.distanceFromWallStart), 770);
  assert.equal(rel.width, 600);
});

test('one that fits says nothing', () => {
  assert.equal(planReview([wall, room, mirror(600, 600)], 'p').filter((x) => x.kind === 'wallFit').length, 0);
});
