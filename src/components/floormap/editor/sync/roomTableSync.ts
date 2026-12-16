/**
 * rooms-table bridge for the v2 editor.
 *
 * Auto-detected rooms become rooms rows when the user confirms a name (or
 * links an existing room) in the naming dialog; linked rooms get their
 * area/perimeter/position kept in sync as walls move. Same storage semantics
 * as the legacy editor: dimensions.area_sqm (m²), perimeter_mm, and
 * floor_plan_position.points in world units. Also the drawing's ceiling height
 * and door/window area (dimensions.drawn_openings_sqm), so the estimate paints
 * the walls that are there. And the room's type (`room_type`), chosen or guessed.
 */

import { supabase } from '@/integrations/supabase/client';
import { FloorMapShape, PolygonCoordinates } from '../../types';
import { getAdminDefaults } from '../../canvas/constants';
import { roomDrawnMetrics, roomPolygonMetrics } from './roomDrawnMetrics';
import { roomTakeoff, type RoomTakeoff } from '../takeoff/roomTakeoff';
import { roomArticleWants } from '../takeoff/roomArticles';
import { roomWallFinishes, type DrawnWallFinish } from '../takeoff/roomWallFinishes';
import { sideFinish } from '../geometry/wallSides';
import { roomTypeOf, type RoomType } from '../../utils/roomType';
import { drawnRecord, withoutDrawnMeasures } from './drawnMeasures';
import { writesToProject } from './projectWrites';

interface RoomRowMetrics {
  areaSqM: number;
  perimeterMm: number;
  points: { x: number; y: number }[];
  ceilingHeightMm: number | null;
  openingsAreaSqm: number;
  takeoff: DrawnTakeoff;
  roomType: RoomType;
}

/** The quantities the quote and estimate read off the rooms row (`dimensions.takeoff`). */
export interface DrawnTakeoff {
  floor_sqm: number;
  wall_net_sqm: number;
  skirting_m: number;
  cornice_m: number;
  /** Wall under a tile band ("Kakel 2 050 mm" in Väggdetaljer), m²; 0 when the room has none (F702). */
  tile_sqm: number;
  /** The highest tile band in the room, mm; null when there is none. */
  tile_height_mm: number | null;
  /** Each wall face's band and paint, as the worker's instructions word them (F702). */
  wall_finishes: DrawnWallFinish[];
  /** A count per object sort (outlets, taps…): el and VVS are estimated per point, the quote takes them as rows. */
  objects: DrawnTakeoffObject[];
}

export interface DrawnTakeoffObject {
  def: string;
  name_key: string;
  name: string;
  count: number;
}

/** The tallest tile band on the room's own side of its walls. */
function tileHeightMm(t: RoomTakeoff, shapes: FloorMapShape[]): number | null {
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  let height: number | null = null;
  for (const face of t.faces) {
    const wall = walls.get(face.wallId);
    const lower = wall ? sideFinish(wall, face.side, t.roomId)?.lower : undefined;
    if (lower && (lower.material === 'tile' || lower.material === 'mosaic') && lower.heightMM > 0) {
      height = Math.max(height ?? 0, lower.heightMM);
    }
  }
  return height;
}

function drawnTakeoff(shape: FloorMapShape, shapes: FloorMapShape[]): DrawnTakeoff {
  const t = roomTakeoff(shape, shapes, getAdminDefaults().wallHeightMM);
  const m = (mm: number) => Math.round(mm / 100) / 10;
  const tile = roomArticleWants(t, shapes, null).find((a) => a.key === 'tile_sqm');
  return {
    floor_sqm: t.floorSqm,
    wall_net_sqm: t.wallNetSqm,
    skirting_m: m(t.skirtingMm),
    cornice_m: m(t.corniceMm),
    tile_sqm: tile?.quantity ?? 0,
    tile_height_mm: tile ? tileHeightMm(t, shapes) : null,
    wall_finishes: roomWallFinishes(t, shapes, shape.planId ?? null),
    objects: t.objects.map((o) => ({ def: o.defId, name_key: o.nameKey, name: o.name, count: o.count })),
  };
}

