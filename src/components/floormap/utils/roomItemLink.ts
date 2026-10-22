import { supabase } from '@/integrations/supabase/client';
import type { FloorMapShape } from '../types';
import { saveShapesForPlan } from './plans';
import { normalizeWorkCategory } from '@/lib/workCategories';
import { resolveTaskForRoomItem } from './roomItemTaskLink';
import { writesToProject } from '../editor/sync/projectWrites';

/**
 * E3 — link a freshly placed canvas object to its room_items row.
 *
 * The shape is persisted FIRST (so the floor_map_shapes row exists) because
 * room_items.floor_map_shape_id is a foreign key — updating it before the shape
 * row is written would violate the constraint. The canvas's own debounced
 * autosave would otherwise only flush ~2s later.
 */
export async function linkPlacedItemToShape(
  planId: string,
  shapes: FloorMapShape[],
  itemId: string,
  shapeId: string
): Promise<void> {
  if (!writesToProject()) return;
  // Persist all shapes (includes the new object) so the FK target exists.
  await saveShapesForPlan(planId, shapes);

  const { error } = await supabase
    .from('room_items')
    .update({ floor_map_shape_id: shapeId, representation_kind: 'point' })
    .eq('id', itemId);

  if (error) throw error;
}

export { pointInPolygon } from '../editor/geometry/pointInPolygon';

/**
 * P2 — keep the mirrored room_items row's finish in sync when the object's
 * colour/material instruction (metadata.finishColor) changes on the canvas.
 * No-op for objects without a mirrored row (furniture, unlinked rooms).
 */
export async function updateRoomItemFinishForShape(
  shapeId: string,
  finish: string
): Promise<void> {
  if (!writesToProject()) return;
  const { data, error } = await supabase
    .from('room_items')
    .select('id, detail')
    .eq('floor_map_shape_id', shapeId)
    .limit(1);
  if (error || !data?.length) return;
  const detail = { ...((data[0].detail as Record<string, unknown>) || {}) };
  if (finish) detail.finish = finish;
  else delete detail.finish;
  await supabase.from('room_items').update({ detail }).eq('id', data[0].id);
}

/**
 * One field of the object's post (room_items.detail), written from the drawing:
 * a fridge's hinge reaches the room's list as "gångjärn höger". null removes it.
 */
export async function updateRoomItemDetailForShape(shapeId: string, key: string, value: string | null): Promise<void> {
  if (!writesToProject()) return;
  const { data, error } = await supabase.from('room_items').select('id, detail').eq('floor_map_shape_id', shapeId).limit(1);
  if (error || !data?.length) return;
  const detail = { ...((data[0].detail as Record<string, unknown>) || {}) };
  if (value) detail[key] = value;
  else delete detail[key];
  await supabase.from('room_items').update({ detail }).eq('id', data[0].id);
}

/**
 * E3.2 reverse — an object drawn directly on the canvas inside a room becomes
 * a room_items entry for that room (canvas → list). Shape is persisted first
 * so the FK target exists (same ordering as linkPlacedItemToShape).
 * Category defaults to 'electrical' (the original E3 flow); v2 passes the
 * object's own catalog category so plumbing/kitchen mirror the same way.
 */
export async function createRoomItemForPlacedShape(
  planId: string,
  shapes: FloorMapShape[],
  projectId: string,
  roomId: string,
  shape: { id: string; name?: string; metadata?: Record<string, unknown> },
  category: string = 'electrical'
): Promise<void> {
  if (!writesToProject()) return;
  await saveShapesForPlan(planId, shapes);

  const subtype = typeof shape.metadata?.unifiedObjectId === 'string'
    ? shape.metadata.unifiedObjectId
    : null;

  // Store the canonical trade id (appliances→appliance, hvac→ventilation, …)
  // so the mirrored row's category matches the shared work-category registry.
  const canonicalCategory = normalizeWorkCategory(category) ?? category;

  // Auto-suggest the room task this object belongs to (electrician's outlets →
  // the room's electrical task). Unmatched/ambiguous stays room-wide (null).
  const taskId = await resolveTaskForRoomItem(roomId, canonicalCategory).catch(() => null);

  const { error } = await supabase.from('room_items').insert({
    project_id: projectId,
    room_id: roomId,
    category: canonicalCategory,
    subtype,
    title: shape.name || subtype || canonicalCategory,
    representation_kind: 'point',
    floor_map_shape_id: shape.id,
    task_id: taskId,
  });

  if (error) throw error;
}
