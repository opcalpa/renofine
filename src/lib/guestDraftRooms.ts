/**
 * The guide's rooms as rooms to draw (F205): the measures she typed, or failing that a 4:3
 * rectangle with the area she gave. A room with neither is left for her to draw herself.
 */
import type { DraftRoom } from '@/components/floormap/editor/sync/demoDraft';

interface RoomFacts {
  name: string;
  width_mm: number | null;
  height_mm: number | null;
  area_sqm: number | null;
}

const toGrid = (mm: number) => Math.max(100, Math.round(mm / 100) * 100);

export function guestRoomsToDraft(rooms: RoomFacts[]): DraftRoom[] {
  const out: DraftRoom[] = [];
  for (const room of rooms) {
    const name = room.name?.trim();
    if (!name) continue;
    if (room.width_mm && room.width_mm > 0 && room.height_mm && room.height_mm > 0) {
      out.push({ name, widthMm: Math.round(room.width_mm), depthMm: Math.round(room.height_mm) });
    } else if (room.area_sqm && room.area_sqm > 0.5) {
      const widthMm = toGrid(Math.sqrt((room.area_sqm * 1_000_000 * 4) / 3));
      out.push({ name, widthMm, depthMm: toGrid((room.area_sqm * 1_000_000) / widthMm) });
    }
  }
  return out;
}
