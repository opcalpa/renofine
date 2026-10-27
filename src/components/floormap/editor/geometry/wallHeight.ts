/**
 * Halvväggen (Carl 27 okt, CLAUDE.md "Väggmodellen"): a lower wall is an ordinary wall with
 * a lower height. The plan's ceiling is the height most of its walls have (a plan carries
 * no ceiling of its own), so a wall clearly below it says its height on the plan, in thin
 * text like the architect's "h 2 150", and the wall view draws the ceiling over the gap.
 */

import type { FloorMapShape } from '../../types';

/** Lower than the ceiling by at least this much: a wall worth saying the height of. */
export const LOW_WALL_GAP_MM = 50;

const isMeasuredWall = (s: FloorMapShape, planId: string | null) =>
  s.type === 'wall' && s.metadata?.wallKind !== 'boundary' && (!planId || !s.planId || s.planId === planId);

/** The height most walls on the plan have (the higher on a tie); the default when none. */
export function planCeilingMM(shapes: FloorMapShape[], planId: string | null, fallbackMM: number): number {
  const count = new Map<number, number>();
  for (const s of shapes) if (isMeasuredWall(s, planId)) {
    const h = s.heightMM ?? fallbackMM;
    count.set(h, (count.get(h) ?? 0) + 1);
  }
  let best = fallbackMM, n = 0;
  for (const [h, c] of count) if (c > n || (c === n && h > best)) { best = h; n = c; }
  return best;
}

/** The gap between a wall's top and the ceiling, or null when the wall reaches it. */
export function gapUnderCeilingMM(wall: FloorMapShape, ceilingMM: number, fallbackMM: number): number | null {
  const gap = ceilingMM - (wall.heightMM ?? fallbackMM);
  return gap >= LOW_WALL_GAP_MM ? gap : null;
}
