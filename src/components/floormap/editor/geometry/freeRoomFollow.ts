/**
 * A room the wall graph cannot close still follows the walls it lies against.
 *
 * Bound rooms are rewritten from their wall loop by the reconciler. A room
 * whose loop is open — an imported plan with a gap, a room drawn free inside
 * walls — kept its outline when a wall beside it moved, so the area lied
 * (Cowork F208: Rum 6 in the PDF import stayed 4.3 m² after its wall moved).
 * Here each corner that lies against a moved wall moves with it, across the
 * wall only: a wall sliding along itself changes no room.
 *
 * Only a whole wall moved in one piece carries the corners along it. When an
 * end is dragged on its own (the ends move differently), only the corner at
 * that end follows, all the way; the corners along the wall stay. Moving them
 * by the wall's shift at their spot bent the outline into diagonals and
 * spikes (Carl 2026-10-15, Rum 7 under the bathtub).
 */

import { FloorMapShape } from '../../types';
import { Patch, makeUpdatePatch } from '../core/patches';
import { mmToWorld, worldToMm } from '../core/units';

interface Point {
  x: number;
  y: number;
}
type Line = { x1: number; y1: number; x2: number; y2: number };

const isLine = (c: unknown): c is Line => !!c && typeof (c as Line).x1 === 'number';
const pointsOf = (s: FloorMapShape): Point[] => (s.coordinates as { points?: Point[] })?.points ?? [];
const isBound = (r: FloorMapShape) => !!(r.metadata?.boundToWalls || r.metadata?.autoDetected);

/** How far beyond its face a room corner may sit and still lie against the wall. */
const TOUCH_MM = 40;

function polygonAreaM2(points: Point[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    a += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return (Math.abs(a) / 2) * worldToMm(1) ** 2 / 1e6;
}

export function buildFreeRoomFollowPatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const moved = patches.flatMap((p) => {
    if (p.op !== 'update') return [];
    const wall = byId.get(p.id);
    if (wall?.type !== 'wall' || !isLine(p.before.coordinates) || !isLine(p.after.coordinates)) return [];
    const from = p.before.coordinates, to = p.after.coordinates;
    const whole = Math.hypot(to.x1 - from.x1 - (to.x2 - from.x2), to.y1 - from.y1 - (to.y2 - from.y2)) < 1e-6;
    return [{ wall, from, to, whole }];
  });
  if (moved.length === 0) return [];

  const out: Patch[] = [];
  for (const room of shapes) {
    if (room.type !== 'room' || isBound(room) || room.metadata?.manualShape) continue;
    const points = pointsOf(room);
    if (points.length < 3) continue;
    let changed = false;
    const next = points.map((v) => {
      const atEnd = endFollow(v, moved, room);
      if (atEnd) {
        changed = true;
        return { x: v.x + atEnd.x, y: v.y + atEnd.y };
      }
      let dx = 0;
      let dy = 0;
      for (const { wall, from, to, whole } of moved) {
        if (!whole || (wall.planId && room.planId && wall.planId !== room.planId)) continue;
        const ax = from.x2 - from.x1;
        const ay = from.y2 - from.y1;
        const L = Math.hypot(ax, ay);
        if (!L) continue;
        const t = ((v.x - from.x1) * ax + (v.y - from.y1) * ay) / (L * L);
        if (t < -0.02 || t > 1.02) continue;
        const nx = -ay / L;
        const ny = ax / L;
        const off = Math.abs((v.x - from.x1) * nx + (v.y - from.y1) * ny);
        if (off > mmToWorld((wall.thicknessMM ?? 0) / 2 + TOUCH_MM)) continue;
        const tc = Math.min(1, Math.max(0, t));
        const mx = (1 - tc) * (to.x1 - from.x1) + tc * (to.x2 - from.x2);
        const my = (1 - tc) * (to.y1 - from.y1) + tc * (to.y2 - from.y2);
        const across = mx * nx + my * ny;
        dx += across * nx;
        dy += across * ny;
      }
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return v;
      changed = true;
      return { x: v.x + dx, y: v.y + dy };
    });
    if (!changed) continue;
    out.push(
      makeUpdatePatch(room, {
        coordinates: { ...(room.coordinates as object), points: next } as FloorMapShape['coordinates'],
        area: parseFloat(polygonAreaM2(next).toFixed(2)),
      })
    );
  }
  return out;
}

/**
 * The shift of a dragged wall end this corner sits at, if any. Several walls
 * share a junction and all report the same end shift: the first is enough.
 */
function endFollow(
  v: Point,
  moved: { wall: FloorMapShape; from: Line; to: Line; whole: boolean }[],
  room: FloorMapShape
): Point | null {
  for (const { wall, from, to, whole } of moved) {
    if (whole || (wall.planId && room.planId && wall.planId !== room.planId)) continue;
    const reach = mmToWorld((wall.thicknessMM ?? 0) + TOUCH_MM);
    const ends: [Point, Point][] = [
      [{ x: from.x1, y: from.y1 }, { x: to.x1 - from.x1, y: to.y1 - from.y1 }],
      [{ x: from.x2, y: from.y2 }, { x: to.x2 - from.x2, y: to.y2 - from.y2 }],
    ];
    for (const [at, shift] of ends) {
      if (Math.hypot(shift.x, shift.y) < 1e-9) continue;
      if (Math.hypot(v.x - at.x, v.y - at.y) <= reach) return shift;
    }
  }
  return null;
}
