/**
 * A point dropped near a wall lands ON its centre line: that is where the wall
 * graph sees a T (an end on another wall's centre line). Used by the wall end
 * grips and by Dela rum, whose line runs from wall to wall.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';

type Point = { x: number; y: number };

/** The nearest point on another wall's centre line within `reach` (world) + half its thickness, or null. */
export function snapToWallLine(
  at: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  reach: number,
  ignoreIds: readonly string[] = []
): { point: Point; wallId: string } | null {
  let best: { point: Point; wallId: string; d: number } | null = null;
  for (const o of shapes) {
    if (o.type !== 'wall' || ignoreIds.includes(o.id) || (planId && o.planId && o.planId !== planId)) continue;
    const l = o.coordinates as LineCoordinates;
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1;
    const L2 = dx * dx + dy * dy || 1;
    const t = ((at.x - l.x1) * dx + (at.y - l.y1) * dy) / L2;
    if (t <= 0 || t >= 1) continue;
    const p = { x: l.x1 + dx * t, y: l.y1 + dy * t };
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d <= reach + mmToWorld((o.thicknessMM ?? 100) / 2) && (!best || d < best.d)) best = { point: p, wallId: o.id, d };
  }
  return best ? { point: best.point, wallId: best.wallId } : null;
}
