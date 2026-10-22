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

import { isGlassWall } from '../../utils/wallGlass';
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
/** The room's own wall stands up to this far (mm) past its outline: half the thickest wall. */
const ROOM_EDGE_MM = 250;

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
  // Only points IN the room: an L-shaped room's middle, and corners pulled
  // toward it, can fall in the next room — and the rays then cut its walls.
  const aims = [
    { x: target.x, z: target.z },
    { x: cx, z: cz },
    ...room.map((p) => ({ x: p.x + (cx - p.x) * CORNER_INSET, z: p.y + (cz - p.y) * CORNER_INSET })),
  ].filter((a) => inside(a.x, a.z, room));
  const out = new Set<string>();
  for (const aim of aims) {
    const end = { x: aim.x, y: target.y, z: aim.z };
    // A wall the ray meets after it has entered the room is inside or beyond
    // it (the kitchen's wall seen across the living room), not in the way.
    const enter = firstEntry(camera, end, room);
    for (const id of wallsThrough(camera, end, walls, enter)) out.add(id);
  }
  return [...out];
}

/** Where (t, 0 … 1) the segment camera → end first crosses into the room's outline, plus a wall's width. */
function firstEntry(camera: P3, end: P3, room: { x: number; y: number }[]): number {
  const dx = end.x - camera.x, dz = end.z - camera.z, L = Math.hypot(dx, dz) || 1;
  let first = 1;
  for (let i = 0, j = room.length - 1; i < room.length; j = i++) {
    const a = room[j], b = room[i];
    const ex = b.x - a.x, ez = b.y - a.y;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - camera.x) * ez - (a.y - camera.z) * ex) / den;
    const u = ((a.x - camera.x) * dz - (a.y - camera.z) * dx) / den;
    if (t > 0 && t < first && u >= 0 && u <= 1) first = t;
  }
  return Math.min(1, first + ROOM_EDGE_MM / L);
}

/** Walls the segment camera → aim passes through below their top. */
function wallsThrough(camera: P3, target: P3, walls: FloorMapShape[], until: number): string[] {
  const out: string[] = [];
  const dx = target.x - camera.x, dz = target.z - camera.z;
  for (const wall of walls) {
    // Glass is looked through, not cut: the pane stays standing.
    if (isGlassWall(wall)) continue;
    const c = wall.coordinates as LineCoordinates | undefined;
    if (!c || typeof c.x1 !== 'number') continue;
    const ex = c.x2 - c.x1, ez = c.y2 - c.y1;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    // Sight line at t (0 camera … 1 target), wall at u (0 … 1 along it).
    const t = ((c.x1 - camera.x) * ez - (c.y1 - camera.z) * ex) / den;
    const u = ((c.x1 - camera.x) * dz - (c.y1 - camera.z) * dx) / den;
    // t < 1 strictly: a wall the target stands on (a double-click on its foot) is not in the way.
    if (t <= 0 || t >= Math.min(0.98, until) || u < 0 || u > 1) continue;
    const heightAt = camera.y + t * (target.y - camera.y);
    if (heightAt < (wall.heightMM || 2400)) out.push(wall.id);
  }
  return out;
}

/**
 * A rounded corner is one bend in two walls' halves: when one of them is cut down, the other goes
 * down with it, or the section splits the bend in a tall half and a stub (våg 4).
 */
export function withBendPartners(cut: Set<string>, corners: { ends: { wallId: string }[] }[]): Set<string> {
  if (cut.size === 0 || corners.length === 0) return cut;
  const out = new Set(cut);
  let grew = true;
  while (grew) {
    grew = false;
    for (const corner of corners) {
      if (!corner.ends.some((e) => out.has(e.wallId))) continue;
      for (const e of corner.ends) {
        if (!out.has(e.wallId)) {
          out.add(e.wallId);
          grew = true;
        }
      }
    }
  }
  return out.size === cut.size ? cut : out;
}
