/**
 * A wall drawn exactly over one that is already there adds nothing but a
 * second wall in the same place: four identical walls stacked without a word
 * (Code varv 4, F422). A segment that lies along an existing wall's centre
 * line, end to end inside it, is that wall again.
 */
import { FloorMapShape, LineCoordinates } from '../../types';

interface Pt {
  x: number;
  y: number;
}

function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The existing wall a new segment a→b would lie on top of, or null. `tolerance` in world units. */
export function wallUnder(a: Pt, b: Pt, walls: FloorMapShape[], tolerance: number): FloorMapShape | null {
  for (const wall of walls) {
    if (wall.type !== 'wall') continue;
    const c = wall.coordinates as LineCoordinates;
    if (typeof c?.x1 !== 'number') continue;
    const p = { x: c.x1, y: c.y1 }, q = { x: c.x2, y: c.y2 };
    if (distanceToSegment(a, p, q) <= tolerance && distanceToSegment(b, p, q) <= tolerance) return wall;
  }
  return null;
}
