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

/** The shape contract a row is written with. 1 = world units (see editor/core/units.ts). */
export const SHAPE_SCHEMA_VERSION = 1;

/** Never inside shape_data: own column (id, type, planId, roomId, color) or runtime-only (selected). */
const NOT_IN_SHAPE_DATA = new Set(['id', 'type', 'planId', 'roomId', 'color', 'selected']);

export const shapeToRow = (shape: FloorMapShape, planId: string, projectId: string) => {
  const shapeData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(shape)) {
    if (value === undefined || NOT_IN_SHAPE_DATA.has(key)) continue;
    shapeData[key] = value;
  }
  shapeData.points = shape.coordinates; // Legacy compatibility (DB trigger and v1 read `points`)
  return {
    id: shape.id,
    project_id: projectId, // CRITICAL: Required for RLS
    plan_id: planId,
    shape_type: shape.type,
    color: shape.color || null,
    stroke_color: shape.strokeColor || null,
    shape_data: shapeData,
    room_id: shape.roomId || null,
    schema_version: SHAPE_SCHEMA_VERSION,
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
}

/** A floor_map_shapes row as the shape it was saved from. */
export const rowToShape = (row: ShapeRow): FloorMapShape => {
  const { points, ...data } = (row.shape_data ?? {}) as Record<string, unknown> & {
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
