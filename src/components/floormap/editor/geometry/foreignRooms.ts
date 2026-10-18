/**
 * Walls a trace or import brings may not cut through rooms that were already
 * on the plan (blind review 16 Oct: the AI trace's 3×2 grid split an earlier
 * import's KÖK/VARD.RUM from 30 to 3.9 m²). A wall along a room's edge is
 * fine; one whose body lies well inside a room it does not belong to is not.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';

type Point = { x: number; y: number };

const pointsOf = (s: FloorMapShape): Point[] => (s.coordinates as { points?: Point[] })?.points ?? [];

function inside(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function distToEdge(p: Point, poly: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
}

/** Whether this wall runs through the inside of one of `rooms` (not along its edge). */
export function cutsRoom(wall: FloorMapShape, rooms: FloorMapShape[]): boolean {
  const c = wall.coordinates as LineCoordinates;
  const margin = mmToWorld((wall.thicknessMM ?? 100) / 2 + 150);
  return rooms.some((room) => {
    const poly = pointsOf(room);
    if (poly.length < 3) return false;
    return [0.25, 0.5, 0.75].some((t) => {
      const p = { x: c.x1 + (c.x2 - c.x1) * t, y: c.y1 + (c.y2 - c.y1) * t };
      return inside(p, poly) && distToEdge(p, poly) > margin;
    });
  });
}

/** Rooms on the plan that the shapes tagged `key: value` did not bring. */
export function foreignRooms(shapes: FloorMapShape[], planId: string | null, own: (s: FloorMapShape) => boolean): FloorMapShape[] {
  return shapes.filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId) && !s.metadata?.detached && !own(s));
}
