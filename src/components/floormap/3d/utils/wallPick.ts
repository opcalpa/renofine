/**
 * A click on a wall in 3D, when an object is being placed: which side of the
 * wall it goes on. The ray from the camera meets the floor BEHIND the wall,
 * outside it, and the plan's wall snap then hung the wall cabinet on the
 * outside of the house (blind review 21 okt, card
 * place-object-3d-outside-outer-wall). The object goes on the face the click
 * hit, in the room on that side:
 *
 * 1. the room the 3D view is framed on (the room's menu "3D"), when the wall bounds it;
 * 2. else the room on the camera's side of the wall (the face you see);
 * 3. else the room on the other side (an outer wall seen from outside);
 * 4. else the camera's side.
 *
 * Pure: plan world units in, a plan point out — just inside the room, the
 * object's back on the wall's face, for the same placement steps as a click
 * on the floor.
 */

import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { pointInPolygon } from '../../editor/geometry/pointInPolygon';
import { wallHalfThicknessMM } from '../../editor/objects/objectModel';

type Pt = { x: number; y: number };

/** How far past the wall's face the room is looked for, mm. */
const PROBE_MM = 100;

export function wallSidePoint(
  wall: FloorMapShape,
  hit: Pt,
  camera: Pt,
  rooms: FloorMapShape[],
  focusRoomId: string | null,
  depthMM: number,
  worldPerMm: number
): Pt | null {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!L) return null;
  const u = { x: (c.x2 - c.x1) / L, y: (c.y2 - c.y1) / L };
  const n = { x: -u.y, y: u.x };
  const t = Math.max(0, Math.min(L, (hit.x - c.x1) * u.x + (hit.y - c.y1) * u.y));
  const foot = { x: c.x1 + u.x * t, y: c.y1 + u.y * t };
  const half = wallHalfThicknessMM(wall) * worldPerMm;
  const off = (side: number, d: number) => ({ x: foot.x + n.x * side * d, y: foot.y + n.y * side * d });
  const roomOn = (side: number) => {
    const probe = off(side, half + PROBE_MM * worldPerMm);
    return rooms.find((r) => {
      const pts = (r.coordinates as PolygonCoordinates | undefined)?.points;
      return !!pts && pts.length >= 3 && pointInPolygon(probe, pts);
    });
  };
  const cameraSide = (camera.x - c.x1) * n.x + (camera.y - c.y1) * n.y >= 0 ? 1 : -1;
  const sides = [cameraSide, -cameraSide];
  const inFocus = focusRoomId ? sides.find((s) => roomOn(s)?.id === focusRoomId) : undefined;
  const side = inFocus ?? sides.find((s) => !!roomOn(s)) ?? cameraSide;
  return off(side, half + (depthMM / 2 + 1) * worldPerMm);
}

/**
 * The floor point a ray met lies outside every room (it passed over a wall cut
 * down to a stub, or over the top of one): the first wall the ray crossed on
 * its way there, and where — so the click still counts as one on that wall.
 */
export function wallCrossedTo(from: Pt, to: Pt, walls: FloorMapShape[], rooms: FloorMapShape[]): { wall: FloorMapShape; at: Pt } | null {
  const inRoom = rooms.some((r) => {
    const pts = (r.coordinates as PolygonCoordinates | undefined)?.points;
    return !!pts && pts.length >= 3 && pointInPolygon(to, pts);
  });
  if (inRoom) return null;
  let best: { wall: FloorMapShape; at: Pt; t: number } | null = null;
  const dx = to.x - from.x, dy = to.y - from.y;
  for (const wall of walls) {
    const c = wall.coordinates as LineCoordinates | undefined;
    if (typeof c?.x1 !== 'number') continue;
    const ex = c.x2 - c.x1, ey = c.y2 - c.y1;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((c.x1 - from.x) * ey - (c.y1 - from.y) * ex) / den;
    const u = ((c.x1 - from.x) * dy - (c.y1 - from.y) * dx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    if (!best || t < best.t) best = { wall, at: { x: from.x + dx * t, y: from.y + dy * t }, t };
  }
  return best ? { wall: best.wall, at: best.at } : null;
}
