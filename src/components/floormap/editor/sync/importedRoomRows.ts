/**
 * Every room on the drawing reaches the rooms table (Cowork varv 7 F701, varv 8 F801).
 *
 * A room drawn by hand got its rooms row only when the naming card was answered,
 * and an imported one never: the Rum list, the quote's quantities and the work
 * orders saw only part of the drawing. Varv 8 still missed three: the WC under
 * 1 m², a room Rätta closed whose card was closed, and one the import was still
 * asking about. Now any room on the plan gets a row under its current name, or
 * takes the project's unplaced room of the same name (a "Badrum" made with the
 * project). Only a room whose naming card is about to ask waits for the answer.
 */
import type { FloorMapShape } from '../../types';
import type { ProjectRoomOption } from './roomTableSync';

/** Below this a loop is a sliver between two walls, not a room (a WC is 0,9 m², varv 8 Hall 2). */
export const ROOM_ROW_MIN_M2 = 0.5;

export function roomsWithoutRow(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes.filter(
    (s) =>
      s.type === 'room' &&
      !s.roomId &&
      !s.metadata?.needsNaming &&
      !s.metadata?.detached &&
      // A copy draws, it never touches the project: it gets a row when it is made a room of its own (sketchCopy.ts).
      !s.metadata?.copiedFrom &&
      (!planId || !s.planId || s.planId === planId) &&
      !!s.name?.trim() &&
      (s.area ?? 0) >= ROOM_ROW_MIN_M2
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
