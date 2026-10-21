/**
 * mm-bytet (granskningens beslut 3, steg 3): a row can be written in millimetres (schema_version 2)
 * and every reader turns it back into world units. A world field left unscaled, or a millimetre field
 * scaled, writes a wrong measure into a real drawing without a sound, so each field is pinned here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeDataInMm, shapeDataInWorld, MM_SCHEMA } from '@/lib/shapeUnits';
import * as twin from '../../supabase/functions/_shared/shapeUnits';
import { rowToShape, shapeToRow, type ShapeRow } from '@/components/floormap/utils/shapeRow';
import type { FloorMapShape } from '@/components/floormap/types';

const world = {
  coordinates: { x1: 12.5, y1: -3, x2: 260.25, y2: 40 },
  points: { x1: 12.5, y1: -3, x2: 260.25, y2: 40 },
  fontSize: 24,
  floorZones: [{ id: 'z', points: [{ x: 1, y: 2 }], label: 'Klinker', heating: true }],
  thicknessMM: 150,
  heightMM: 2400,
  rotation: 45,
  positionOnWall: 0.25,
  strokeWidth: 2,
  area: 12.4,
  dimensions3D: { width: 600, height: 850, depth: 600 },
  wallRelative: { wallId: 'w', distanceFromWallStart: 500, perpendicularOffset: 0, elevationBottom: 0 },
  metadata: {
    placementX: 100.5, placementY: 7, rotation: 90, scale: 1, lengthMM: 2475, widthMM: 900,
    customWidthMM: 600, depth: 600, elevationHeight: 2100, elevationBottom: 0,
    footprint: [{ x: -300, y: -300 }, { x: 300, y: -300 }, { x: 0, y: 300 }],
  },
};

const near = (a: unknown, b: unknown, path = ''): void => {
  if (typeof a === 'number' && typeof b === 'number') {
    assert.ok(Math.abs(a - b) < 1e-9, `${path}: ${a} != ${b}`);
    return;
  }
  if (a && typeof a === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b as object).sort(), path);
    for (const k of Object.keys(a)) near((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
    return;
  }
  assert.equal(a, b, path);
};

test('world fields become millimetres, millimetre fields and the rest stay as they are', () => {
  const mm = shapeDataInMm(world);
  assert.deepEqual(mm.coordinates, { x1: 125, y1: -30, x2: 2602.5, y2: 400 });
  assert.deepEqual(mm.points, mm.coordinates);
  assert.equal(mm.fontSize, 240);
  assert.deepEqual(mm.floorZones[0].points, [{ x: 10, y: 20 }]);
  assert.equal(mm.floorZones[0].label, 'Klinker');
  assert.equal(mm.metadata.placementX, 1005);
  assert.equal(mm.metadata.placementY, 70);
  for (const key of ['thicknessMM', 'heightMM', 'rotation', 'positionOnWall', 'strokeWidth', 'area', 'dimensions3D', 'wallRelative'] as const) {
    assert.deepEqual(mm[key], world[key], key);
  }
  const { placementX: _x, placementY: _y, ...restMeta } = mm.metadata;
  const { placementX: _wx, placementY: _wy, ...worldMeta } = world.metadata;
  assert.deepEqual(restMeta, worldMeta, 'lengthMM, footprint and the other mm fields are untouched');
});

test('a version 2 row reads back as the world units it was written from; version 1 is left alone', () => {
  near(shapeDataInWorld(shapeDataInMm(world), MM_SCHEMA), world);
  assert.equal(shapeDataInWorld(world, 1), world);
  assert.equal(shapeDataInWorld(world, null), world);
});

test('the edge twin (get-worker-data) agrees with the app', () => {
  assert.deepEqual(twin.shapeDataInMm(world), shapeDataInMm(world));
  const mm = shapeDataInMm(world);
  assert.deepEqual(twin.shapeDataInWorld(mm, 2), shapeDataInWorld(mm, 2));
  const res = twin.inWorldUnits({ data: [{ id: 'a', shape_data: mm, schema_version: 2 }, { id: 'b', shape_data: world, schema_version: 1 }], error: null });
  near(res.data![0].shape_data, world);
  assert.equal(res.data![1].shape_data, world);
});

test('a shape saved as version 2 loads as the same shape as one saved as version 1', () => {
  const room = {
    id: 'r', type: 'room', planId: 'p', roomId: 'room-1', name: 'Kök', color: '#34D399',
    coordinates: { points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 200.5 }] },
    floorZones: [{ id: 'z', points: [{ x: 10, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 50 }] }],
  } as unknown as FloorMapShape;
  const db = (v: number) => JSON.parse(JSON.stringify(shapeToRow(room, 'p', 'proj', v))) as ShapeRow;
  const v2 = db(2);
  assert.equal(v2.schema_version, 2);
  assert.deepEqual((v2.shape_data!.coordinates as { points: unknown[] }).points[2], { x: 4000, y: 2005 });
  near(rowToShape(v2), rowToShape(db(1)));
});

test('a row saved, loaded and saved again is the same row (no drift in the last decimal)', () => {
  const shape = { coordinates: { x1: 20.900000000000002, y1: 1 / 3, x2: 997.3432435162872, y2: -0.1 } };
  const once = shapeDataInMm(shape);
  const twice = shapeDataInMm(shapeDataInWorld(once, MM_SCHEMA));
  assert.deepEqual(twice, once);
});
