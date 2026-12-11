/**
 * A shape as its floor_map_shapes row, and back. Pure: shared by the save, the
 * keepalive flush, the save baseline (planBaseline) and the loader, so all four
 * agree on what a shape is.
 *
 * shape_data holds the WHOLE shape minus a short blocklist (fields with their
 * own column, and runtime-only state). It used to list 44 of the type's 68
 * fields by hand, and every forgotten one (hidden, groups, text style,
 * opacity, 3D placement) vanished silently on reload. A new field is now saved
 * by definition; shapeRow.test.ts walks every key to keep it that way.
 */
import type { FloorMapShape } from '../types';
import { MM_SCHEMA, shapeDataInMm, shapeDataInWorld } from '@/lib/shapeUnits';
import { withOneSize } from '../editor/objects/oneSize';

/**
 * The shape contract a row is written with. 1 = world units, 2 = millimetres (lib/shapeUnits.ts).
 * Rows are written in millimetres since 21 Oct 2026; version 1 rows still load, and the database
 * refuses to rewrite a millimetre row as 1 (docs/enheter-mm-inventering-2026-10-21.md).
 */
export const SHAPE_SCHEMA_VERSION: number = MM_SCHEMA;

/** Never inside shape_data: own column (id, type, planId, roomId, color) or runtime-only (selected). */
const NOT_IN_SHAPE_DATA = new Set(['id', 'type', 'planId', 'roomId', 'color', 'selected']);

export const shapeToRow = (
  shape: FloorMapShape,
  planId: string,
  projectId: string,
  version: number = SHAPE_SCHEMA_VERSION,
) => {
  let shapeData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(shape)) {
    if (value === undefined || NOT_IN_SHAPE_DATA.has(key)) continue;
    shapeData[key] = value;
  }
  shapeData.points = shape.coordinates; // Legacy compatibility (the room trigger reads `points`)
  if (version >= MM_SCHEMA) shapeData = shapeDataInMm(shapeData);
  return {
    id: shape.id,
    project_id: projectId, // CRITICAL: Required for RLS
    plan_id: planId,
    shape_type: shape.type,
    color: shape.color || null,
    stroke_color: shape.strokeColor || null,
    shape_data: shapeData,
    room_id: shape.roomId || null,
    schema_version: version,
  };
};

export interface ShapeRow {
  id: string;
  shape_type: FloorMapShape['type'];
  plan_id: string;
  room_id: string | null;
  color: string | null;
  stroke_color: string | null;
  shape_data: Record<string, unknown> | null;
  /** Missing on rows selected without it, and on rows from before the column: world units. */
  schema_version?: number | null;
}

/** A floor_map_shapes row as the shape it was saved from, with one size (oneSize.ts). */
export const rowToShape = (row: ShapeRow): FloorMapShape => withOneSize(rowToRawShape(row));

const rowToRawShape = (row: ShapeRow): FloorMapShape => {
  const { points, ...data } = shapeDataInWorld(row.shape_data ?? {}, row.schema_version) as Record<string, unknown> & {
    points?: FloorMapShape['coordinates'];
    coordinates?: FloorMapShape['coordinates'];
    fillColor?: string;
    metadata?: FloorMapShape['metadata'] & { rotation?: number };
    rotation?: number;
  };
  return {
    ...data,
    id: row.id,
    type: row.shape_type,
    planId: row.plan_id,
    coordinates: points || data.coordinates || ({} as FloorMapShape['coordinates']),
    color: row.color || data.fillColor,
    strokeColor: row.stroke_color || (data.strokeColor as string | undefined),
    roomId: row.room_id ?? undefined,
    // Rows saved while the top-level rotation was dropped kept a copy in metadata.
    rotation: data.rotation ?? data.metadata?.rotation,
  } as FloorMapShape;
};
