import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { FloorMapShape } from '../types';

export interface ShapeRoomItem {
  id: string;
  title: string;
  subtype: string | null;
  category: string;
  install_status: string;
  detail: { product_link?: string; quantity?: number; notes?: string };
  floor_map_shape_id: string;
}

/** Query key prefix; invalidate it when a post's status changes elsewhere. */
export const ROOM_ITEMS_BY_SHAPE_KEY = 'room-items-by-shape';

/**
 * Load the room_items linked to placed canvas objects, keyed by
 * floor_map_shape_id. Re-fetches when the set of unified-object shape ids
 * changes (covers place/remove of objects).
 */
export function useRoomItemsByShape(shapes: FloorMapShape[], enabled = true): Record<string, ShapeRoomItem> {
  const shapeIds = shapes
    .filter((s) => s.metadata?.isUnifiedObject)
    .map((s) => s.id)
    .sort();

  const query = useQuery({
    queryKey: [ROOM_ITEMS_BY_SHAPE_KEY, shapeIds.join(',')],
    enabled: enabled && shapeIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('room_items')
        .select('id, title, subtype, category, install_status, detail, floor_map_shape_id')
        .in('floor_map_shape_id', shapeIds);
      if (error) {
        console.error('Failed to load room items for shapes:', error);
        throw error;
      }
      const next: Record<string, ShapeRoomItem> = {};
      for (const row of data ?? []) {
        if (row.floor_map_shape_id) {
          next[row.floor_map_shape_id] = { ...row, detail: (row.detail ?? {}) as ShapeRoomItem['detail'] } as ShapeRoomItem;
        }
      }
      return next;
    },
  });

  return query.data ?? EMPTY;
}

const EMPTY: Record<string, ShapeRoomItem> = {};
