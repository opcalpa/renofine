/**
 * The room's skirting and ceiling, as the rooms row stores them: the drawing
 * keeps the record (`metadata.skirting`, `metadata.ceiling` on the room
 * shape), the row gets readable fields the room's instructions, the worker
 * view and the old Rumsdetaljer already read (`floor_spec.skirting_type`,
 * `skirting_color`, `ceiling_spec.color`, `material`) plus the full record
 * beside them. Both are json columns: no migration.
 */

import type { Json } from '@/integrations/supabase/types';
import { cleanPaint, paintLabel } from '@/lib/paintColour';
import type { RoomCeiling, RoomSkirting } from '../geometry/roomSurfaces';

/** floor_spec fields for a skirting; switched off reads "ingen", the value the room details use for none. */
export function skirtingSpecFields(s: RoomSkirting): Record<string, Json | undefined> {
  if (!s.on) {
    return { skirting_type: 'ingen', skirting_color: undefined, skirting_height_mm: undefined, skirting_paint: undefined, skirting_link: undefined };
  }
  const paint = cleanPaint({ ...s.paint, hex: s.color ?? null });
  return {
    skirting_type: s.kind,
    skirting_color: (paint && (paintLabel(paint) ?? paint.hex)) || undefined,
    skirting_height_mm: s.heightMM,
    skirting_paint: (paint ?? undefined) as Json | undefined,
    skirting_link: s.link || undefined,
  };
}

/** ceiling_spec fields: a readable colour, the finish as the room details' material value, and the paint record. */
export function ceilingSpecFields(c: RoomCeiling): Record<string, Json | undefined> {
  const paint = cleanPaint({ ...c.paint, hex: c.color ?? null });
  return {
    color: (paint && (paintLabel(paint) ?? paint.hex)) || undefined,
    color_hex: c.color || undefined,
    color_paint: (paint ?? undefined) as Json | undefined,
    material: c.finish || undefined,
  };
}