function roomMetrics(shape: FloorMapShape, shapes: FloorMapShape[]): RoomRowMetrics | null {
  const points = (shape.coordinates as PolygonCoordinates)?.points;
  if (!points || points.length < 3) return null;
  return {
    ...roomPolygonMetrics(points),
    ...roomDrawnMetrics(shape, shapes, getAdminDefaults().wallHeightMM),
    takeoff: drawnTakeoff(shape, shapes),
    roomType: roomTypeOf(shape, shapes).type,
    points,
  };
}

/** What the drawing says about a room, as one string: the sync skips rows whose key has not changed. */
export function roomSyncKey(shape: FloorMapShape, shapes: FloorMapShape[]): string {
  const m = roomMetrics(shape, shapes);
  return m ? JSON.stringify([m.points, m.ceilingHeightMm, m.openingsAreaSqm, m.takeoff, m.roomType]) : '';
}

/**
 * The planner owns the ceiling height only when it has something to say: the
 * row has none, the current one is what the walls said last time, or the walls were given a
 * height other than the default (a built-down ceiling). A height typed in the
 * rooms table is never replaced by the default 2 400 of freshly drawn walls.
 */
function ceilingToWrite(
  drawn: number | null,
  current: number | null,
  previouslyDrawn: number | undefined
): number | null {
  if (drawn === null || drawn === current) return null;
  if (current === null || current === previouslyDrawn) return drawn;
  return drawn !== getAdminDefaults().wallHeightMM ? drawn : null;
}

/** Create a rooms row for a confirmed auto-room. Returns the new room id. */
export async function insertRoomRow(
  projectId: string,
  shape: FloorMapShape,
  name: string,
  shapes: FloorMapShape[]
): Promise<string | null> {
  if (!writesToProject()) return null;
  const metrics = roomMetrics(shape, shapes);
  if (!metrics) return null;
  const { data, error } = await supabase
    .from('rooms')
    .insert({
      project_id: projectId,
      name,
      room_type: metrics.roomType,
      dimensions: {
        area_sqm: metrics.areaSqM,
        perimeter_mm: metrics.perimeterMm,
        ...drawnRecord(metrics.areaSqM, metrics.perimeterMm),
        drawn_openings_sqm: metrics.openingsAreaSqm,
        takeoff: { ...metrics.takeoff },
        ...(metrics.ceilingHeightMm !== null ? { drawn_ceiling_mm: metrics.ceilingHeightMm } : {}),
      },
      ceiling_height_mm: metrics.ceilingHeightMm,
      floor_plan_position: { points: metrics.points },
    })
    .select('id')
    .single();
  if (error) {
    console.error('insertRoomRow failed:', error);
    return null;
  }
  return data.id;
}

/**
 * Update the rooms row after edits on the plan. Merges into `dimensions`:
 * width, depth and a typed non-paintable area stay as the user left them.
 */
export async function updateRoomRow(shape: FloorMapShape, shapes: FloorMapShape[]): Promise<boolean> {
  if (!shape.roomId || !writesToProject()) return false;
  const metrics = roomMetrics(shape, shapes);
  if (!metrics) return false;
  const { data: row, error: readError } = await supabase
    .from('rooms')
    .select('dimensions, ceiling_height_mm')
    .eq('id', shape.roomId)
    .single();
  if (readError) {
    console.error('updateRoomRow read failed:', readError);
    return false;
  }
  const existing = (row?.dimensions ?? {}) as Record<string, unknown>;
  const previouslyDrawn = typeof existing.drawn_ceiling_mm === 'number' ? existing.drawn_ceiling_mm : undefined;
  const ceiling = ceilingToWrite(metrics.ceilingHeightMm, row?.ceiling_height_mm ?? null, previouslyDrawn);
  // A room that became outdoors (a balcony) takes back the height the walls once wrote: its railing is no ceiling.
  const dropCeiling = metrics.ceilingHeightMm === null && previouslyDrawn !== undefined && row?.ceiling_height_mm === previouslyDrawn;
  if (metrics.ceilingHeightMm === null) delete existing.drawn_ceiling_mm;
  const { error } = await supabase
    .from('rooms')
    .update({
      dimensions: {
        ...existing,
        area_sqm: metrics.areaSqM,
        perimeter_mm: metrics.perimeterMm,
        ...drawnRecord(metrics.areaSqM, metrics.perimeterMm),
        drawn_openings_sqm: metrics.openingsAreaSqm,
        takeoff: { ...metrics.takeoff },
        // Always the walls' height, also when the column keeps a typed one: the room form shows
        // this while the room is drawn (roomCeiling, beslut 27 okt § 9c).
        ...(metrics.ceilingHeightMm !== null ? { drawn_ceiling_mm: metrics.ceilingHeightMm } : {}),
      },
      ...(ceiling !== null ? { ceiling_height_mm: ceiling } : dropCeiling ? { ceiling_height_mm: null } : {}),
      room_type: metrics.roomType,
      floor_plan_position: { points: metrics.points },
    })
    .eq('id', shape.roomId);
  if (error) {
    console.error('updateRoomRow failed:', error);
    return false;
  }
  return true;
}

