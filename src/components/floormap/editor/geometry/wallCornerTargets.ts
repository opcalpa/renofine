/**
 * Which corners of a wall may be rounded, and where their grip sits on the
 * plan: an end where exactly one other wall meets it at an angle (a T or a
 * cross has no single bend; a railing or a room boundary is never round).
 */

import type { FloorMapShape } from '../../types';
import { isBoundary, isRailing } from '../../utils/wallKind';
import { mmToWorld, worldToMm } from '../core/units';
import { getWallGraph, type Point } from './wallGraph';
import { withCornerRadius, type WallEnd } from './wallCorners';

/** Screen px between the inside of the bend and its grip, so the grip never sits on the corner circle. */
export const CORNER_GRIP_GAP_PX = 14;

export interface WallCornerTarget {
  end: WallEnd;
  at: Point;
  other: { wallId: string; end: WallEnd };
  /** The inside of the bend, mm (0 = sharp). */
  radiusMM: number;
  /** Unit vector from the corner into the bend. */
  bisector: Point;
  /** Half the angle between the two walls (radians). */
  halfAngle: number;
  /** The walls' mean half thickness, world units. */
  half: number;
  /** How far from the corner (world) the inside face's middle lies now. */
  insideReach: number;
}

const roundable = (w: FloorMapShape | undefined): w is FloorMapShape => !!w && w.type === 'wall' && !isRailing(w) && !isBoundary(w);

const away = (w: FloorMapShape, end: WallEnd): Point => {
  const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const [fx, fy, tx, ty] = end === 'start' ? [c.x1, c.y1, c.x2, c.y2] : [c.x2, c.y2, c.x1, c.y1];
  const L = Math.hypot(tx - fx, ty - fy) || 1;
  return { x: (tx - fx) / L, y: (ty - fy) / L };
};

export function wallCornerTargets(shapes: FloorMapShape[], planId: string | null, wallId: string): WallCornerTarget[] {
  const byId = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  const wall = byId.get(wallId);
  if (!roundable(wall)) return [];
  const graph = getWallGraph(shapes, planId);
  const out: WallCornerTarget[] = [];
  for (const end of ['start', 'end'] as const) {
    const j = graph.junctionByWallEnd.get(`${wallId}:${end}`);
    if (!j || j.ends.length !== 2) continue;
    const otherEnd = j.ends.find((e) => !(e.wallId === wallId && e.end === end));
    const other = otherEnd ? byId.get(otherEnd.wallId) : undefined;
    if (!otherEnd || !roundable(other) || other.id === wallId) continue;
    const u1 = away(wall, end), u2 = away(other, otherEnd.end);
    const angle = Math.acos(Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y)));
    if (angle < 0.05 || Math.PI - angle < 0.05) continue;
    const bl = Math.hypot(u1.x + u2.x, u1.y + u2.y) || 1;
    const bisector = { x: (u1.x + u2.x) / bl, y: (u1.y + u2.y) / bl };
    const half = (mmToWorld(wall.thicknessMM ?? 100) + mmToWorld(other.thicknessMM ?? 100)) / 4;
    const fillet = graph.fillets.get(j);
    const halfAngle = angle / 2;
    const insideReach = fillet ? fillet.radius / Math.sin(halfAngle) - (fillet.radius - half) : half / Math.sin(halfAngle);
    const radiusMM = fillet ? Math.round(worldToMm(fillet.radius - half)) : 0;
    out.push({ end, at: j.at, other: otherEnd, radiusMM, bisector, halfAngle, half, insideReach });
  }
  return out;
}

/** The inside radius (mm) a grip dragged to `reach` (world, from the corner along the bisector) asks for. */
export function radiusFromReach(target: WallCornerTarget, reach: number): number {
  const k = 1 / Math.sin(target.halfAngle) - 1;
  if (k <= 1e-6) return 0;
  const centre = (reach - target.half) / k;
  return Math.max(0, worldToMm(centre - target.half));
}

/** Both walls' updates for one corner's radius (one undo step for the caller). */
export function cornerRadiusChanges(shapes: FloorMapShape[], wallId: string, target: WallCornerTarget, mm: number) {
  const wall = shapes.find((s) => s.id === wallId);
  const other = shapes.find((s) => s.id === target.other.wallId);
  if (!wall || !other) return [];
  const r = Math.max(0, Math.round(mm));
  return [
    { id: wall.id, updates: { metadata: withCornerRadius(wall, target.end, r) } },
    { id: other.id, updates: { metadata: withCornerRadius(other, target.other.end, r) } },
  ];
}


/** One corner of a room that can be round: the wall it is set on, and which of its ends. */
export interface RoomCornerTarget extends WallCornerTarget {
  wallId: string;
}

const segDist = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/**
 * The corners of a room's walls that can be round (granskarna letade efter
 * "Runda hörnet" på rummet först). A corner belongs to the room when its
 * junction lies within the walls' thickness of the room's outline, whichever
 * side of the bend the room is on. Each corner once.
 */
export function roomCornerTargets(shapes: FloorMapShape[], planId: string | null, room: FloorMapShape): RoomCornerTarget[] {
  const pts = (room.coordinates as { points?: Point[] } | undefined)?.points ?? [];
  if (pts.length < 3) return [];
  const toOutline = (p: Point) => Math.min(...pts.map((a, i) => segDist(p, a, pts[(i + 1) % pts.length])));
  const seen = new Set<string>();
  const out: RoomCornerTarget[] = [];
  for (const wall of shapes) {
    if (wall.type !== 'wall' || (planId && wall.planId && wall.planId !== planId)) continue;
    for (const target of wallCornerTargets(shapes, planId, wall.id)) {
      const key = `${Math.round(target.at.x)}:${Math.round(target.at.y)}`;
      if (seen.has(key)) continue;
      // The room's corner sits half a wall in along both walls: √2·half at a right angle, more when sharper.
      // A rounded corner's floor follows the bend, further from the corner point by the radius' bulge.
      const bulge = mmToWorld(target.radiusMM) * (1 / Math.sin(target.halfAngle) - 1);
      const reach = target.half / Math.sin(target.halfAngle) + target.half + bulge + mmToWorld(50);
      if (toOutline(target.at) > reach) continue;
      seen.add(key);
      out.push({ ...target, wallId: wall.id });
    }
  }
  return out;
}

/** The room's roundable corner nearest a point (the right-click), or null. */
export function nearestRoomCorner(shapes: FloorMapShape[], planId: string | null, room: FloorMapShape, at: Point): RoomCornerTarget | null {
  let best: RoomCornerTarget | null = null;
  let bestD = Infinity;
  for (const c of roomCornerTargets(shapes, planId, room)) {
    const d = Math.hypot(c.at.x - at.x, c.at.y - at.y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
