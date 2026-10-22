/**
 * The wall view an object opens on ("Vägg" with it selected): the wall it hangs on, or, for a
 * free-standing thing (a stair along the hall), the wall of its room it stands nearest. Before,
 * "Vägg" with a stair selected opened nothing (blind review 21 okt). World units.
 */

import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { pointInPolygon } from '../../utils/roomItemLink';
import { objectPlacement } from './objectModel';

type Pt = { x: number; y: number };

function distanceToSegment(p: Pt, c: LineCoordinates): number {
  const ex = c.x2 - c.x1, ey = c.y2 - c.y1;
  const L2 = ex * ex + ey * ey || 1;
  const t = Math.max(0, Math.min(1, ((p.x - c.x1) * ex + (p.y - c.y1) * ey) / L2));
  return Math.hypot(p.x - c.x1 - t * ex, p.y - c.y1 - t * ey);
}

/** The room the object stands in and the wall to look at, or null outside every room. */
export function objectWallTarget(obj: FloorMapShape, shapes: FloorMapShape[], planId: string | null): { roomShapeId: string; wallId?: string } | null {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const { center } = objectPlacement(obj);
  const room = shapes.find((s) => {
    const pts = (s.coordinates as PolygonCoordinates | undefined)?.points;
    return s.type === 'room' && onPlan(s) && Array.isArray(pts) && pts.length >= 3 && pointInPolygon(center, pts);
  });
  if (!room) return null;
  const hostId = obj.wallRelative?.wallId;
  if (hostId && shapes.some((s) => s.id === hostId)) return { roomShapeId: room.id, wallId: hostId };
  let best: { id: string; d: number } | null = null;
  for (const s of shapes) {
    const c = s.coordinates as LineCoordinates | undefined;
    if (s.type !== 'wall' || !onPlan(s) || typeof c?.x1 !== 'number') continue;
    const d = distanceToSegment(center, c);
    if (!best || d < best.d) best = { id: s.id, d };
  }
  return { roomShapeId: room.id, wallId: best?.id };
}
