/**
 * planner-3d-edit-objects (skiva 3) and planner-multiselect-bulk-actions-all-views
 * (skiva D): where an object's grips sit in 3D, what a dragged grip makes of
 * its size, and how the rest of a selection follows a dragged object.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  centreForSpan,
  gripLabel,
  gripMovesWallEnd,
  gripPoints,
  reachOf,
  spanFromReach,
  spanToNeighbour,
  neighbourStop,
  stepMM,
  type GripBox,
} from '@/components/floormap/3d/utils/objectGrips';
import { groupMoveTargets, type MoveStart } from '@/components/floormap/3d/utils/groupMove';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const near = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const box = (over: Partial<GripBox> = {}): GripBox => ({ centerX: 1000, centerY: 500, width: 600, depth: 560, height: 800, bottom: 0, rotationDeg: 0, ...over });

test('a standing unit on a wall: sides on the front corners and front at the floor, the top, no back, and the lift over the top', () => {
  const grips = gripPoints(box(), true);
  assert.deepEqual(grips.map((g) => g.edge), ['left', 'right', 'front', 'top', 'bottom']);
  const at = Object.fromEntries(grips.map((g) => [g.edge, g.at]));
  // On the front corners, not mid the sides (seen through the front from above, blind review 21 okt).
  assert.deepEqual(at.left, [700, 0, 780]);
  assert.deepEqual(at.right, [1300, 0, 780]);
  assert.deepEqual(at.front, [1000, 0, 780]);
  assert.deepEqual(at.top, [1000, 800, 780]);
  // Lifting is a move, not a measure: its own arrow over the middle, never on an edge (30 nov).
  assert.deepEqual(at.bottom, [1000, 800, 500]);
});

test('a free sofa gets a back grip too', () => {
  assert.deepEqual(gripPoints(box(), false).map((g) => g.edge), ['left', 'right', 'front', 'back', 'top', 'bottom']);
});

test('a wall cabinet hung at 1400: sides at its middle, the lift over its top, none in the middle of the front', () => {
  const hung = box({ bottom: 1400, height: 700, depth: 350 });
  const grips = gripPoints(hung, true);
  assert.deepEqual(grips.map((g) => g.edge), ['left', 'right', 'top', 'bottom']);
  const at = Object.fromEntries(grips.map((g) => [g.edge, g.at]));
  assert.deepEqual(at.right, [1300, 1750, 500]);
  assert.deepEqual(at.bottom, [1000, 2100, 500]);
  assert.deepEqual(at.top, [1000, 2100, 675]);
});

test('turned 90°: its width runs along the plan y', () => {
  const at = Object.fromEntries(gripPoints(box({ rotationDeg: 90 }), true).map((g) => [g.edge, g.at]));
  near(at.right[0], 720);
  near(at.right[2], 800);
  // Its front faces −x on the plan.
  near(at.front[0], 720);
  near(at.front[2], 500);
});

test('the right grip pulled 150 mm out: the span grows by 150 and the left side stands still', () => {
  const b = box();
  const reach = reachOf(b, 'right', { x: 1450, z: 520 });
  near(reach, 450);
  const span = spanFromReach(b, 'right', reach);
  near(span, 750);
  const c = centreForSpan(b, 'right', span);
  near(c.x - span / 2, 700);
  near(c.y, 500);
});

test('the left grip and the back grip measure outwards on their own side', () => {
  const b = box();
  near(reachOf(b, 'left', { x: 600, z: 500 }), 400);
  const c = centreForSpan(b, 'left', 800);
  near(c.x + 400, 1300);
  near(reachOf(b, 'back', { x: 1000, z: 100 }), 400);
});

test('steps of 50 mm, free with Cmd, never under the minimum', () => {
  assert.equal(stepMM(624, false), 600);
  assert.equal(stepMM(626, false), 650);
  assert.equal(stepMM(624, true), 624);
  assert.equal(stepMM(10, false), 50);
  assert.equal(stepMM(10, false, 0), 0);
});

test('on a wall: which end of the row the side grip moves', () => {
  // Object turned like its wall (rotation 0, wall running +x): right = the end.
  assert.equal(gripMovesWallEnd(0, 'right', { x: 1, y: 0 }), true);
  assert.equal(gripMovesWallEnd(0, 'left', { x: 1, y: 0 }), false);
  // On the wall's other side it is turned round: its right is the wall's start.
  assert.equal(gripMovesWallEnd(180, 'right', { x: 1, y: 0 }), false);
});

test('the readout says which measure and how much, and how high a hung unit hangs', () => {
  const words = { width: 'Bredd', depth: 'Djup', height: 'Höjd', aboveFloor: 'över golvet' };
  assert.equal(gripLabel('right', 600, words), 'Bredd 600 mm');
  assert.equal(gripLabel('front', 350, words), 'Djup 350 mm');
  assert.equal(gripLabel('top', 720, words), 'Höjd 720 mm');
  assert.equal(gripLabel('bottom', 1400, words).replace(/\s/g, ' '), '1 400 mm över golvet');
});

test('a cabinet set down free above the floor still gets the grip under it, and no depth grip', () => {
  const edges = gripPoints(box({ bottom: 1400, height: 700 }), false).map((g) => g.edge);
  assert.deepEqual(edges, ['left', 'right', 'back', 'top', 'bottom']);
});

// Plan world units: 0.1 px per mm, the store's default.
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', planId: 'p', coordinates: { x1, y1, x2, y2 }, thicknessMM: 100 }) as unknown as FloorMapShape;

test('a row of wall cabinets follows the dragged one along its wall; a free stool moves the whole way', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } });
  const shapes = [wall('w', 0, 0, 400, 0)]; // 4 m along x
  const rel = { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 0, width: 600, depth: 350, height: 700, elevationBottom: 1400 };
  const starts: MoveStart[] = [
    { id: 'cab', center: { x: 130, y: 17.5 }, rotation: 0, wallRelative: rel as NonNullable<FloorMapShape['wallRelative']> },
    { id: 'stool', center: { x: 200, y: 200 }, rotation: 0, wallRelative: null },
  ];
  // The dragged unit moved 50 world units (500 mm) along x and 20 out from the wall.
  const [cab, stool] = groupMoveTargets(starts, { x: 50, y: 20 }, shapes);
  assert.equal(cab.wallRelative?.distanceFromWallStart, 1500);
  assert.equal(cab.wallRelative?.elevationBottom, 1400);
  near(cab.center.x, 180);
  assert.deepEqual(stool.center, { x: 250, y: 220 });
  assert.equal(stool.wallRelative, null);
  // Far past the wall's end it stops there, still hung.
  const [end] = groupMoveTargets(starts, { x: 1000, y: 0 }, shapes);
  assert.equal(end.wallRelative?.distanceFromWallStart, 3400);
});

test('a free object widened stops at the neighbour beside it, not at one above, behind or already overlapping', () => {
  const sofa = box({ centerX: 1000, centerY: 500, width: 2000, depth: 900, height: 800 });
  // An armchair 400 mm past the right side: the span may grow to 2 400.
  const chair = box({ centerX: 2000 + 400 + 400, centerY: 500, width: 800, depth: 800, height: 800 });
  assert.equal(spanToNeighbour(sofa, 'right', [chair]), 2400);
  // The left grows the other way: nothing there.
  assert.equal(spanToNeighbour(sofa, 'left', [chair]), Infinity);
  // A wall cabinet hung over the sofa's reach does not stop it.
  assert.equal(spanToNeighbour(sofa, 'right', [{ ...chair, bottom: 1400, height: 700 }]), Infinity);
  // Behind it (outside the band it sweeps): no stop.
  assert.equal(spanToNeighbour(sofa, 'right', [{ ...chair, centerY: 500 + 450 + 400 + 10 }]), Infinity);
  // Already overlapping it: no stop either.
  assert.equal(spanToNeighbour(sofa, 'right', [{ ...chair, centerX: 1900 }]), Infinity);
  // Turned 90°, its right side runs along +plan y... the chair beside that side stops it.
  const turned = box({ centerX: 0, centerY: 0, width: 1000, depth: 600, height: 800, rotationDeg: 90 });
  assert.equal(spanToNeighbour(turned, 'right', [box({ centerX: 0, centerY: 500 + 300 + 300, width: 600, depth: 600, height: 800 })]), 1300);
  // The front grows the depth: a table 200 mm in front of it.
  near(spanToNeighbour(sofa, 'front', [box({ centerX: 1000, centerY: 500 + 450 + 200 + 300, width: 600, depth: 600, height: 450 })]), 1100);
});

import { turnedRotation, turnPoint } from '@/components/floormap/3d/utils/objectGrips';

test('turning in 3D follows the plan: free, a soft magnet at 45°, Shift 15° steps (Carl 30 nov)', () => {
  assert.equal(turnedRotation(0, 0, 30, false), 30);
  assert.equal(turnedRotation(0, 0, 47, false), 45);
  assert.equal(turnedRotation(0, 0, 37, true), 30);
  assert.equal(turnedRotation(350, 0, 20, false), 10);
});

test('the turn grip stands behind the back, on the floor under it', () => {
  const at = turnPoint(box());
  assert.deepEqual(at.map(Math.round), [1000, 0, 500 - 280 - 220]);
});

test("Carl's stone board 7 dec: sunk into the base cabinets it stops at the next one, resting on them it grows freely", () => {
  // The board 2 017 mm long at 870–890, the next base cabinet (top 880) flush to its left end.
  const sunk = box({ centerX: 0, centerY: 0, width: 2017, depth: 600, height: 20, bottom: 870 });
  const cabinet = box({ centerX: -1008.5 - 300, centerY: 0, width: 600, depth: 600, height: 800, bottom: 80 });
  assert.equal(spanToNeighbour(sunk, 'left', [cabinet]), 2017);
  // On top of the cabinets (what the landing now gives it) nothing beside it stops the length.
  assert.equal(spanToNeighbour({ ...sunk, bottom: 900 }, 'left', [cabinet]), Infinity);
});

test('a side that stops at a neighbour says which one (dom 7 dec rule 5)', () => {
  const sofa = box({ centerX: 1000, centerY: 500, width: 2000, depth: 900, height: 800 });
  const chair = box({ id: 'chair', centerX: 2000 + 400 + 400, centerY: 500, width: 800, depth: 800, height: 800 });
  assert.deepEqual(neighbourStop(sofa, 'right', [chair]), { room: 2400, id: 'chair' });
  assert.deepEqual(neighbourStop(sofa, 'left', [chair]), { room: Infinity, id: undefined });
});
