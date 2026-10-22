/**
 * Rivs on part of a long wall (phasing-existing-demolish-new, rest c): the wall along the bathroom and the
 * kitchen is one line; tearing out the kitchen's piece cuts the wall where the wall between the rooms meets
 * it, and only that piece is torn out. The bathroom's piece, its door and the rooms stay as they were.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { undo } from '@/components/floormap/editor/core/executor';
import { applyPhaseToPart } from '@/components/floormap/editor/phaseAction';
import { splitWallPatches, wallCuts, wallPartAt, wallParts } from '@/components/floormap/editor/geometry/wallSplit';
import { dimensionRuns } from '@/components/floormap/editor/geometry/wallRun';
import { applyPatches } from '@/components/floormap/editor/core/patches';
import { buildRoomReconcilePatches } from '@/components/floormap/editor/geometry/roomReconciler';
import type { FloorMapPlan, FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2500, metadata: { lengthMM: Math.hypot(x2 - x1, y2 - y1) }, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = (id: string, name: string, x0: number, x1: number): FloorMapShape =>
  ({ id, type: 'room', planId: 'p', name, metadata: { boundToWalls: true }, coordinates: { points: [{ x: x0 * K, y: 50 * K }, { x: x1 * K, y: 50 * K }, { x: x1 * K, y: 2950 * K }, { x: x0 * K, y: 2950 * K }] } }) as unknown as FloorMapShape;
const door = (): FloorMapShape =>
  ({ id: 'door', type: 'opening', planId: 'p', openingKind: 'door', parentWallId: 'top', positionOnWall: 1000 / 6000, metadata: { widthMM: 800 } }) as unknown as FloorMapShape;
const shelf = (): FloorMapShape =>
  ({ id: 'shelf', type: 'freehand', planId: 'p', coordinates: { points: [] }, wallRelative: { wallId: 'top', distanceFromWallStart: 4000, perpendicularOffset: 50, elevationBottom: 1400, width: 600, height: 300, depth: 300 }, metadata: { isUnifiedObject: true, unifiedObjectId: 'board_shelf' } }) as unknown as FloorMapShape;

// 6 × 3 m: Badrum 0–2 500 | Kök 2 500–6 000, one top wall along both.
const plan = (): FloorMapShape[] => [
  wall('top', 0, 0, 6000, 0),
  wall('right', 6000, 0, 6000, 3000),
  wall('bottom', 6000, 3000, 0, 3000),
  wall('left', 0, 3000, 0, 0),
  wall('mid', 2500, 0, 2500, 3000),
  room('bad', 'Badrum', 50, 2450),
  room('kok', 'Kök', 2550, 5950),
  door(),
  shelf(),
];

/** A room as the user sees it: its name, its size and its corners (where the outline starts does not matter). */
const corners = (pts: { x: number; y: number }[]) => pts.map((p) => `${+p.x.toFixed(6)},${+p.y.toFixed(6)}`).sort();
const roomsOf = (shapes: FloorMapShape[]) =>
  shapes
    .filter((s) => s.type === 'room')
    .map((r) => ({ id: r.id, name: r.name, area: r.area, corners: corners((r.coordinates as { points: { x: number; y: number }[] }).points ?? []) }));

const load = (shapes: FloorMapShape[]) =>
  useFloorMapStore.setState({
    plans: [{ id: 'p', name: 'Plan', viewSettings: { phasing: true } } as unknown as FloorMapPlan],
    currentPlanId: 'p',
    shapes,
    selectedShapeIds: [],
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
  });

test('the top wall is cut where the wall between the rooms meets it, and nowhere else', () => {
  load(plan());
  const shapes = useFloorMapStore.getState().shapes;
  const top = shapes.find((s) => s.id === 'top')!;
  const cuts = wallCuts(top, shapes, 'p');
  assert.equal(cuts.length, 1);
  assert.ok(Math.abs(cuts[0] - 2500 / 6000) < 1e-9);
  assert.deepEqual(wallCuts(shapes.find((s) => s.id === 'mid')!, shapes, 'p'), [], 'a wall that only ends at others has no T');
});

test('the parts are named by the room they run along; a right-click finds the piece under it', () => {
  load(plan());
  const shapes = useFloorMapStore.getState().shapes;
  const top = shapes.find((s) => s.id === 'top')!;
  assert.deepEqual(wallParts(top, shapes, 'p').map((p) => p.room?.name), ['Badrum', 'Kök']);
  assert.equal(wallPartAt(top, shapes, 'p', { x: 4000 * K, y: 40 * K })?.room?.name, 'Kök');
  // From outside the house the same spot still means the kitchen's piece.
  assert.equal(wallPartAt(top, shapes, 'p', { x: 4000 * K, y: -40 * K })?.room?.name, 'Kök');
  assert.deepEqual(wallParts(shapes.find((s) => s.id === 'left')!, shapes, 'p'), [], 'a wall along one room has no parts');
});

