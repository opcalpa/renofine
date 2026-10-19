/**
 * A room corner dragged by hand lands on the walls' INSIDE: the room's floor
 * ends where the wall's face is, not on its centre line (rooms follow the
 * walls' inner faces, 12 okt). Where two faces meet near the pointer, their
 * crossing (the room's inner corner) wins over a point along one of them.
 * Used by "Formen är fel" in the import questions (import-questions-v2 punkt 4).
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';

type Point = { x: number; y: number };

export interface FaceSnap {
  point: Point;
  wallId: string;
  /** On a face's end (a corner of the wall), not along it. */
  corner: boolean;
}

/** The face of `wall` on the side `at` is on, as a segment. */
function faceTowards(wall: LineCoordinates, thicknessMm: number, at: Point): [Point, Point] | null {
  const dx = wall.x2 - wall.x1, dy = wall.y2 - wall.y1;
  const L = Math.hypot(dx, dy);
  if (L === 0) return null;
  const nx = -dy / L, ny = dx / L;
  const side = Math.sign((at.x - wall.x1) * nx + (at.y - wall.y1) * ny) || 1;
  const off = mmToWorld(thicknessMm / 2) * side;
  return [
    { x: wall.x1 + nx * off, y: wall.y1 + ny * off },
    { x: wall.x2 + nx * off, y: wall.y2 + ny * off },
  ];
}

/** Where the lines through two faces cross, or null when they run parallel. */
function crossing([a, b]: [Point, Point], [c, d]: [Point, Point]): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y }, q = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * q.y - r.y * q.x;
  if (Math.abs(den) < 1e-9 * Math.hypot(r.x, r.y) * Math.hypot(q.x, q.y)) return null;
  const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

/** The nearest wall face point (or inner corner) within `reach` world units of `at`, or null. */
export function snapToWallFace(at: Point, shapes: FloorMapShape[], planId: string | null, reach: number): FaceSnap | null {
  const near: { face: [Point, Point]; wallId: string; point: Point; d: number }[] = [];
  for (const w of shapes) {
    if (w.type !== 'wall' || (planId && w.planId && w.planId !== planId)) continue;
    const face = faceTowards(w.coordinates as LineCoordinates, w.thicknessMM ?? 100, at);
    if (!face) continue;
    const [a, b] = face;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const t = ((at.x - a.x) * dx + (at.y - a.y) * dy) / (len * len || 1);
    // A little past the face's end still counts: the corner lies on the line beyond it.
    const slack = (reach + mmToWorld(w.thicknessMM ?? 100)) / (len || 1);
    if (t < -slack || t > 1 + slack) continue;
    const p = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(at.x - p.x, at.y - p.y);
    if (d <= reach) near.push({ face, wallId: w.id, point: p, d });
  }
  let corner: (FaceSnap & { d: number }) | null = null;
  for (let i = 0; i < near.length; i++) {
    for (let j = i + 1; j < near.length; j++) {
      const x = crossing(near[i].face, near[j].face);
      if (!x) continue;
      const d = Math.hypot(at.x - x.x, at.y - x.y);
      if (d <= reach && (!corner || d < corner.d)) corner = { point: x, wallId: near[i].wallId, corner: true, d };
    }
  }
  if (corner) return { point: corner.point, wallId: corner.wallId, corner: true };
  const along = near.reduce<(typeof near)[number] | null>((best, n) => (!best || n.d < best.d ? n : best), null);
  return along ? { point: along.point, wallId: along.wallId, corner: false } : null;
}
