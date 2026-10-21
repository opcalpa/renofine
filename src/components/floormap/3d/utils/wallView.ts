/**
 * Vägg → 3D (elevation-view-shows-view-switch, the 3D pass): the camera stands
 * in the room in front of the wall you were looking at in the wall view, at eye
 * height looking a little down at it, so 3D opens on the same wall. Back from
 * the wall far enough to see all of it, but never through the opposite wall.
 *
 * Plan millimetres in, scene millimetres out (plan y is scene z). Pure.
 */

interface Pt {
  x: number;
  y: number;
}

export interface ViewedWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  height: number;
}

export interface CameraView {
  from: [number, number, number];
  at: [number, number, number];
}

/** Where your eyes are, standing (mm): a little above them looks a little down at the wall. */
export const WALL_VIEW_EYE_MM = 1700;
/** Where on the wall the camera looks (mm above the floor): the worktop and the cabinets over it. */
export const WALL_VIEW_LOOK_MM = 1050;
/** The camera keeps this far (mm) from the wall behind it. */
const BACK_CLEARANCE_MM = 250;
/** ...and stands at least this far from the wall it looks at. */
const MIN_DISTANCE_MM = 1100;
/** ...and never further than this, mm. */
const MAX_DISTANCE_MM = 6500;
/** Some floor and ceiling round the wall, so it reads as a wall in a room. */
const MARGIN = 1.15;

function insidePolygon(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** How far a ray from `p` along `d` (unit) runs before it leaves the polygon; Infinity when it never meets an edge. */
function rayToEdge(p: Pt, d: Pt, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den;
    const s = ((a.x - p.x) * d.y - (a.y - p.y) * d.x) / den;
    if (t > 1 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best;
}

/**
 * The camera for looking at `wall` from inside `room` (its floor polygon), or
 * null when the room is on neither side of the wall. `fovDeg` is the camera's
 * vertical field of view, `aspect` its width over height.
 */
export function wallFacingView(wall: ViewedWall, room: Pt[], fovDeg: number, aspect: number): CameraView | null {
  const L = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  if (L === 0 || room.length < 3) return null;
  const u = { x: (wall.x2 - wall.x1) / L, y: (wall.y2 - wall.y1) / L };
  // Only the part of the wall along this room: a long outer wall runs past the kitchen.
  const along = room.map((p) => (p.x - wall.x1) * u.x + (p.y - wall.y1) * u.y);
  const lo = Math.max(0, Math.min(...along)), hi = Math.min(L, Math.max(...along));
  const span = hi > lo ? hi - lo : L;
  const centre = hi > lo ? (lo + hi) / 2 : L / 2;
  const mid = { x: wall.x1 + u.x * centre, y: wall.y1 + u.y * centre };
  const half = wall.thickness / 2;
  const probe = half + 150;
  const sides = [1, -1].map((s) => ({ x: -u.y * s, y: u.x * s }));
  const inward = sides.find((n) => insidePolygon({ x: mid.x + n.x * probe, y: mid.y + n.y * probe }, room));
  if (!inward) return null;
  const face = { x: mid.x + inward.x * half, y: mid.y + inward.y * half };

  const vFov = (fovDeg * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
  const toSeeWidth = ((span / 2) * MARGIN) / Math.tan(hFov / 2);
  const toSeeHeight = ((wall.height / 2) * MARGIN) / Math.tan(vFov / 2);
  const room_ = rayToEdge(face, inward, room);
  const roomDepth = Number.isFinite(room_) ? room_ - BACK_CLEARANCE_MM : toSeeWidth;
  // Far enough back to see the whole wall. A shallow room (a 2 m kitchen) puts that behind its far wall:
  // the camera stands there and the walls in between are drawn cut down (wallsBetween), as when you orbit.
  const distance = Math.max(Math.min(MIN_DISTANCE_MM, roomDepth), Math.min(Math.max(toSeeWidth, toSeeHeight), MAX_DISTANCE_MM));
  const eye = Math.min(WALL_VIEW_EYE_MM, wall.height - 200);
  return {
    from: [face.x + inward.x * distance, eye, face.y + inward.y * distance],
    at: [face.x, Math.min(WALL_VIEW_LOOK_MM, eye), face.y],
  };
}

interface Seg {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The walls a camera at `from` looks through to `to` (plan mm, scene x/z): drawn cut down while it stands there. */
export function wallsBetween(from: [number, number, number], to: [number, number, number], walls: Seg[], except: string): string[] {
  const a = { x: from[0], y: from[2] }, b = { x: to[0], y: to[2] };
  const side = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return walls
    .filter((w) => {
      if (w.id === except) return false;
      const c = { x: w.x1, y: w.y1 }, d = { x: w.x2, y: w.y2 };
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    })
    .map((w) => w.id);
}
