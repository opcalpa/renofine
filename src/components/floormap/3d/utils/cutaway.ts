/**
 * Walls standing between the orbit camera and what it looks at.
 *
 * Orbiting low to see part of a room puts the camera outside the plan, and
 * the room's outer wall fills the view. Instead of moving the camera, such a
 * wall is drawn cut down to a stub — a section, like an architect's drawing.
 *
 * A wall is in the way only when the sight line passes THROUGH it: it crosses
 * the wall's line on the plan below the wall's top. Seen from above the line
 * passes over every wall, so zooming out shows the plan untouched. And only
 * when the camera stands OUTSIDE the plan and the target lies in a room: from
 * inside, the wall in front of you is what you are looking at — cutting it
 * showed the wardrobes through the living room's wall (Carl 2026-10-12).
 */

import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';

/** What a cut wall is drawn down to, mm (a skirting-high section). */
export const CUT_HEIGHT_MM = 300;

interface P3 {
  x: number;
  y: number;
  z: number;
}

function inside(x: number, y: number, pts: { x: number; y: number }[]): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** A camera this close to a room (mm) is inside the plan: in a wall's body, a doorway, a gap between rooms. */
const INSIDE_MARGIN_MM = 400;

function distanceToRing(x: number, y: number, pts: { x: number; y: number }[]): number {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j], b = pts[i];
    const ex = b.x - a.x, ey = b.y - a.y, L2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / L2));
    best = Math.min(best, Math.hypot(x - a.x - t * ex, y - a.y - t * ey));
  }
  return best;
}

/** Rays from the camera to these points of the target's room: its corners pulled this share toward its middle, and the middle. */
const CORNER_INSET = 0.15;

/**
 * Ids of walls hiding the room the orbit target stands in. One ray to the
 * target opens a slit — walls are split at every junction — so rays go to the
 * room's corners and middle, and every wall one of them passes through is cut.
 * Three.js space: x, y up, z = plan y.
 */
export function wallsOnSightLine(camera: P3, target: P3, walls: FloorMapShape[], rooms: FloorMapShape[]): string[] {
  const rings = rooms
    .map((r) => (r.coordinates as PolygonCoordinates | undefined)?.points)
    .filter((pts): pts is { x: number; y: number }[] => !!pts && pts.length >= 3);
  const cameraInPlan = rings.some(
    (pts) => inside(camera.x, camera.z, pts) || distanceToRing(camera.x, camera.z, pts) < INSIDE_MARGIN_MM
  );
  if (cameraInPlan) return [];
  const room = rings.find((pts) => inside(target.x, target.z, pts));
  if (!room) return [];
  const cx = room.reduce((a, p) => a + p.x, 0) / room.length;
  const cz = room.reduce((a, p) => a + p.y, 0) / room.length;
  const aims = [
    { x: target.x, z: target.z },
    { x: cx, z: cz },
    ...room.map((p) => ({ x: p.x + (cx - p.x) * CORNER_INSET, z: p.y + (cz - p.y) * CORNER_INSET })),
  ];
  const out = new Set<string>();
  for (const aim of aims) for (const id of wallsThrough(camera, { x: aim.x, y: target.y, z: aim.z }, walls)) out.add(id);
  return [...out];
}

/** Walls the segment camera → aim passes through below their top. */
function wallsThrough(camera: P3, target: P3, walls: FloorMapShape[]): string[] {
  const out: string[] = [];
  const dx = target.x - camera.x, dz = target.z - camera.z;
  for (const wall of walls) {
    const c = wall.coordinates as LineCoordinates | undefined;
    if (!c || typeof c.x1 !== 'number') continue;
    const ex = c.x2 - c.x1, ez = c.y2 - c.y1;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    // Sight line at t (0 camera … 1 target), wall at u (0 … 1 along it).
    const t = ((c.x1 - camera.x) * ez - (c.y1 - camera.z) * ex) / den;
    const u = ((c.x1 - camera.x) * dz - (c.y1 - camera.z) * dx) / den;
    // t < 1 strictly: a wall the target stands on (a double-click on its foot) is not in the way.
    if (t <= 0 || t >= 0.98 || u < 0 || u > 1) continue;
    const heightAt = camera.y + t * (target.y - camera.y);
    if (heightAt < (wall.heightMM || 2400)) out.push(wall.id);
  }
  return out;
}