/**
 * The drawn room is gone from the plan: take off the measures the drawing
 * wrote, keep what was typed by hand. Ceiling height is a typed fact as often
 * as a drawn one, so it stays.
 */
export async function clearDrawnRoomRow(roomId: string): Promise<boolean> {
  if (!writesToProject()) return false;
  const { data: row, error: readError } = await supabase.from('rooms').select('dimensions').eq('id', roomId).single();
  if (readError) {
    console.error('clearDrawnRoomRow read failed:', readError);
    return false;
  }
  const next = withoutDrawnMeasures(row?.dimensions as Record<string, unknown> | null);
  if (!next) return true;
  const { error } = await supabase.from('rooms').update({ dimensions: next }).eq('id', roomId);
  if (error) {
    console.error('clearDrawnRoomRow failed:', error);
    return false;
  }
  return true;
}

export interface ProjectRoomOption {
  id: string;
  name: string;
  color?: string;
}

/**
 * Rooms in the project that aren't yet placed on any plan (for link-first naming). `placedRoomIds` are the open
 * plan's; a room drawn on another plan counts as placed too, so a second plan never takes it by its name and
 * writes its own measures over it (Carl 16 dec, kort second-plan-takes-over-project-rooms).
 */
export async function fetchUnplacedRooms(
  projectId: string,
  placedRoomIds: string[],
  openPlanId?: string | null
): Promise<ProjectRoomOption[]> {
  let drawn = supabase
    .from('floor_map_shapes')
    .select('room_id')
    .eq('project_id', projectId)
    .eq('shape_type', 'room')
    .not('room_id', 'is', null);
  // A room shape without a plan is drawn nowhere: no plan loads it (the demo's seed has such rows), so it places nothing.
  if (openPlanId) drawn = drawn.neq('plan_id', openPlanId);
  const [{ data, error }, other] = await Promise.all([
    supabase.from('rooms').select('id, name, color').eq('project_id', projectId),
    drawn,
  ]);
  if (error || !data) return [];
  // Unknown whether another plan has it: offer nothing rather than a room that may be drawn elsewhere.
  if (other.error) return [];
  const placed = new Set([...placedRoomIds, ...(other.data ?? []).map((r) => r.room_id as string)]);
  return (data as ProjectRoomOption[]).filter((r) => !placed.has(r.id));
}

/** The drawing renamed a linked room (an import question answered): the rooms row follows (F801). */
export async function renameRoomRow(roomId: string, name: string): Promise<void> {
  if (!writesToProject()) return;
  const { error } = await supabase.from('rooms').update({ name }).eq('id', roomId);
  if (error) console.error('renameRoomRow failed:', error);
}

/**
 * "Det här är inget rum" on a room whose row the planner made itself: the row goes too, unless
 * something in the project already points at it (a work, a material), which a delete would unlink.
 */
export async function deleteAutoRoomRow(roomId: string): Promise<void> {
  if (!writesToProject()) return;
  const [tasks, materials] = await Promise.all([
    supabase.from('tasks').select('id', { count: 'exact', head: true }).or(`room_id.eq.${roomId},room_ids.cs.{${roomId}}`),
    supabase.from('materials').select('id', { count: 'exact', head: true }).eq('room_id', roomId),
  ]);
  if (tasks.error || materials.error || (tasks.count ?? 0) > 0 || (materials.count ?? 0) > 0) return;
  const { error } = await supabase.from('rooms').delete().eq('id', roomId);
  if (error) console.error('deleteAutoRoomRow failed:', error);
}
