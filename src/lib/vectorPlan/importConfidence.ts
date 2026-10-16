/**
 * Is an import sure enough to land in one sweep, or should the person see it
 * stage by stage (BACKLOG import-one-confirm-panel)? Measured, never guessed:
 * every indoor room carries a name read off the sheet, and the area found is
 * within 15 % of the area the sheet states, and no room is far from the area
 * written in it. Without a stated area only the names count — Lazuli's plan (8 named rooms, no area) stays one sweep.
 *
 * Pure: counts in, a verdict out.
 */

/** How far the found area may stray from the written one and still be sure. */
export const SURE_AREA_SHARE = 0.15;
/**
 * How far one room may stray from the area written in it. Wider than the
 * total's: a small room's few square metres swing with every wall's thickness.
 * Peab 50 m² as a picture: 43.5 of 50 m² overall, but WC 2.3 of 5 m².
 */
export const SURE_ROOM_SHARE = 0.25;

/** Rooms with an area written in them that the import found more than SURE_ROOM_SHARE off. */
export const roomAreaMisses = (rooms: { foundM2: number; writtenM2?: number }[]): number =>
  rooms.filter((r) => r.writtenM2 && Math.abs(r.foundM2 / r.writtenM2 - 1) > SURE_ROOM_SHARE).length;

export interface ImportEvidence {
  /** Indoor rooms the import will place. */
  rooms: number;
  /** Of those, how many got a name from the sheet (not "Rum 3"). */
  named: number;
  foundM2: number;
  /** The flat's area written on the sheet or in the file name; null when none. */
  writtenM2: number | null;
  /** Rooms whose own written area the import missed (roomAreaMisses); 0 when none is written. */
  roomMisses?: number;
}

export function importIsSure({ rooms, named, foundM2, writtenM2, roomMisses = 0 }: ImportEvidence): boolean {
  if (rooms === 0 || named < rooms || roomMisses > 0) return false;
  if (!writtenM2) return true;
  return Math.abs(foundM2 / writtenM2 - 1) <= SURE_AREA_SHARE;
}
