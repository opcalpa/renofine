/**
 * Flytta en vägg med ett grepp (dom 3 dec § 1.5): a wall moves across itself, in steps of 50, and the room's inner
 * measure on each side stands beside it. Pure: walls in, the gaps and the move out. Units are the walls' own
 * (scene mm in 3D); `unitsPerMm` turns a thickness in mm into them.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';

/** A wall moves across itself in steps of this, mm. */
export const WALL_SHIFT_STEP_MM = 50;
/** Directions closer than this (sine of the angle) are parallel. */
const PARALLEL = 0.02;

export type Side = 1 | -1;
export interface Gap {
  /** +1 is the wall's left-hand normal (front), -1 the other side. */
  side: Side;
  /** Face to face, the room's inner measure there, mm. */
  mm: number;
  otherId: string;
}

const lineOf = (w: FloorMapShape) => {
  const c = w.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number' || typeof c.x2 !== 'number') return null;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  return L ? { c, L, u: { x: (c.x2 - c.x1) / L, y: (c.y2 - c.y1) / L } } : null;
};

/** The wall's normal, +1 side: the direction the arrows point and a positive move goes. */
export function wallNormal(wall: FloorMapShape): { x: number; y: number } | null {
  const l = lineOf(wall);
  return l ? { x: -l.u.y, y: l.u.x } : null;
}

/** On each side, the nearest parallel wall that stands across from this one: the room's inner measure there. */
export function wallGaps(wall: FloorMapShape, walls: FloorMapShape[], unitsPerMm = 1): Gap[] {
  const a = lineOf(wall);
  const n = wallNormal(wall);
  if (!a || !n) return [];
  const half = ((wall.thicknessMM ?? 150) / 2) * unitsPerMm;
  const best: Partial<Record<Side, Gap>> = {};
  for (const w of walls) {
    if (w.id === wall.id) continue;
    const b = lineOf(w);
    if (!b || Math.abs(a.u.x * b.u.y - a.u.y * b.u.x) > PARALLEL) continue;
    // Standing across from it: the two overlap along the wall.
    const t1 = (b.c.x1 - a.c.x1) * a.u.x + (b.c.y1 - a.c.y1) * a.u.y;
    const t2 = (b.c.x2 - a.c.x1) * a.u.x + (b.c.y2 - a.c.y1) * a.u.y;
    if (Math.min(Math.max(t1, t2), a.L) - Math.max(Math.min(t1, t2), 0) <= 0) continue;
    const offset = (b.c.x1 - a.c.x1) * n.x + (b.c.y1 - a.c.y1) * n.y;
    const face = (Math.abs(offset) - half - ((w.thicknessMM ?? 150) / 2) * unitsPerMm) / unitsPerMm;
    if (face <= 0) continue;
    const side: Side = offset > 0 ? 1 : -1;
    if (!best[side] || face < best[side]!.mm) best[side] = { side, mm: Math.round(face), otherId: w.id };
  }
  return [best[1], best[-1]].filter((g): g is Gap => !!g);
}

/** How far, mm along the normal, the wall moves so the room's inner measure on that side becomes `typedMM`. */
export function shiftForGap(gap: Gap, typedMM: number): number {
  return gap.side * (gap.mm - typedMM);
}

/** A drag across the wall, in its own units along the normal, as whole steps of 50 mm. */
export function shiftSteps(alongNormal: number, unitsPerMm = 1): number {
  return Math.round(alongNormal / unitsPerMm / WALL_SHIFT_STEP_MM) * WALL_SHIFT_STEP_MM;
}
