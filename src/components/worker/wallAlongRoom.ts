export type Line = { x1: number; y1: number; x2: number; y2: number };

/**
 * The part of a wall that faces this room: a wall runs on past the room (the bath's wall goes on along the hall),
 * and the picture lights only the stretch the instruction is about. Room corners near the wall span it.
 */
export function alongRoom(w: Line, room: { x: number; y: number }[]): Line {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const len2 = dx * dx + dy * dy;
  if (!len2) return w;
  const len = Math.sqrt(len2);
  // World units: 40 = 400 mm, a thick wall's half and the room's gap to its centre line.
  const ts = room
    .filter((p) => Math.abs((p.x - w.x1) * dy - (p.y - w.y1) * dx) / len < 40)
    .map((p) => ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / len2);
  if (ts.length < 2) return w;
  const t0 = Math.max(0, Math.min(...ts)), t1 = Math.min(1, Math.max(...ts));
  return t1 > t0 ? { x1: w.x1 + dx * t0, y1: w.y1 + dy * t0, x2: w.x1 + dx * t1, y2: w.y1 + dy * t1 } : w;
}
