/**
 * Objects in or on other objects (docs/vaggvyn-som-universellt-verktyg-2026-10.md §2.1):
 * the oven lands in the tall unit and goes where it goes, the top cabinet sits
 * on the fridge, an overhead unit above a base unit is nobody's child.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { applyPatches } from '@/components/floormap/editor/core/patches';
import { buildObjectSyncPatches } from '@/components/floormap/editor/geometry/objectSync';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import {
  buildHostSyncPatches,
  objectHostOf,
  remapHost,
  withHostedDescendants,
} from '@/components/floormap/editor/objects/objectHost';

const U = 0.1; // world units per mm (the store's default)
const wall: FloorMapShape = {
  id: 'w',
  type: 'wall',
  coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 },
  thicknessMM: 100,
} as FloorMapShape;

/** An object on the wall: left edge `from` mm along it, `bottom` mm up. */
function onWall(id: string, defId: string, from: number, width: number, height: number, bottom: number, depth = 600): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: defId,
      placementX: center.x,
      placementY: center.y,
      customWidthMM: width,
      customDepthMM: depth,
      elevationHeight: height,
      elevationBottom: bottom,
    },
  } as unknown as FloorMapShape;
}

const sync = (shapes: FloorMapShape[], touched: string[]) => applyPatches(shapes, buildHostSyncPatches(shapes, new Set(touched)));
const get = (shapes: FloorMapShape[], id: string) => shapes.find((s) => s.id === id)!;

test('an oven placed in a tall unit is hosted by it; an overhead unit above a base unit is not', () => {
  const tall = onWall('tall', 'tall_cabinet', 1000, 600, 2100, 100);
  const oven = onWall('oven', 'oven', 1000, 600, 600, 800, 560);
  const base = onWall('base', 'base_cabinet', 0, 600, 720, 100);
  const over = onWall('over', 'wall_cabinet', 0, 600, 700, 1400, 350);
  const after = sync([wall, tall, oven, base, over], ['oven', 'over']);
  assert.equal(objectHostOf(get(after, 'oven'))?.id, 'tall');
  assert.equal(objectHostOf(get(after, 'oven'))?.aboveMM, 700);
  assert.equal(objectHostOf(get(after, 'over')), null);
});

test('a top cabinet resting on the fridge is hosted; the host moves along the wall and up, the child follows', () => {
  const fridge = onWall('fridge', 'refrigerator', 2000, 600, 1850, 0);
  const top = onWall('top', 'wall_cabinet', 2000, 600, 400, 1850, 600);
  let shapes = sync([wall, fridge, top], ['top']);
  assert.equal(objectHostOf(get(shapes, 'top'))?.id, 'fridge');

  // Move the fridge 500 mm along the wall, the way the wall view does: a new row.
  const moved = onWall('fridge', 'refrigerator', 2500, 600, 1850, 50);
  shapes = shapes.map((s) => (s.id === 'fridge' ? { ...moved } : s));
  shapes = sync(shapes, ['fridge']);
  const t = get(shapes, 'top');
  assert.equal(Math.round(t.wallRelative!.distanceFromWallStart), 2500);
  assert.equal(Math.round(t.wallRelative!.elevationBottom), 1900);
  assert.equal(Math.round(t.metadata!.placementX as number), Math.round((2500 + 300) * U));
});

test('the wall moves: host and child keep their relation', () => {
  const tall = onWall('tall', 'tall_cabinet', 1000, 600, 2100, 100);
  const oven = onWall('oven', 'oven', 1000, 600, 600, 800, 560);
  let shapes = sync([wall, tall, oven], ['oven']);
  const movedWall = { ...wall, coordinates: { x1: 0, y1: 100, x2: 4000 * U, y2: 100 } } as FloorMapShape;
  shapes = shapes.map((s) => (s.id === 'w' ? movedWall : s));
  shapes = applyPatches(shapes, buildObjectSyncPatches(shapes));
  shapes = sync(shapes, ['tall', 'oven']);
  const o = get(shapes, 'oven');
  assert.equal(objectHostOf(o)?.id, 'tall');
  assert.equal(Math.round(o.wallRelative!.distanceFromWallStart), 1000);
});

test('the child dragged out of its host loses it; a colour change keeps it', () => {
  const tall = onWall('tall', 'tall_cabinet', 1000, 600, 2100, 100);
  const oven = onWall('oven', 'oven', 1000, 600, 600, 800, 560);
  let shapes = sync([wall, tall, oven], ['oven']);
  shapes = shapes.map((s) => (s.id === 'oven' ? { ...s, color: '#ffffff' } : s));
  shapes = sync(shapes, ['oven']);
  assert.equal(objectHostOf(get(shapes, 'oven'))?.id, 'tall');
  const out = onWall('oven', 'oven', 2400, 600, 600, 800, 560);
  shapes = shapes.map((s) => (s.id === 'oven' ? { ...out, metadata: { ...out.metadata, host: s.metadata!.host } } : s));
  shapes = sync(shapes, ['oven']);
  assert.equal(objectHostOf(get(shapes, 'oven')), null);
});

test('delete and copy take what is hosted along; a copy without its host drops it', () => {
  const shapes = [
    { id: 'mirror' },
    { id: 'lamp', metadata: { host: { id: 'mirror' } } },
    { id: 'spot', metadata: { host: { id: 'lamp' } } },
    { id: 'other' },
  ] as unknown as FloorMapShape[];
  assert.deepEqual([...withHostedDescendants(['mirror'], shapes)].sort(), ['lamp', 'mirror', 'spot']);
  const copy = structuredClone(shapes[1]);
  remapHost(copy, new Map([['mirror', 'mirror2']]));
  assert.equal(objectHostOf(copy)?.id, 'mirror2');
  const alone = structuredClone(shapes[1]);
  remapHost(alone, new Map());
  assert.equal(objectHostOf(alone), null);
});
