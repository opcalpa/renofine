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
