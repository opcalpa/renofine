/**
 * Imported rooms reach the rooms table (Cowork varv 7, F701).
 *
 * A room drawn by hand gets its rooms row when the naming dialog is answered.
 * The import names its rooms itself and never asked, so its rooms stayed on
 * the drawing only: the Rum list, the quote's quantities and the work orders
 * saw none of them. Here an imported room with a name gets a row, or takes the
 * project's unplaced room of the same name (a "Badrum" made with the project).
 * A room the import is still asking about gets its row once it is named.
 */
import type { FloorMapShape } from '../../types';
import type { ProjectRoomOption } from './roomTableSync';

/** Below this an unnamed loop is a cupboard or a sliver, not a room for the list. */
export const IMPORTED_ROOM_MIN_M2 = 1;

export function importedRoomsWithoutRow(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes.filter(
    (s) =>
      s.type === 'room' &&
      !s.roomId &&
      !!s.metadata?.importId &&
      !s.metadata?.importUnnamed &&
      !s.metadata?.needsNaming &&
      !s.metadata?.detached &&
      (!planId || !s.planId || s.planId === planId) &&
      !!s.name?.trim() &&
      (s.area ?? 0) >= IMPORTED_ROOM_MIN_M2
  );
}

const key = (name: string) => name.trim().toLocaleLowerCase('sv');

/**
 * Which unplaced project room each imported room takes, by name. Each row is
 * taken once; a second "Sovrum" on the drawing gets a row of its own.
 */
export function matchRoomsByName(
  rooms: FloorMapShape[],
  unplaced: ProjectRoomOption[]
): Map<string, string> {
  const free = new Map<string, string[]>();
  for (const row of unplaced) {
    const k = key(row.name);
    free.set(k, [...(free.get(k) ?? []), row.id]);
  }
  const taken = new Map<string, string>();
  for (const room of rooms) {
    const ids = free.get(key(room.name ?? ''));
    const id = ids?.shift();
    if (id) taken.set(room.id, id);
  }
  return taken;
}
