/**
 * Built-in appliances go into the unit they are let go over (editor/objects/housing.ts):
 * the oven into the tall unit beside it, the microwave under its wall cabinet,
 * and the tall unit does not stop the oven at its edge when it slides along the wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { buildBuiltInPatches, fitIntoHousing, placeInHousingAt } from '@/components/floormap/editor/objects/housing';
import { snapAlongWall } from '@/components/floormap/editor/objects/objectSnap';

const U = 0.1;
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function onWall(id: string, defId: string, from: number, width: number, height: number, bottom: number, depth = 600): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom },
  } as unknown as FloorMapShape;
}

const tall = onWall('tall', 'tall_cabinet', 1000, 600, 2200, 0);
const over = onWall('over', 'wall_cabinet', 2000, 600, 700, 1400, 370);
const base = onWall('base', 'base_cabinet', 1600, 400, 870, 0);
const shapes = [wall, tall, over, base];
const rel = (from: number, w: number, h: number, bottom: number) => ({
  wallId: 'w',
  distanceFromWallStart: from,
  perpendicularOffset: 50,
  width: w,
  depth: 550,
  height: h,
  elevationBottom: bottom,
});

test('an oven let go over the tall unit is centred in it, at the height it was let go', () => {
  const fit = fitIntoHousing('oven', rel(1100, 600, 600, 820), shapes);
  assert.deepEqual(fit, { hostId: 'tall', distanceFromWallStart: 1000, elevationBottom: 820 });
});

test('never into the plinth, never through the top', () => {
  assert.equal(fitIntoHousing('oven', rel(1000, 600, 600, 0), shapes)?.elevationBottom, 150);
  assert.equal(fitIntoHousing('oven', rel(1000, 600, 600, 1900), shapes)?.elevationBottom, 1600);
});

test('a microwave let go near the underside of a wall cabinet goes flush under it', () => {
  assert.deepEqual(fitIntoHousing('microwave', rel(2050, 600, 380, 1480), shapes), {
    hostId: 'over',
    distanceFromWallStart: 2000,
    elevationBottom: 1400,
  });
});

test('nothing changes off a unit, for a unit too narrow, or for what is not built in', () => {
  assert.equal(fitIntoHousing('oven', rel(3000, 600, 600, 800), shapes), null);
  assert.equal(fitIntoHousing('oven', rel(1600, 600, 600, 300), shapes), null, 'the 400 base unit cannot take a 600 oven');
  assert.equal(fitIntoHousing('base_cabinet', rel(1000, 600, 600, 800), shapes), null);
});

test('sliding along the wall, the tall unit lets the oven in; it still stops a base unit', () => {
  const oven = onWall('oven', 'oven', 300, 600, 600, 800, 550);
  const box = onWall('box', 'base_cabinet', 300, 600, 870, 0);
  const all = [...shapes, oven, box];
  assert.equal(Math.round(snapAlongWall('oven', { ...oven.wallRelative!, distanceFromWallStart: 1000 }, all, 10)), 1000);
  const blocked = Math.round(snapAlongWall('box', { ...box.wallRelative!, distanceFromWallStart: 900 }, [...shapes, box], 10));
  assert.ok(blocked + 600 <= 1000 || blocked >= 1600, `base unit stays out of the tall unit (got ${blocked})`);
});

test('a "Högskåp för inbyggd ugn" comes with its oven, centred, 800 up; one it holds is kept', () => {
  const unit = onWall('unit', 'tall_cabinet_oven', 1000, 600, 2200, 0);
  const added = buildBuiltInPatches([{ op: 'add', shape: unit }], [wall, unit]);
  assert.equal(added.length, 1);
  const oven = added[0].op === 'add' ? added[0].shape : null;
  assert.equal(oven?.metadata?.unifiedObjectId, 'oven');
  assert.equal(oven?.wallRelative?.distanceFromWallStart, 1000);
  assert.equal(oven?.wallRelative?.elevationBottom, 800);
  const held = { ...oven!, metadata: { ...oven!.metadata, host: { id: 'unit' } } } as FloorMapShape;
  assert.equal(buildBuiltInPatches([{ op: 'add', shape: unit }], [wall, unit, held]).length, 0);
  assert.equal(buildBuiltInPatches([{ op: 'add', shape: tall }], [wall, tall]).length, 0, 'a plain tall unit brings nothing');
});

test('in the plan, an oven dropped onto a tall unit goes into it at 800; a microwave onto a wall cabinet under it', () => {
  const center = (s: FloorMapShape) => ({ x: s.metadata!.placementX as number, y: s.metadata!.placementY as number });
  const oven = placeInHousingAt('oven', center(tall), shapes, null);
  assert.equal(oven?.wallRelative.distanceFromWallStart, 1000);
  assert.equal(oven?.wallRelative.elevationBottom, 800);
  assert.equal(oven?.wallRelative.perpendicularOffset, 50 + 600 - 550, 'its front flush with the unit');
  assert.equal(placeInHousingAt('microwave', center(over), shapes, null)?.wallRelative.elevationBottom, 1400);
  assert.equal(placeInHousingAt('oven', { x: 300, y: 30 }, shapes, null), null, 'off any unit: the ordinary placement');
});
