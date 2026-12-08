/**
 * "Fyll till väggen" (dom 3 dec § 4.1, the kitchen's A3): the row fills with the cabinet's own width, then standard
 * widths, to the wall or a door, and leaves a passbit; against a wall never less than 40 mm.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillToWallPlan, fillWidths, PASSBIT_MIN_MM } from '@/components/floormap/editor/objects/fillToWall';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const setup = () => useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);

// A free wall 4 000 mm long along x (plan units: mm / 10), 100 thick.
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 400, y2: 0 }, thicknessMM: 100 } as unknown as FloorMapShape;
const cabinet = (id: string, from: number, width = 600): FloorMapShape =>
  ({
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [{ x: (from + width / 2) / 10, y: 35 }, { x: (from + width / 2) / 10 + 1, y: 36 }] },
    wallRelative: { wallId: 'w', distanceFromWallStart: from, width, depth: 600, perpendicularOffset: 50, elevationBottom: 0, height: 870 },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', placementX: (from + width / 2) / 10, placementY: 35, customWidthMM: width },
  }) as unknown as FloorMapShape;

test('the widths: the own width as often as it fits, then the standard ones', () => {
  assert.deepEqual(fillWidths(2360, 600), [600, 600, 600, 500]);
  assert.deepEqual(fillWidths(960, 600), [600, 300]);
  assert.deepEqual(fillWidths(100, 600), []);
});

test('both ways to the wall, a passbit of at least 40 mm left at each end', () => {
  setup();
  const sides = fillToWallPlan(cabinet('c', 1000), [wall, cabinet('c', 1000)]);
  const end = sides.find((s) => s.toward === 'end')!;
  const start = sides.find((s) => s.toward === 'start')!;
  assert.deepEqual(end.slots, [{ from: 1600, width: 600 }, { from: 2200, width: 600 }, { from: 2800, width: 600 }, { from: 3400, width: 500 }]);
  assert.equal(end.stop, 'wall');
  assert.equal(end.restMM, 100);
  assert.deepEqual(start.slots, [{ from: 400, width: 600 }, { from: 100, width: 300 }]);
  assert.ok(start.restMM >= PASSBIT_MIN_MM);
});

test('a door stops the row; a unit already in the row is part of it', () => {
  setup();
  const door = { id: 'd', type: 'opening', planId: 'p', parentWallId: 'w', openingKind: 'door', positionOnWall: 3000 / 4000, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
  const shapes = [wall, cabinet('c', 1000), cabinet('n', 1600), door];
  const end = fillToWallPlan(shapes[1], shapes).find((s) => s.toward === 'end')!;
  // The row is 1 000–2 200; the door starts at 2 550: 350 − 40 leaves room for a 300.
  assert.deepEqual(end.slots, [{ from: 2200, width: 300 }]);
  assert.equal(end.stop, 'door');
  assert.equal(end.restMM, 50);
});

test('a wall meeting this one in a T stops the row at its face; a T on the far side does not (provlistan 8 dec)', () => {
  setup();
  // The stem between kitchen and bathroom: x = 3 000 mm, 100 thick, on the cabinets' side. Another stem at 2 000 mm
  // stands on the wall's other side, in the next room, and is not in the row's way.
  const stem = { id: 's', type: 'wall', planId: 'p', coordinates: { x1: 300, y1: 0, x2: 300, y2: 200 }, thicknessMM: 100 } as unknown as FloorMapShape;
  const behind = { id: 'b', type: 'wall', planId: 'p', coordinates: { x1: 200, y1: 0, x2: 200, y2: -200 }, thicknessMM: 100 } as unknown as FloorMapShape;
  const shapes = [wall, stem, behind, cabinet('c', 1000)];
  const end = fillToWallPlan(shapes[3], shapes).find((s) => s.toward === 'end')!;
  // The stem's face is at 2 950: 1 350 − 40 holds two 600s, 150 left as the passbit.
  assert.deepEqual(end.slots, [{ from: 1600, width: 600 }, { from: 2200, width: 600 }]);
  assert.equal(end.stop, 'wall');
  assert.equal(end.restMM, 150);
});
