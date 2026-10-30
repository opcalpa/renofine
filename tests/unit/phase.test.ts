/**
 * Fasning (phasing-existing-demolish-new): befintligt / rivs / nytt on walls,
 * openings and objects, and rivning counted apart in Mängder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { asNew, commonPhase, inStage, isPhaseable, phaseForNew, phaseOf, phaseUpdates, shapesInStage, shownPhase } from '@/components/floormap/editor/phase';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';

const U = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, phase?: string): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM: 2500, metadata: phase ? { phase } : {} }) as unknown as FloorMapShape;
const door = (id: string, wallId: string, phase?: string): FloorMapShape =>
  ({ id, type: 'opening', parentWallId: wallId, openingKind: 'door', positionOnWall: 0.5, metadata: { widthMM: 900, heightMM: 2100, ...(phase ? { phase } : {}) } }) as unknown as FloorMapShape;
const boundary = { id: 'b', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 1, y2: 0 }, metadata: { wallKind: 'boundary' } } as unknown as FloorMapShape;
const room = { id: 'r', type: 'room', coordinates: { points: [] } } as unknown as FloorMapShape;

test('a missing phase is existing: old plans read as they always did', () => {
  assert.equal(phaseOf(wall('w', 0, 0, 1, 0)), 'existing');
  assert.equal(phaseOf(wall('w', 0, 0, 1, 0, 'nonsense')), 'existing');
  assert.equal(phaseOf(wall('w', 0, 0, 1, 0, 'demolish')), 'demolish');
  assert.equal(phaseOf(null), 'existing');
});

test('walls, openings and library objects have a phase; a room boundary and a room do not', () => {
  assert.equal(isPhaseable(wall('w', 0, 0, 1, 0)), true);
  assert.equal(isPhaseable(door('d', 'w')), true);
  assert.equal(isPhaseable({ id: 'o', type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet' } } as unknown as FloorMapShape), true);
  assert.equal(isPhaseable(boundary), false);
  assert.equal(isPhaseable(room), false);
});

test('with fasning off everything is drawn as existing; on, a door goes with its wall unless it says otherwise', () => {
  const gone = wall('w', 0, 0, 1, 0, 'demolish');
  assert.equal(shownPhase(gone, false), 'existing');
  assert.equal(shownPhase(gone, true), 'demolish');
  assert.equal(shownPhase(door('d', 'w'), true, gone), 'demolish');
  assert.equal(shownPhase(door('d', 'w', 'new'), true, gone), 'new');
  assert.equal(shownPhase(door('d', 'w'), true, wall('w', 0, 0, 1, 0)), 'existing');
});

test('setting existing removes the field; the rest of the metadata is kept', () => {
  const w = wall('w', 0, 0, 1, 0, 'new');
  (w.metadata as Record<string, unknown>).wallKind = 'glass';
  assert.deepEqual(phaseUpdates(w, 'existing').metadata, { wallKind: 'glass' });
  assert.deepEqual(phaseUpdates(w, 'demolish').metadata, { wallKind: 'glass', phase: 'demolish' });
});

test('one phase for a selection, or null when they differ', () => {
  assert.equal(commonPhase([wall('a', 0, 0, 1, 0, 'new'), door('d', 'a', 'new')]), 'new');
  assert.equal(commonPhase([wall('a', 0, 0, 1, 0, 'new'), door('d', 'a')]), null);
  assert.equal(commonPhase([room]), null);
});

test('what is drawn with fasning on is new; a copy too; a room boundary never', () => {
  assert.deepEqual(phaseForNew(true), { phase: 'new' });
  assert.deepEqual(phaseForNew(false), {});
  assert.equal(phaseOf(asNew(wall('w', 0, 0, 1, 0))), 'new');
  assert.equal(asNew(boundary).metadata?.phase, undefined);
});

// A 4 × 3 m kitchen; the north wall is torn out with its door, a base cabinet goes, one stays.
const walls = [wall('n', 0, 0, 4000, 0, 'demolish'), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));
const kitchen = { id: 'kitchen', type: 'room', coordinates: { points: rect(50, 50, 3950, 2950) } } as unknown as FloorMapShape;
function cabinet(id: string, wallId: string, from: number, phase?: string): FloorMapShape {
  const host = walls.find((w) => w.id === wallId)!;
  const wallRelative = { wallId, distanceFromWallStart: from, perpendicularOffset: 50, width: 600, depth: 600, height: 720, elevationBottom: 100 };
  const { center, rotation } = worldFromWallRelative(wallRelative, host)!;
  return {
    id, type: 'freehand', coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] }, rotation, wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', placementX: center.x, placementY: center.y, customWidthMM: 600, customDepthMM: 600, elevationHeight: 720, elevationBottom: 100, ...(phase ? { phase } : {}) },
  } as unknown as FloorMapShape;
}

test('rivning counted apart: the wall that goes is no face, its door and its cabinet are not bought', () => {
  const shapes = [...walls, door('dn', 'n'), cabinet('on-gone-wall', 'n', 1000), cabinet('goes', 'e', 500, 'demolish'), cabinet('stays', 'e', 1500), kitchen];
  const t = roomTakeoff(kitchen, shapes, 2400);
  assert.equal(t.faces.length, 3);
  assert.equal(t.faces.some((f) => f.wallId === 'n'), false);
  // 3 900 mm of the north wall at 2 500, minus the 900 × 2 100 door.
  assert.equal(t.demolition.wallSqm, Math.round((3.9 * 2.5 - 0.9 * 2.1) * 100) / 100);
  assert.equal(t.demolition.openings, 1);
  assert.equal(t.demolition.objects, 2);
  assert.deepEqual(t.openings, {});
  assert.deepEqual(Object.fromEntries(t.objects.map((o) => [o.defId, o.count])), { base_cabinet: 1 });
});

test('nothing torn out: rivning is all zero and the quantities are as before', () => {
  const plain = walls.map((w) => ({ ...w, metadata: {} }));
  const t = roomTakeoff(kitchen, [...plain, kitchen], 2400);
  assert.deepEqual(t.demolition, { wallSqm: 0, openings: 0, objects: 0 });
  assert.equal(t.faces.length, 4);
});

test('the stages: the rivningsplan leaves out the new, the finished layout leaves out what is torn out', () => {
  const wall = (id: string, phase?: string) => ({ id, type: 'wall', coordinates: { x1: 0, y1: 0, x2: 1, y2: 0 }, metadata: phase ? { phase } : {} }) as FloorMapShape;
  const torn = wall('w1', 'demolish'), built = wall('w2', 'new'), kept = wall('w3');
  const door = { id: 'd', type: 'opening', parentWallId: 'w1', metadata: {} } as unknown as FloorMapShape;
  assert.deepEqual([torn, built, kept].map((s) => inStage(s, 'before', true)), [true, false, true]);
  assert.deepEqual([torn, built, kept].map((s) => inStage(s, 'after', true)), [false, true, true]);
  // A door in a wall that is torn out goes with it.
  assert.equal(inStage(door, 'after', true, torn), false);
  // Fasning off: everything, whatever the stage says.
  assert.equal(inStage(built, 'before', false), true);
});

test('a stage hands the plan, the 3D and the wall view the same shapes; a door goes with its torn-out wall', () => {
  const torn = wall('t', 0, 0, 1000, 0, 'demolish');
  const built = wall('n', 0, 1000, 1000, 1000, 'new');
  const kept = wall('k', 0, 0, 0, 1000);
  const inTorn = door('d', 't');
  const all = [torn, built, kept, inTorn, room];
  assert.equal(shapesInStage(all, 'all', true), all);
  assert.equal(shapesInStage(all, 'after', false), all);
  assert.deepEqual(shapesInStage(all, 'before', true).map((s) => s.id), ['t', 'k', 'd', 'r']);
  assert.deepEqual(shapesInStage(all, 'after', true).map((s) => s.id), ['n', 'k', 'r']);
});
