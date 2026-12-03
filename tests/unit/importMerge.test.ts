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

/** Apply a landing to a shape list, as the dialog does. */
const apply = (shapes: FloorMapShape[], landing: ReturnType<typeof landOnWall>) => {
  const gone = new Set(landing.remove ?? []);
  const updated = shapes.filter((s) => !gone.has(s.id)).map((s) => {
    const u = landing.update.find((x) => x.id === s.id);
    return u ? ({ ...s, ...u.updates } as FloorMapShape) : s;
  });
  return [...updated, ...landing.add];
};
const layout = (shapes: FloorMapShape[]) =>
  shapes.map((s) => `${s.metadata?.unifiedObjectId}@${s.wallRelative!.distanceFromWallStart}+${s.wallRelative!.width}`).sort();

test('the living twin: plan + view rev A + rev B gives what rev B alone gives; a cabinet rev B drops goes', () => {
  const plan = [onWall('m1', 0, 600, 0), onWall('m2', 600, 600, 0)];
  const revA = [onWall('a1', 0, 600, 0), onWall('a2', 600, 600, 0), onWall('a3', 1200, 600, 0)];
  const revB = [onWall('b1', 0, 600, 0), onWall('b2', 600, 600, 0, 'tall_cabinet')];
  const afterA = apply(plan, landOnWall(revA, plan));
  const landing = landOnWall(revB, afterA);
  const afterB = apply(afterA, landing);
  assert.deepEqual(layout(afterB), layout(apply(plan, landOnWall(revB, plan))));
  assert.equal(landing.remove?.length, 1);
  assert.equal(landing.same, 1);
});

test('a cabinet changed by hand after a view drew it stays as the user made it when the next view comes', () => {
  const plan = [onWall('m1', 0, 600, 0)];
  const afterA = apply(plan, landOnWall([onWall('a1', 0, 600, 0)], plan));
  // The user widens it to 800.
  const edited = afterA.map((s) => ({ ...s, wallRelative: { ...s.wallRelative!, width: 800 } }) as FloorMapShape);
  const landing = landOnWall([onWall('b1', 0, 600, 0)], edited);
  assert.deepEqual(landing.kept, ['m1']);
  assert.equal(landing.update.length, 0);
  assert.equal(apply(edited, landing)[0].wallRelative!.width, 800);
});

test('a view without upper cabinets takes none away, and the plan\'s own modules are never "missing"', () => {
  const plan = [onWall('m1', 0, 600, 0), onWall('m2', 600, 600, 0)];
  const afterA = apply(plan, landOnWall([onWall('u1', 0, 600, 1500, 'wall_cabinet')], plan));
  const landing = landOnWall([onWall('b1', 0, 600, 0)], afterA);
  assert.deepEqual(landing.remove, []);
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

test("a wall view's mirror landing on the plan's basin box takes nothing of the box's size or kind (Rum 4, 27 nov)", () => {
  const basin = onWall('b1', 0, 600, 0, 'plumbing_basin', 'plumbing');
  basin.metadata = { ...basin.metadata, customDepthMM: 450, fixtureKind: 'basin', origin: { kind: 'plan' } };
  const mirror = onWall('m', 0, 600, 0, 'plumbing_mirror', 'plumbing');
  const { update } = landOnWall([mirror], [basin]);
  assert.equal(update.length, 1);
  const meta = update[0].updates.metadata as Record<string, unknown>;
  assert.equal(meta.customDepthMM, undefined);
  assert.equal(meta.fixtureKind, undefined);
  assert.equal(meta.productUrl, 'kept');
});
