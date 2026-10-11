/**
 * Room finishes from the plan view (skiva E): floor material + wall colour.
 *
 * The SHAPE is the source of truth — most drawn rooms have no rooms row — so a
 * finish always lands on the shape via the executor (one undo step). When the
 * shape is linked to a rooms row, the same value is mirrored into floor_spec /
 * wall_spec with the exact column shapes the room form and rooms table write
 * (floor_spec.material = FLOOR_MATERIAL_OPTIONS value, wall_spec.main_color),
 * so room enrichment on the next load resolves the same tint and pattern.
 */

import { wallSpecPaintFields, type PaintSpec } from '@/lib/paintColour';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import type { FloorMapShape } from '../types';
import { resolveFloorTint } from '../canvas/utils/floorMaterialColor';
import { resolveFloorPattern } from '../canvas/utils/surfacePatterns';
import { FLOOR_MATERIAL_OPTIONS } from '../room-details/constants';

export interface FloorFinishOption {
  /** Stored value — a FLOOR_MATERIAL_OPTIONS value, or null for "unknown". */
  value: string | null;
  labelKey: string;
  fallback: string;
}

/** The short list offered from the plan, in the order people pick them. */
export const FLOOR_FINISH_CHOICES: FloorFinishOption[] = [
  { value: 'parkett', labelKey: 'materials.parquet', fallback: 'Parkett' },
  { value: 'laminat', labelKey: 'materials.laminate', fallback: 'Laminat' },
  { value: 'klinker', labelKey: 'materials.tiles', fallback: 'Klinker' },
  { value: 'kakel', labelKey: 'materials.ceramicTiles', fallback: 'Kakel' },
  { value: 'mosaik', labelKey: 'materials.mosaic', fallback: 'Mosaik' },
  { value: 'vinyl', labelKey: 'materials.vinyl', fallback: 'Vinyl' },
  { value: 'betong', labelKey: 'materials.concrete', fallback: 'Betong' },
  { value: 'malat_golv', labelKey: 'materials.paintedFloor', fallback: 'Målat golv' },
  { value: 'matta', labelKey: 'floormap.finish.wallToWallCarpet', fallback: 'Heltäckningsmatta' },
  { value: 'sten', labelKey: 'floormap.finish.naturalStone', fallback: 'Natursten' },
  { value: null, labelKey: 'floormap.finish.floorUnknown', fallback: 'Inget/okänt' },
];

export interface WallPaintChip {
  hex: string;
  labelKey: string;
  fallback: string;
}

/** A Swedish paint-ish palette — the colours people actually ask for. */
export const WALL_PAINT_CHIPS: WallPaintChip[] = [
  { hex: '#f4f3ef', labelKey: 'floormap.finish.paint.white', fallback: 'Vit' },
  { hex: '#ede6d6', labelKey: 'floormap.finish.paint.offWhite', fallback: 'Benvit' },
  { hex: '#d4d4d0', labelKey: 'floormap.finish.paint.lightGrey', fallback: 'Ljusgrå' },
  { hex: '#c8bead', labelKey: 'floormap.finish.paint.greige', fallback: 'Greige' },
  { hex: '#a8b59b', labelKey: 'floormap.finish.paint.sage', fallback: 'Salvia' },
  { hex: '#9fb1bf', labelKey: 'floormap.finish.paint.dustyBlue', fallback: 'Dimblå' },
  { hex: '#c4704f', labelKey: 'floormap.finish.paint.terracotta', fallback: 'Terrakotta' },
  { hex: '#3f5446', labelKey: 'floormap.finish.paint.darkGreen', fallback: 'Mörkgrön' },
  { hex: '#d9c7a4', labelKey: 'floormap.finish.paint.sand', fallback: 'Sand' },
  { hex: '#2b2b2b', labelKey: 'floormap.finish.paint.black', fallback: 'Svart' },
];

/** Shape fields for a floor material — the same resolution room enrichment does. */
export function floorFinishUpdates(material: string | null): Partial<FloorMapShape> {
  return {
    surfaceLabel: material,
    surfaceTint: resolveFloorTint(material),
    surfacePattern: resolveFloorPattern(material),
  };
}

/** The i18n key + fallback for a stored floor material, if it is a known value. */
export function floorMaterialLabel(material: string | null | undefined): {
  key: string;
  fallback: string;
} | null {
  if (!material) return null;
  const choice = FLOOR_FINISH_CHOICES.find((c) => c.value === material);
  if (choice) return { key: choice.labelKey, fallback: choice.fallback };
  const option = FLOOR_MATERIAL_OPTIONS.find((o) => o.value === material);
  return option ? { key: option.labelKey, fallback: material } : null;
}

/** The paint chip whose hex matches, for naming the current wall colour. */
export function wallPaintChip(color: string | null | undefined): WallPaintChip | null {
  if (!color) return null;
  return WALL_PAINT_CHIPS.find((c) => c.hex.toLowerCase() === color.toLowerCase()) ?? null;
}

/**
 * Mirror a finish into the linked rooms row, merging into the existing spec
 * so no other floor/wall field is lost. Returns false on failure (the caller
 * tells the user; the shape already holds the finish).
 */
export async function saveRoomFinishToDb(
  roomId: string,
  finish:
    | { floorMaterial: string | null }
    | { wallColor: string | null; wallPaint?: PaintSpec | null }
    | { floor: Record<string, Json | undefined> }
): Promise<boolean> {
  const { data: room, error: readError } = await supabase
    .from('rooms')
    .select('floor_spec, wall_spec')
    .eq('id', roomId)
    .single();
  if (readError || !room) {
    console.error('Failed to read room finishes:', readError);
    return false;
  }

  const updates: { floor_spec?: Json; wall_spec?: Json } = {};
  if ('floorMaterial' in finish) {
    const floorSpec = (room.floor_spec ?? {}) as Record<string, Json | undefined>;
    updates.floor_spec = { ...floorSpec, material: finish.floorMaterial ?? undefined } as Json;
  } else if ('floor' in finish) {
    const floorSpec = (room.floor_spec ?? {}) as Record<string, Json | undefined>;
    updates.floor_spec = { ...floorSpec, ...finish.floor } as Json;
  } else {
    const wallSpec = (room.wall_spec ?? {}) as Record<string, Json | undefined>;
    updates.wall_spec = { ...wallSpec, ...wallSpecPaintFields(finish.wallColor, finish.wallPaint ?? null) } as Json;
  }

  const { error } = await supabase.from('rooms').update(updates).eq('id', roomId);
  if (error) {
    console.error('Failed to save room finish:', error);
    return false;
  }
  return true;
}
