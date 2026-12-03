/**
 * Where a wall drawn in 3D starts and ends (beslut 3 dec): on a wall's end or face when near one, else the 50 mm grid;
 * along or square to the nearest wall; the length in 50 mm steps or typed. Scene mm, x and z on the floor.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';

/** Lengths and the free start step by this, mm. */
export const WALL_DRAW_STEP_MM = 50;
/** A start this close to a wall's face or end lands on it, mm. */
const CATCH_MM = 300;

export type P = { x: number; z: number };
export interface Start { at: P; dirs: P[] }

/** Each wall as a centre line in scene mm, with its unit direction and half thickness. */
export function wallLines(walls: FloorMapShape[]) {
  return walls.flatMap((w) => {
    const c = w.coordinates as LineCoordinates;
    if (typeof c?.x1 !== 'number') return [];
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (!len) return [];
    return [{ a: { x: c.x1, z: c.y1 }, b: { x: c.x2, z: c.y2 }, u: { x: (c.x2 - c.x1) / len, z: (c.y2 - c.y1) / len }, len, half: (w.thicknessMM ?? 150) / 2 }];
  });
}

const snap = (v: number) => Math.round(v / WALL_DRAW_STEP_MM) * WALL_DRAW_STEP_MM;
const square = (u: P): P => ({ x: -u.z, z: u.x });

/** Where a wall starts for a pointer on the floor: a wall's end, its face, or the grid; and the directions it may take. */
export function startAt(p: P, walls: ReturnType<typeof wallLines>): Start {
  let best: { d: number; at: P; u: P } | null = null;
  for (const l of walls) {
    for (const end of [l.a, l.b]) {
      const d = Math.hypot(p.x - end.x, p.z - end.z);
      if (d < CATCH_MM && (!best || d < best.d)) best = { d, at: end, u: l.u };
    }
    const t = (p.x - l.a.x) * l.u.x + (p.z - l.a.z) * l.u.z;
    if (t < 0 || t > l.len) continue;
    const n = square(l.u);
    const off = (p.x - l.a.x) * n.x + (p.z - l.a.z) * n.z;
    const d = Math.abs(Math.abs(off) - l.half);
    if (d < CATCH_MM && (!best || d < best.d)) {
      const side = off >= 0 ? 1 : -1;
      // On the face, at a whole 50 mm along the wall.
      const along = snap(t);
      best = { d, at: { x: l.a.x + l.u.x * along + n.x * l.half * side, z: l.a.z + l.u.z * along + n.z * l.half * side }, u: l.u };
    }
  }
  if (best) return { at: best.at, dirs: [best.u, square(best.u)] };
  // Free on the floor: the grid, and the directions of the nearest wall (the home's), else the scene's axes.
  let near: { d: number; u: P } | null = null;
  for (const l of walls) {
    const t = Math.max(0, Math.min(l.len, (p.x - l.a.x) * l.u.x + (p.z - l.a.z) * l.u.z));
    const d = Math.hypot(p.x - (l.a.x + l.u.x * t), p.z - (l.a.z + l.u.z * t));
    if (!near || d < near.d) near = { d, u: l.u };
  }
  const u = near?.u ?? { x: 1, z: 0 };
  return { at: { x: snap(p.x), z: snap(p.z) }, dirs: [u, square(u)] };
}

/** The end of a wall from `start` towards the pointer: along the locked direction that fits best, 50 mm steps. */
export function endAt(start: Start, p: P, typedMM: number | null): { end: P; length: number } {
  const v = { x: p.x - start.at.x, z: p.z - start.at.z };
  let dir = start.dirs[0];
  let along = v.x * dir.x + v.z * dir.z;
  for (const d of start.dirs) {
    const a = v.x * d.x + v.z * d.z;
    if (Math.abs(a) > Math.abs(along)) {
      dir = d;
      along = a;
    }
  }
  const sign = along >= 0 ? 1 : -1;
  const length = typedMM ?? Math.abs(snap(along));
  return { end: { x: start.at.x + dir.x * length * sign, z: start.at.z + dir.z * length * sign }, length };
}

