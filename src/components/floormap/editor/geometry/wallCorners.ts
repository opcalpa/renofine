/**
 * Rounded wall corners (BACKLOG rounded-corners-on-polygons, step 2): where
 * exactly two walls meet in a corner, the corner may be a round bend instead
 * of a sharp one, as in the funkis flat. The radius is stored on both walls'
 * ends (`metadata.cornerRadiiMM: { start?, end? }`, no migration) and measured
 * on the INSIDE of the bend, the face you stand at — as every other length on
 * the plan is a face, never a centre line.
 *
 * The walls' faces and the room's floor are concentric arcs round one centre,
 * so the floor ends exactly where the wall's face does. Pure.
 */

import type { FloorMapShape } from '../../types';

export interface Pt {
  x: number;
  y: number;
}

export type WallEnd = 'start' | 'end';

/** Segments per quarter circle: a wall's bend is seen big (a 500 mm bend showed facets at 8). */
export const WALL_SEGMENTS_PER_QUARTER = 16;

/** The radius (mm, inside of the bend) set on one end of a wall; 0 = sharp. */
export function wallCornerRadiusMM(wall: FloorMapShape | undefined, end: WallEnd): number {
  const raw = wall?.metadata?.cornerRadiiMM as { start?: unknown; end?: unknown } | undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0;
  const r = raw[end];
  return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : 0;
}

/** The wall's metadata with one end's radius set (0 removes it). */
export function withCornerRadius(wall: FloorMapShape, end: WallEnd, mm: number): FloorMapShape['metadata'] {
  const raw = (wall.metadata?.cornerRadiiMM ?? {}) as { start?: number; end?: number };
  const next: { start?: number; end?: number } = { ...(typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) };
  if (mm > 0) next[end] = Math.round(mm);
  else delete next[end];
  const rest = { ...(wall.metadata ?? {}) };
  delete rest.cornerRadiiMM;
  return next.start || next.end ? { ...rest, cornerRadiiMM: next } : rest;
}

/** One rounded corner: the centre line's arc and what each wall needs to draw its half. */
export interface Fillet {
  /** Where the two centre lines meet. */
  at: Pt;
  centre: Pt;
  /** The centre line's radius (world units), after shrinking to fit the walls. */
  radius: number;
  /** Interior angle between the two walls (radians, 0 … π). */
  angle: number;
  /** Unit vector from the corner into the bend (towards the centre). */
  bisector: Pt;
}

/**
 * The arc where two walls meet at `at`, leaving along `u1` and `u2` (unit,
 * away from the corner). `insideRadius` is the inside face's radius; `half` the
 * walls' half thicknesses; `reach1/2` how much of each wall the bend may use.
 * Null when the walls run straight on or fold back on each other.
 */
export function filletAt(
  at: Pt,
  u1: Pt,
  u2: Pt,
  insideRadius: number,
  half: [number, number],
  reach: [number, number],
): Fillet | null {
  if (insideRadius <= 0) return null;
  const cos = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y));
  const angle = Math.acos(cos);
  if (angle < 0.05 || Math.PI - angle < 0.05) return null;
  const hw = (half[0] + half[1]) / 2;
  let radius = insideRadius + hw;
  const tan = Math.tan(angle / 2);
  const maxTangent = Math.min(reach[0], reach[1]);
  if (radius / tan > maxTangent) radius = maxTangent * tan;
  if (radius <= hw) return null;
  const bx = u1.x + u2.x, by = u1.y + u2.y;
  const bl = Math.hypot(bx, by) || 1;
  const bisector = { x: bx / bl, y: by / bl };
  const d = radius / Math.sin(angle / 2);
  return { at, centre: { x: at.x + bisector.x * d, y: at.y + bisector.y * d }, radius, angle, bisector };
}

/**
 * One wall's half of the bend on one of its faces: from the seam (the arc's
 * middle, where the two walls' bodies meet) to where the face goes straight.
 * `u` is the wall's direction away from the corner, `offset` the face's signed
 * distance from the centre line along the wall's left normal (-u.y, u.x).
 * Null when that face is too far inside the bend to be round (it stays sharp).
 */
export function faceArc(f: Fillet, u: Pt, offset: number): Pt[] | null {
  const n = { x: -u.y, y: u.x };
  // The face towards the centre is the inside of the bend: its radius is smaller.
  const towardCentre = n.x * f.bisector.x + n.y * f.bisector.y > 0;
  const rho = towardCentre === offset > 0 ? f.radius - Math.abs(offset) : f.radius + Math.abs(offset);
  if (rho <= 1e-6) return null;
  const tangent = f.radius / Math.tan(f.angle / 2);
  const t = { x: f.at.x + u.x * tangent - f.centre.x, y: f.at.y + u.y * tangent - f.centre.y };
  const a1 = Math.atan2(t.y, t.x);
  const am = Math.atan2(-f.bisector.y, -f.bisector.x);
  let sweep = a1 - am;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  const steps = Math.max(1, Math.ceil((Math.abs(sweep) / (Math.PI / 2)) * WALL_SEGMENTS_PER_QUARTER));
  const out: Pt[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = am + (sweep * k) / steps;
    out.push({ x: f.centre.x + Math.cos(a) * rho, y: f.centre.y + Math.sin(a) * rho });
  }
  return out;
}

/**
 * The radius a room's floor gets at a rounded corner: the centre line's radius
 * less the half thickness where the room lies inside the bend (a convex room
 * corner), plus it where the room wraps round the outside of it.
 */
export function floorRadius(f: Fillet, convex: boolean, half: number): number {
  return Math.max(0, convex ? f.radius - half : f.radius + half);
}
