/**
 * Room-data enrichment for canvas shapes — ONE engine for both editors.
 *
 * Room shapes persist geometry; name, colour and surface finishes (E4) live on
 * the rooms table. This merges them onto the shapes at load time so the floor
 * plan (tint + pattern), the elevation view (wall colour) and labels all read
 * from the shape without extra fetches. Extracted verbatim from the v1
 * canvas's load path; v2's EditorCanvas uses the same function.
 */

import { paintFromLegacy, paintSpecOf, type PaintColour, type PaintSpec } from '@/lib/paintColour';
import { supabase } from '@/integrations/supabase/client';
import type { FloorMapShape, FloorState } from '../types';
import { useFloorMapStore } from '../store';
import { resolveFloorTint } from '../canvas/utils/floorMaterialColor';
import { resolveFloorPattern } from '../canvas/utils/surfacePatterns';
import type { FloorLayout } from '../canvas/utils/floorPattern';

/** Darker variant of an rgba color for the room stroke. */
export function darkerRoomStroke(rgbaColor: string): string {
  const match = rgbaColor?.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (match) {
    const r = Math.floor(parseInt(match[1]) * 0.7);
    const g = Math.floor(parseInt(match[2]) * 0.7);
    const b = Math.floor(parseInt(match[3]) * 0.7);
    return `rgba(${r}, ${g}, ${b}, 0.8)`;
  }
  return rgbaColor || 'rgba(41, 91, 172, 0.8)';
}

/**
 * Merge rooms-table data (name, colour, floor/wall finishes) onto linked room
 * shapes. Returns the input array untouched when there is nothing to enrich
 * or the fetch fails (shapes must never be blocked by room metadata).
 */
export async function enrichShapesWithRoomData(
  shapes: FloorMapShape[]
): Promise<FloorMapShape[]> {
  const roomIds = shapes
    .filter((s) => s.type === 'room' && s.roomId)
    .map((s) => s.roomId as string);
  if (roomIds.length === 0) return shapes;

  try {
    const { data: rooms, error } = await supabase
      .from('rooms')
      .select('id, name, color, wall_spec, floor_spec')
      .in('id', roomIds);
    if (error || !rooms) return shapes;

    return shapes.map((shape) => {
      if (shape.type !== 'room' || !shape.roomId) return shape;
      const room = rooms.find((r) => r.id === shape.roomId);
      if (!room) return shape;
      const floorSpec = (room.floor_spec || {}) as {
        material?: string;
        specification?: string;
        skirting_color?: string;
        state?: FloorState;
        floor_heating?: boolean;
        layout?: FloorLayout;
        color_hex?: string;
        color_paint?: PaintSpec;
      };
      const wallSpec = (room.wall_spec || {}) as { main_color?: string; main_color_paint?: PaintColour };
      // main_color is a hex from the plan or text typed in Rumsdetaljer ("NCS S 0502-Y").
      const wallPaint = paintFromLegacy(wallSpec.main_color, wallSpec.main_color_paint);
      const baseColor = room.color || shape.color || 'rgba(59, 130, 246, 0.2)';
      return {
        ...shape,
        name: room.name,
        color: baseColor,
        strokeColor: darkerRoomStroke(baseColor),
        // A colour picked for the floor overrides the material's own tone.
        surfaceTint: floorSpec.color_hex || resolveFloorTint(floorSpec.material, floorSpec.skirting_color),
        surfaceLabel: floorSpec.material || null,
        surfacePattern: resolveFloorPattern(floorSpec.material, floorSpec.specification),
        wallSurfaceColor: wallPaint?.hex ?? null,
        wallPaint: wallPaint ? paintSpecOf(wallPaint) : null,
        // Rows written before the golvlegend have no state: keep the shape's own.
        floorState: floorSpec.state ?? shape.floorState,
        floorHeating: floorSpec.floor_heating ?? shape.floorHeating,
        floorLayout: floorSpec.layout ?? shape.floorLayout,
        floorPaint: floorSpec.color_paint ?? shape.floorPaint,
      };
    });
  } catch (err) {
    console.error('Error enriching shapes with room data:', err);
    return shapes;
  }
}

/**
 * Enrich the STORE's shapes in place. The fetch is async — an executor commit
 * may land while it is in flight — so only the enrichment fields are merged
 * onto the CURRENT shapes; geometry is never touched or reverted.
 */
/**
 * Bring rooms-table finishes onto linked room shapes in the store. After a
 * link: only that shape (`onlyIds`) and only fields the record has
 * (`fillOnly`) — linking used to rewrite every room from the database and
 * wiped a floor chosen a second earlier (planner-room-split-merge:
 * Vardagsrum's parkett went to nothing). Never onto a shape edited while the
 * fetch was out.
 */
export async function enrichStoreShapesWithRoomData(
  opts: { onlyIds?: string[]; fillOnly?: boolean } = {}
): Promise<void> {
  const { onlyIds, fillOnly = false } = opts;
  const snapshot = useFloorMapStore.getState().shapes;
  const wanted = onlyIds ? snapshot.filter((s) => onlyIds.includes(s.id)) : snapshot;
  const enriched = await enrichShapesWithRoomData(wanted);
  if (enriched === wanted) return;
  const byId = new Map(enriched.map((s) => [s.id, s]));
  const before = new Map(snapshot.map((s) => [s.id, s]));
  const store = useFloorMapStore.getState();
  store.setShapes(
    store.shapes.map((s) => {
      const e = byId.get(s.id);
      if (!e || s.type !== 'room' || !s.roomId || before.get(s.id) !== s) return s;
      // Linking fills what the record has; an edit in Rumsdetaljer is the record, blanks included.
      const keep = <K extends keyof FloorMapShape>(k: K) => (fillOnly ? (e[k] ?? s[k]) : e[k]) as FloorMapShape[K];
      return {
        ...s,
        name: keep('name'),
        color: keep('color'),
        strokeColor: keep('strokeColor'),
        surfaceTint: keep('surfaceTint'),
        surfaceLabel: keep('surfaceLabel'),
        surfacePattern: keep('surfacePattern'),
        wallSurfaceColor: keep('wallSurfaceColor'),
        wallPaint: keep('wallPaint'),
        floorState: keep('floorState'),
        floorHeating: keep('floorHeating'),
        floorLayout: keep('floorLayout'),
        floorPaint: keep('floorPaint'),
      };
    })
  );
}
