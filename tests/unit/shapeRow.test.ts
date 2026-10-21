/**
 * Granskningen 2026-10-20 (DATA-01): the save listed 44 of the shape's 68
 * fields by hand, so hiding a sofa, grouping a kitchen or styling a text was
 * gone after a reload. Every key of FloorMapShape must survive the trip
 * through floor_map_shapes; `satisfies Record<keyof FloorMapShape, unknown>`
 * makes the typecheck fail here the day a field is added without a value below.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowToShape, shapeToRow, SHAPE_SCHEMA_VERSION, type ShapeRow } from '@/components/floormap/utils/shapeRow';
import type { FloorMapShape } from '@/components/floormap/types';

const full = {
  id: 'shape-1',
  type: 'symbol',
  startShapeId: 'a',
  startAnchor: 'n',
  endShapeId: 'b',
  endAnchor: 's',
  openingDirection: 'left',
  openingKind: 'door',
  coordinates: { x: 10, y: 20, width: 30, height: 40 },
  heightMM: 2400,
  thicknessMM: 150,
  sides: { front: { color: '#eee', lower: { material: 'tile', heightMM: 1200 } } },
  dimensions3D: { width: 600, height: 850, depth: 600 },
  assets: { sprite2D: 'https://x/s.png', model3D: 'https://x/m.glb' },
  roomId: 'room-1',
  planId: 'plan-1',
  symbolType: 'inner_wall',
  text: 'Kök',
  textStyle: { isBold: true, isItalic: false },
  fontSize: 24,
  textRotation: 90,
  hasBackground: true,
  rotation: 45,
  notes: 'Montera 1100 över golv',
  attachedToWall: 'wall-1',
  positionOnWall: 0.25,
  parentWallId: 'wall-2',
  groupId: 'group-1',
  isGroupLeader: true,
  templateInfo: { templateId: 't', templateName: 'Kök', boundsWidth: 1, boundsHeight: 2, originalWidth: 1, originalHeight: 2 },
  color: '#ff0000',
  strokeColor: '#000000',
  strokeWidth: 2,
  opacity: 0.4,
  zIndex: 7,
  shapeViewMode: 'both',
  selected: true,
  name: 'Soffa',
  area: 12.4,
  surfaceTint: '#c8a27a',
  surfaceLabel: 'Ek',
  surfacePattern: 'herringbone',
  wallSurfaceColor: '#ffffff',
  wallPaint: { code: 'NCS S 0502-Y' },
  floorState: 'replaced',
  floorHeating: true,
  floorLayout: { laying: 'plank' },
  floorPaint: { code: 'Ek natur' },
  floorZones: [{ id: 'z1', points: [] }],
  imageUrl: 'https://x/plan.png',
  imageOpacity: 0.5,
  locked: true,
  hidden: true,
  material: 'gips',
  materialSpec: '13 mm',
  treatment: 'malat',
  treatmentColor: 'NCS S 0500-N',
  manufacturer: 'Gyproc',
  productCode: 'GN13',
  metadata: { widthMM: 2000, unifiedObjectId: 'furniture_sofa_3' },
  wallRelative: { wallId: 'wall-1', distanceFromWallStart: 500, perpendicularOffset: 0 },
  objectCategory: 'outlet',
} satisfies Record<keyof FloorMapShape, unknown>;

/** What Postgres hands back: JSON in, JSON out. */
const throughDb = (shape: FloorMapShape) =>
  JSON.parse(JSON.stringify(shapeToRow(shape, 'plan-1', 'project-1'))) as ShapeRow;

test('every FloorMapShape field survives save → load, except runtime selection', () => {
  const loaded = rowToShape(throughDb(full as unknown as FloorMapShape));
  const { selected: _runtime, ...expected } = full;
  assert.deepEqual(loaded, expected);
});

test('every field survives save → load when the row is written in millimetres (version 2)', () => {
  const row = JSON.parse(JSON.stringify(shapeToRow(full as unknown as FloorMapShape, 'plan-1', 'project-1', 2))) as ShapeRow;
  const { selected: _runtime, ...expected } = full;
  assert.deepEqual(rowToShape(row), expected);
});

test('the row carries the schema version and keeps ids and links in their own columns', () => {
  const row = shapeToRow(full as unknown as FloorMapShape, 'plan-1', 'project-1');
  assert.equal(row.schema_version, SHAPE_SCHEMA_VERSION);
  assert.equal(row.room_id, 'room-1');
  assert.equal(row.color, '#ff0000');
  for (const key of ['id', 'type', 'planId', 'roomId', 'color', 'selected']) assert.ok(!(key in row.shape_data), key);
  assert.deepEqual(row.shape_data.points, row.shape_data.coordinates, 'legacy `points` still written for the DB trigger');
});

test('rows written by the old hand-listed save still load (rotation kept only in metadata)', () => {
  const legacy: ShapeRow = {
    id: 'old', shape_type: 'symbol', plan_id: 'plan-1', room_id: null, color: null, stroke_color: '#111',
    shape_data: { points: { x: 1, y: 2 }, coordinates: { x: 1, y: 2 }, fillColor: '#abc', metadata: { rotation: 90 } },
  };
  const shape = rowToShape(legacy);
  assert.equal(shape.rotation, 90);
  assert.equal(shape.color, '#abc');
  assert.equal(shape.strokeColor, '#111');
  assert.deepEqual(shape.coordinates, { x: 1, y: 2 });
  assert.equal(shape.roomId, undefined);
  assert.ok(!('points' in shape));
});