test('splitting keeps the line, moves the shelf to its piece and keeps the door where it stands', () => {
  const shapes = plan();
  const top = shapes[0];
  let n = 0;
  const { patches, pieces } = splitWallPatches(top, [2500 / 6000], shapes, () => `new${n++}`);
  const after = applyPatches(shapes, patches);
  assert.deepEqual(pieces.map((p) => p.id), ['top', 'new0']);
  const a = after.find((s) => s.id === 'top')!.coordinates as { x2: number };
  const b = after.find((s) => s.id === 'new0')!.coordinates as { x1: number; x2: number };
  assert.ok(Math.abs(a.x2 - 250) < 1e-9 && Math.abs(b.x1 - 250) < 1e-9 && Math.abs(b.x2 - 600) < 1e-9);
  const d = after.find((s) => s.id === 'door')!;
  assert.equal(d.parentWallId, 'top');
  assert.ok(Math.abs((d.positionOnWall ?? 0) * 2500 - 1000) < 1e-6, 'the door stays 1 000 mm from the corner');
  const sh = after.find((s) => s.id === 'shelf')!;
  assert.equal(sh.wallRelative?.wallId, 'new0');
  assert.ok(Math.abs((sh.wallRelative?.distanceFromWallStart ?? 0) - 1500) < 1e-6);
});

test('Rivs on the kitchen piece: two walls, one torn out, one untouched, rooms unchanged; one undo takes it all back', () => {
  // The rooms as the planner holds them once loaded: settled on their walls.
  load(plan());
  load(applyPatches(plan(), buildRoomReconcilePatches(plan())));
  const before = useFloorMapStore.getState().shapes;
  const roomsBefore = roomsOf(before);
  const top = before.find((s) => s.id === 'top')!;
  const kitchen = wallParts(top, before, 'p').find((p) => p.room?.name === 'Kök')!;
  applyPhaseToPart('top', kitchen, 'demolish');

  const after = useFloorMapStore.getState().shapes;
  const along = after.filter((s) => s.type === 'wall' && (s.coordinates as { y1: number; y2: number }).y1 === 0 && (s.coordinates as { y2: number }).y2 === 0);
  assert.equal(along.length, 2);
  const torn = along.filter((s) => s.metadata?.phase === 'demolish');
  assert.equal(torn.length, 1);
  assert.ok(Math.abs((torn[0].coordinates as { x1: number }).x1 - 255) < 1e-9, 'the kitchen piece is torn out, from the kitchen face of the wall between the rooms to the corner');
  assert.equal(after.find((s) => s.id === 'top')!.metadata?.phase, undefined, 'the bathroom piece stays');
  assert.deepEqual(roomsOf(after), roomsBefore, "the rooms keep their floor, name and size");
  assert.deepEqual(useFloorMapStore.getState().selectedShapeIds, [torn[0].id]);

  undo();
  const back = useFloorMapStore.getState().shapes;
  assert.equal(back.filter((s) => s.type === 'wall').length, 5);
  assert.equal(back.find((s) => s.id === 'top')!.metadata?.phase, undefined);
  assert.equal((back.find((s) => s.id === 'top')!.coordinates as { x2: number }).x2, 600);
  assert.equal(back.find((s) => s.id === 'shelf')!.wallRelative?.wallId, 'top');
});

test('the piece that goes and the piece that stays keep a length each, not one figure for both', () => {
  load(applyPatches(plan(), buildRoomReconcilePatches(plan())));
  const shapes = useFloorMapStore.getState().shapes;
  const kitchen = wallParts(shapes.find((s) => s.id === 'top')!, shapes, 'p').find((p) => p.room?.name === 'Kök')!;
  const tops = () => useFloorMapStore.getState().shapes.filter((s) => s.type === 'wall' && (s.coordinates as { y1: number; y2: number }).y1 === 0 && (s.coordinates as { y2: number }).y2 === 0);
  applyPhaseToPart('top', kitchen, 'existing');
  assert.equal(dimensionRuns(tops(), tops()).length, 1, 'split but alike: one length, as before');
  undo();
  applyPhaseToPart('top', kitchen, 'demolish');
  assert.equal(dimensionRuns(tops(), tops()).length, 2);
});
