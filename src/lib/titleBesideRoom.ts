/**
 * A job named with its room ("Ny dusch, Badrum", "Snickeri – Kök") shown in a table whose next column already says
 * the room reads the room twice (blind review 1 nov). Splits off a trailing room name so the table can hide it where
 * the column shows; the stored title is never changed.
 */
export function titleBesideRoom(title: string, roomNames: readonly string[]): { core: string; suffix: string } {
  for (const room of roomNames) {
    const name = room.trim();
    if (!name) continue;
    const hit = new RegExp(`^(.+?)(\\s*(?:,|\\s[-–—])\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})$`, 'iu').exec(title.trim());
    if (hit) return { core: hit[1], suffix: hit[2] };
  }
  return { core: title, suffix: '' };
}
