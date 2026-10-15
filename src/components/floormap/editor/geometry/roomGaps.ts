/**
 * Why a room does not follow its walls: the loop around it has a gap
 * (BACKLOG room-boundaries-and-free-rooms, step 3).
 *
 * A room the reconciler cannot bind stands still while walls move. The reason
 * is almost always a wall end that meets nothing near the room. This finds
 * the gap — two such ends facing each other, or one end stopping short of a
 * wall — and, when it is small enough to be a drawing slip, the change that
 * closes it. Closing it closes the loop; the reconciler then binds the room.
 *
 * A wider gap is no slip (a passage, an open kitchen): it needs a room
 * boundary across it, which Dela rum will give. Until then it is only shown.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import type { ShapeUpdateParams } from '../core/commands';
import { getWallGraph, type Point } from './wallGraph';
import { mmToWorld, worldToMm } from '../core/units';

/** Gaps up to this are a drawing slip: closed by moving the ends together. */
export const CLOSE_GAP_MM = 150;
/** How far outside a room's outline a loose end may lie and still be its gap. */
const NEAR_ROOM_MM = 300;

export interface RoomGap {
  /** Where to draw the mark: the loose end(s). */
  ends: Point[];
  /** Width of the gap, mm. */
  mm: number;
  /** The wall changes that close it, or null when it is too wide to be a slip. */
  close: ShapeUpdateParams[] | null;
}

type WallEnd = { wall: FloorMapShape; end: 'start' | 'end'; at: Point };

const pointsOf = (s: FloorMapShape): Point[] => (s.coordinates as { points?: Point[] })?.points ?? [];
const isBound = (r: FloorMapShape) => !!(r.metadata?.boundToWalls || r.metadata?.autoDetected);

function distToSegment(p: Point, a: Point, b: Point): { d: number; at: Point; t: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  const at = { x: a.x + dx * t, y: a.y + dy * t };
  return { d: Math.hypot(p.x - at.x, p.y - at.y), at, t };
}

function distToOutline(p: Point, poly: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) best = Math.min(best, distToSegment(p, poly[i], poly[(i + 1) % poly.length]).d);
  return best;
}

const lineOf = (w: FloorMapShape) => w.coordinates as LineCoordinates;
const endPoint = (w: FloorMapShape, end: 'start' | 'end'): Point => {
  const c = lineOf(w);
  return end === 'start' ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 };
};
const moveEnd = (w: FloorMapShape, end: 'start' | 'end', to: Point): ShapeUpdateParams => {
  const c = lineOf(w);
  return { id: w.id, updates: { coordinates: end === 'start' ? { ...c, x1: to.x, y1: to.y } : { ...c, x2: to.x, y2: to.y } } };
};

/** Wall ends that meet no other end and stop on no other wall. */
export function looseEnds(shapes: FloorMapShape[], planId: string | null): WallEnd[] {
  const graph = getWallGraph(shapes, planId);
  const walls = shapes.filter((s) => s.type === 'wall' && (!planId || !s.planId || s.planId === planId));
  const out: WallEnd[] = [];
  for (const j of graph.junctions) {
    if (j.ends.length !== 1) continue;
    const wall = walls.find((w) => w.id === j.ends[0].wallId);
    if (!wall) continue;
    const at = endPoint(wall, j.ends[0].end);
    // Standing on another wall is a T, not a gap.
    const onWall = walls.some((o) => {
      if (o.id === wall.id) return false;
      const c = lineOf(o);
      const hit = distToSegment(at, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 });
      return hit.t > 0 && hit.t < 1 && hit.d <= mmToWorld((o.thicknessMM ?? 100) / 2);
    });
    if (!onWall) out.push({ wall, end: j.ends[0].end, at });
  }
  return out;
}

/** The gap that keeps a free room from following its walls, if there is one near it. */
export function roomGap(room: FloorMapShape, shapes: FloorMapShape[], planId: string | null): RoomGap | null {
  if (room.type !== 'room' || isBound(room)) return null;
  const outline = pointsOf(room);
  if (outline.length < 3) return null;
  const near = looseEnds(shapes, planId).filter(
    (e) => distToOutline(e.at, outline) <= mmToWorld((e.wall.thicknessMM ?? 100) / 2 + NEAR_ROOM_MM)
  );
  if (near.length === 0) return null;

  // Two ends facing each other: the closest pair.
  let pair: { a: WallEnd; b: WallEnd; d: number } | null = null;
  for (let i = 0; i < near.length; i++) {
    for (let k = i + 1; k < near.length; k++) {
      const d = Math.hypot(near[i].at.x - near[k].at.x, near[i].at.y - near[k].at.y);
      if (!pair || d < pair.d) pair = { a: near[i], b: near[k], d };
    }
  }
  // One end stopping short of a wall: the nearest point on another wall's centreline.
  let short: { e: WallEnd; at: Point; d: number } | null = null;
  for (const e of near) {
    for (const o of shapes) {
      if (o.type !== 'wall' || o.id === e.wall.id || (planId && o.planId && o.planId !== planId)) continue;
      const c = lineOf(o);
      const hit = distToSegment(e.at, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 });
      if (!short || hit.d < short.d) short = { e, at: hit.at, d: hit.d };
    }
  }

  const limit = mmToWorld(CLOSE_GAP_MM);
  if (pair && (!short || pair.d <= short.d)) {
    // The wall the gap continues grows to the other end; the other stays straight.
    const along = (e: WallEnd, to: Point) => {
      const c = lineOf(e.wall);
      const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
      const g = Math.hypot(to.x - e.at.x, to.y - e.at.y) || 1;
      return Math.abs(((c.x2 - c.x1) * (to.x - e.at.x) + (c.y2 - c.y1) * (to.y - e.at.y)) / (L * g));
    };
    const [grow, stay] = along(pair.a, pair.b.at) >= along(pair.b, pair.a.at) ? [pair.a, pair.b] : [pair.b, pair.a];
    return {
      ends: [pair.a.at, pair.b.at],
      mm: Math.round(worldToMm(pair.d)),
      close: pair.d <= limit ? [moveEnd(grow.wall, grow.end, stay.at)] : null,
    };
  }
  if (short) {
    return { ends: [short.e.at], mm: Math.round(worldToMm(short.d)), close: short.d <= limit ? [moveEnd(short.e.wall, short.e.end, short.at)] : null };
  }
  return { ends: [near[0].at], mm: 0, close: null };
}

/**
 * A room drawn by hand with no wall at its edges (step 4): it has no loop to
 * follow, so its own corners are what shape it, and they get grips.
 */
export function isWallFreeRoom(room: FloorMapShape, shapes: FloorMapShape[], planId: string | null): boolean {
  if (room.type !== 'room' || isBound(room)) return false;
  const outline = pointsOf(room);
  if (outline.length < 3) return false;
  return !shapes.some((w) => {
    if (w.type !== 'wall' || (planId && w.planId && w.planId !== planId)) return false;
    const c = lineOf(w);
    const reach = mmToWorld((w.thicknessMM ?? 100) / 2 + 40);
    return outline.some((p) => distToSegment(p, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }).d <= reach);
  });
}
