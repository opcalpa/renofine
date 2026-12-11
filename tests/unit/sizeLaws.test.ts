/**
 * Ett mått per sak (docs/beslut-fable-2026-12-11-ett-matt-per-sak.md): whichever way a size is written, every
 * reader gives the same four figures. Carl 11 dec: the bathroom mirror moved in 3D but never changed size,
 * because 3D read the import's first reading (dimensions3D) before the mirror's own size.
 *
 * Laws, for every library sort, free and on a wall:
 *  1. A grip or a typed figure (objectSizeUpdates through the command) is what objectSize, the wall copy
 *     and the 3D scene show.
 *  2. A write to the wall copy only (the wall view's way) is the object's size too.
 *  3. A saved row with an import reading and copies that differ loads as one size, without dimensions3D.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { resetHistory } from '@/components/floormap/editor/core/executor';
import { ALL_OBJECTS } from '@/components/floormap/objectLibrary';
import { buildObjectShape, worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '@/components/floormap/editor/objects/objectSize';
import { resolveSceneObject } from '@/components/floormap/3d/utils/sceneObjects';
import { rowToShape, shapeToRow } from '@/components/floormap/utils/shapeRow';
import type { FloorMapShape } from '@/components/floormap/types';

const PPM = 0.1;
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 8000 * PPM, y2: 0 }, thicknessMM: 100, heightMM: 2500 } as FloorMapShape;

function reset(shapes: FloorMapShape[]) {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PPM },
    shapes,
    selectedShapeIds: [],
  });
  resetHistory();
}

const get = (id: string) => useFloorMapStore.getState().shapes.find((s) => s.id === id)!;

function placed(def: (typeof ALL_OBJECTS)[number], onWall: boolean): FloorMapShape {
  if (!onWall) return buildObjectShape(def, { x: 400, y: 400 }, 0, 'p', null, 1);
  const rel = {
    wallId: 'w',
    distanceFromWallStart: 1000,
    perpendicularOffset: 50,
    width: def.dimensions.width,
    depth: def.dimensions.depth,
    height: def.dimensions.height,
    elevationBottom: def.wallBehavior.defaultElevationMM ?? 0,
  };
  const at = worldFromWallRelative(rel, wall)!;
  return buildObjectShape(def, at.center, at.rotation, 'p', rel, 1);
}

/** Every reader agrees with objectSize, and the library object carries no second size. */
function agrees(s: FloorMapShape, label: string) {
  const size = objectSize(s)!;
  assert.ok(size, `${label}: objectSize`);
  assert.equal(s.dimensions3D, undefined, `${label}: no dimensions3D`);
  if (s.wallRelative) {
    assert.equal(s.wallRelative.width, size.width, `${label}: wall copy width`);
    assert.equal(s.wallRelative.depth, size.depth, `${label}: wall copy depth`);
    assert.equal(s.wallRelative.height, size.height, `${label}: wall copy height`);
    assert.equal(s.wallRelative.elevationBottom, size.bottom, `${label}: wall copy bottom`);
  }
  const scene = resolveSceneObject(s, PPM, [wall, s]);
  if (scene && !s.metadata?.footprint) {
    assert.equal(Math.round(scene.width), Math.round(size.width), `${label}: 3D width`);
    assert.equal(Math.round(scene.depth), Math.round(size.depth!), `${label}: 3D depth`);
    assert.equal(Math.round(scene.height), Math.round(size.height!), `${label}: 3D height`);
  }
}

const SORTS = ALL_OBJECTS.filter((d) => d.dimensions.width > 0 && d.dimensions.depth > 0 && d.dimensions.height > 0);

test('law 1: a grip or a typed figure is the size every reader shows, for every sort', () => {
  for (const def of SORTS) {
    for (const onWall of [false, true]) {
      const s = placed(def, onWall);
      reset([wall, s]);
      const label = `${def.id}${onWall ? ' on wall' : ''}`;
      agrees(get(s.id), `${label} as placed`);
      const next = { width: def.dimensions.width + 100, depth: def.dimensions.depth + 20, height: def.dimensions.height + 30 };
      const updates = objectSizeUpdates(get(s.id), next, useFloorMapStore.getState().shapes, { along: 'start' });
      if (!updates) continue;
      execute('shape.update', { id: s.id, updates });
      const after = get(s.id);
      agrees(after, `${label} resized`);
      assert.equal(objectSize(after)!.width, next.width, `${label}: width written`);
    }
  }
});

test('law 2: writing only the wall copy (the wall view) changes the object itself', () => {
  for (const def of SORTS) {
    const s = placed(def, true);
    reset([wall, s]);
    const rel = get(s.id).wallRelative!;
    useFloorMapStore.getState().updateShape(s.id, { wallRelative: { ...rel, width: rel.width + 150, height: (rel.height ?? 0) + 40 } });
    const after = get(s.id);
    agrees(after, `${def.id} wall copy written`);
    assert.equal(objectSize(after)!.width, rel.width + 150, `${def.id}: width from the copy`);
  }
});

test('law 3: Carl\'s mirror loads as one size: its own 650 × 750, the import reading gone', () => {
  const rel = { wallId: 'w', distanceFromWallStart: 375, perpendicularOffset: 50, width: 650, depth: 50, height: 750, elevationBottom: 1290 };
  const at = worldFromWallRelative(rel, wall)!;
  const mirror = {
    ...placed(SORTS.find((d) => d.id === 'plumbing_mirror')!, true),
    id: 'mirror',
    wallRelative: rel,
    dimensions3D: { width: 1950, depth: 30, height: 1020 },
  } as FloorMapShape;
  mirror.metadata = { ...mirror.metadata, placementX: at.center.x, placementY: at.center.y, customWidthMM: 650, customDepthMM: 50, elevationHeight: 750, elevationBottom: 1290 };
  const loaded = rowToShape(shapeToRow(mirror, 'p', 'proj'));
  agrees(loaded, 'mirror loaded');
  assert.deepEqual([objectSize(loaded)!.width, objectSize(loaded)!.height], [650, 750]);
});

test('law 3: an import reading fills only what the object was never given, then is gone', () => {
  const bed = { ...placed(SORTS.find((d) => d.id === 'furniture_bed_double')!, false), id: 'bed', dimensions3D: { width: 1400, depth: 1900, height: 550 } } as FloorMapShape;
  delete bed.metadata!.customWidthMM;
  reset([wall, bed]);
  const s = get('bed');
  agrees(s, 'bed');
  assert.deepEqual([objectSize(s)!.width, objectSize(s)!.depth], [1400, 1900]);
});

test('law 3: copies that drifted apart load as what the plan and 3D showed', () => {
  const cab = placed(SORTS.find((d) => d.id === 'base_cabinet')!, true);
  const drifted = {
    ...cab,
    id: 'cab',
    wallRelative: { ...cab.wallRelative!, width: 799.888, elevationBottom: 60 },
    metadata: { ...cab.metadata, customWidthMM: 800, elevationBottom: 80 },
  } as FloorMapShape;
  reset([wall, drifted]);
  const s = get('cab');
  agrees(s, 'cabinet');
  assert.deepEqual([objectSize(s)!.width, objectSize(s)!.bottom], [800, 60]);
});
