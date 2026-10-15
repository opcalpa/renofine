/**
 * Koppla före skapa: an imported object that lands where one of its kind
 * stands updates it (same id), and every import can be listed and taken out.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importsOnPlan, landByPosition, landOnWall, landZones } from '@/components/floormap/editor/importMerge';
import type { FloorMapShape } from '@/components/floormap/types';

const onWall = (id: string, from: number, width: number, bottom: number, unifiedObjectId = 'base_cabinet', objectCategory = 'kitchen') =>
  ({
    id, type: 'freehand', objectCategory, coordinates: { points: [] },
    wallRelative: { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 0, elevationBottom: bottom, width, height: 800, depth: 600 },
    metadata: { isUnifiedObject: true, unifiedObjectId, productUrl: 'kept' },
  }) as unknown as FloorMapShape;

test("the plan's 600 module where the wall view draws a tall cabinet becomes that cabinet (same id, user's data kept)", () => {
  const plan = [onWall('m1', 0, 600, 0), onWall('m2', 600, 600, 0)];
  const view = [onWall('new-tall', 600, 600, 0, 'tall_cabinet')];
  const { add, update } = landOnWall(view, plan);
  assert.equal(add.length, 0);
  assert.equal(update.length, 1);
  assert.equal(update[0].id, 'm2');
  assert.equal(update[0].updates.metadata?.unifiedObjectId, 'tall_cabinet');
  assert.equal(update[0].updates.metadata?.productUrl, 'kept');
});

test('a hung cabinet never replaces one on the floor, and a lamp is never a cabinet', () => {
  const plan = [onWall('base', 0, 600, 0), onWall('lamp', 0, 600, 1600, 'wall_light', 'lighting')];
  const { add, update } = landOnWall([onWall('upper', 0, 600, 1500, 'wall_cabinet')], plan);
  assert.equal(update.length, 0);
  assert.equal(add.length, 1);
});

test('the same sheet read twice lands on what the first read put there', () => {
  const first = [onWall('a', 0, 600, 0), onWall('b', 600, 600, 0)];
  const again = [onWall('x', 0, 600, 0), onWall('y', 600, 600, 0)];
  const { add, update } = landOnWall(again, first);
  assert.equal(add.length, 0);
  assert.deepEqual(update.map((u) => u.id), ['a', 'b']);
});

const lamp = (id: string, x: number, y: number) =>
  ({ id, type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: 'ceiling_lamp', placementX: x, placementY: y } }) as unknown as FloorMapShape;

test('a lamp within half a module of the same lamp updates it; farther away it is a new lamp', () => {
  const { add, update } = landByPosition([lamp('n1', 10, 0), lamp('n2', 100, 0)], [lamp('old', 0, 0)], 30);
  assert.deepEqual(update.map((u) => u.id), ['old']);
  assert.deepEqual(add.map((s) => s.id), ['n2']);
});

test('a zone where a new one lands is replaced, not doubled', () => {
  const sq = (x: number) => [{ x, y: 0 }, { x: x + 10, y: 0 }, { x: x + 10, y: 10 }, { x, y: 10 }];
  const zones = landZones([{ id: 'old', points: sq(0) }, { id: 'keep', points: sq(100) }], [{ id: 'new', points: sq(1) }], 5);
  assert.deepEqual(zones.map((z) => z.id), ['keep', 'new']);
});

test('imports are listed newest first, with their name, time, shapes and zones', () => {
  const shapes = [
    { id: 'w1', type: 'wall', metadata: { importId: 'vector-import-1760000000000', importName: 'Layout.pdf' } },
    { id: 'c1', type: 'freehand', metadata: { importId: 'elevation-import-1760000100000', importName: 'Kitchen.pdf' } },
    { id: 'r1', type: 'room', metadata: {}, floorZones: [{ id: 'z', points: [], importId: 'sheet-import-1760000200000' }] },
  ] as unknown as FloorMapShape[];
  const list = importsOnPlan(shapes, null);
  assert.deepEqual(list.map((i) => i.importId), ['sheet-import-1760000200000', 'elevation-import-1760000100000', 'vector-import-1760000000000']);
  assert.equal(list[2].name, 'Layout.pdf');
  assert.deepEqual(list[0].zoneRooms, ['r1']);
  assert.ok(list[1].at instanceof Date);
});
