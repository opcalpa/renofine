/**
 * Where a copy laid "beside" its original goes: to the right, with air
 * between, past anything already standing there. Edge to edge, a pasted room
 * put its wall on top of the original's (double walls) and over a free wall
 * standing beside it (Code varv 4, F413). Cmd+D and Cmd+V share the rule.
 */
import type { Bounds } from './bounds';

const overlaps = (a: Bounds, b: Bounds) => a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;

/** How far right to shift `b` (world units) so it clears `others`, keeping `gap` to them. */
export function besideFreeShift(b: Bounds, others: Bounds[], gap: number, tries = 20): number {
  const width = Math.max(0, b.maxX - b.minX);
  const grown = others.map((o) => ({ minX: o.minX - gap, minY: o.minY - gap, maxX: o.maxX + gap, maxY: o.maxY + gap }));
  let dx = width + gap;
  for (let i = 0; i < tries; i++) {
    const moved = { minX: b.minX + dx, minY: b.minY, maxX: b.maxX + dx, maxY: b.maxY };
    const hit = grown.filter((o) => overlaps(moved, o));
    if (hit.length === 0) return dx;
    // Jump past the furthest thing in the way, not one width at a time.
    dx = Math.max(...hit.map((o) => o.maxX)) - b.minX;
  }
  return dx;
}

/** Two walls' worth of a line: its bounds grown by half its thickness, so a copy never stands in a wall. */
const wallBox = (c: { x1: number; y1: number; x2: number; y2: number }, half: number): Bounds => ({
  minX: Math.min(c.x1, c.x2) - half,
  minY: Math.min(c.y1, c.y2) - half,
  maxX: Math.max(c.x1, c.x2) + half,
  maxY: Math.max(c.y1, c.y2) + half,
});

/**
 * Where a copied object goes (Carl 30 nov: a paste ended up out of reach): next to the original in its own room —
 * right, left, in front, behind, then a step further — never in a wall, on another object or in the next room.
 * Rooms are not in the way: the copy is meant to stand on their floor. Null when nothing close is free.
 */
export function besideNearShift(
  b: Bounds,
  obstacles: { objects: Bounds[]; walls: { x1: number; y1: number; x2: number; y2: number; half: number }[]; room: { x: number; y: number }[] | null },
  gap: number,
  inside: (pt: { x: number; y: number }, poly: { x: number; y: number }[]) => boolean,
): { x: number; y: number } | null {
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  const objects = obstacles.objects.map((o) => ({ minX: o.minX - gap, minY: o.minY - gap, maxX: o.maxX + gap, maxY: o.maxY + gap }));
  const walls = obstacles.walls.map((c) => wallBox(c, c.half));
  for (let k = 1; k <= 4; k++) {
    for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const shift = { x: sx * k * (w + gap), y: sy * k * (h + gap) };
      const moved = { minX: b.minX + shift.x, minY: b.minY + shift.y, maxX: b.maxX + shift.x, maxY: b.maxY + shift.y };
      if (objects.some((o) => overlaps(moved, o)) || walls.some((o) => overlaps(moved, o))) continue;
      if (obstacles.room) {
        const corners = [
          { x: moved.minX, y: moved.minY },
          { x: moved.maxX, y: moved.minY },
          { x: moved.maxX, y: moved.maxY },
          { x: moved.minX, y: moved.maxY },
        ];
        if (!corners.every((p) => inside(p, obstacles.room!))) continue;
      }
      return shift;
    }
  }
  return null;
}
