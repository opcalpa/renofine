/**
 * Walls the drawing shows with a single line.
 *
 * The detector finds walls as PAIRS of parallel faces. An architect draws some
 * walls with one line only: an outer wall against the stairwell, a shaft, a
 * thin partition. The flood fill still stops at that line, so the room comes
 * out right, but no wall is made and the planner shows an open side.
 *
 * Every stretch of a room's outline that no wall, opening or fixture covers
 * becomes a thin wall just outside the floor. Corners are left to the weld
 * step that runs after this one.
 *
 * Where a wall the detector did find stands a little way outside the floor
 * (a facade whose outer band is drawn as glazing lines, so only part of it
 * was paired), that wall grows to the floor's edge instead: a second thin
 * wall in front of it would stand across the balcony door (rev E, 2026-10-15).
 *
 * Where the far side of that line is wall body (a thick corner the detector
 * could not pair, see DetectResult.bodies), the wall reaches across the body
 * instead, so the walls on either side of the corner can weld to it.
 *
 * Pure, millimetres in and out.
 */

import type { Point } from './rooms.ts';
import type { Fixture } from './fixtureShapes.ts';
import { simplifyRing } from './simplifyRing.ts';

interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
}

/** Thickness given to a wall drawn as a single line. */
export const OUTLINE_WALL_MM = 100;
/** Raster outlines step along slanted walls; flatten steps this small. */
const SIMPLIFY_MM = 60;
/** Shorter uncovered stretches are drawing slop, not a missing wall. */
const MIN_RUN_MM = 400;
const SAMPLE_MM = 100;
const SQUARE_SIN = Math.sin((5 * Math.PI) / 180);
/** How far outside the floor a wall face may lie and still count as covering it. */
const COVER_SLOP_MM = 120;

/** A found wall this far outside the floor grows to meet it rather than get a thin wall in front. */
const GROW_MM = 250;
const PARALLEL_COS = Math.cos((3 * Math.PI) / 180);

/** Distance from p to a wall's band edge, negative inside the band; Infinity off its length. */
function bandDistance(p: Point, w: Seg): number {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const L = Math.hypot(dx, dy) || 1;
  const t = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L;
  if (t < -w.thicknessMm / 2 || t > L + w.thicknessMm / 2) return Infinity;
  return Math.abs((p.x - w.x1) * dy - (p.y - w.y1) * dx) / L - w.thicknessMm / 2;
}

function insidePoly(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Body cells stop short of the lines around them; a face line is this thick. */
const FACE_MM = 40;
const MAX_BODY_MM = 1000;

/**
 * How far wall body reaches outward from the run [s, e] along an outline edge,
 * 0 when the far side of the line is no body. Measured to the body's farthest
 * corner, not along a ray: wall strips cut notches into a body's outline.
 */
function bodyDepth(a: Point, u: Point, n: Point, s: number, e: number, bodies: Point[][]): number {
  const mid = (s + e) / 2;
  const probe = { x: a.x + u.x * mid + n.x * FACE_MM * 1.5, y: a.y + u.y * mid + n.y * FACE_MM * 1.5 };
  let depth = 0;
  for (const body of bodies) {
    if (!insidePoly(probe, body)) continue;
    for (const v of body) {
      const t = (v.x - a.x) * u.x + (v.y - a.y) * u.y;
      if (t < s - FACE_MM || t > e + FACE_MM) continue;
      depth = Math.max(depth, (v.x - a.x) * n.x + (v.y - a.y) * n.y);
    }
  }
  return Math.min(depth, MAX_BODY_MM);
}

/**
 * Grow each wall that runs parallel just outside this edge (face ≤ GROW_MM
 * from the floor, nothing but empty drawing between) so its face lies on it.
 */
function growToEdge(walls: Seg[], a: Point, u: Point, n: Point, L: number, rooms: Point[][]): void {
  for (const w of walls) {
    const wl = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
    const wu = { x: (w.x2 - w.x1) / wl, y: (w.y2 - w.y1) / wl };
    if (Math.abs(wu.x * u.x + wu.y * u.y) < PARALLEL_COS) continue;
    // The wall must lie along the edge for at least half its own length.
    const t1 = (w.x1 - a.x) * u.x + (w.y1 - a.y) * u.y, t2 = (w.x2 - a.x) * u.x + (w.y2 - a.y) * u.y;
    const lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(L, Math.max(t1, t2));
    if (hi - lo < Math.min(wl, L) / 2) continue;
    // Its near face, measured outward from the floor's edge.
    const off = ((w.x1 + w.x2) / 2 - a.x) * n.x + ((w.y1 + w.y2) / 2 - a.y) * n.y;
    const gap = off - w.thicknessMm / 2;
    if (gap <= COVER_SLOP_MM - 30 || gap > GROW_MM) continue;
    const mid = (lo + hi) / 2;
    const between = { x: a.x + u.x * mid + n.x * (gap / 2), y: a.y + u.y * mid + n.y * (gap / 2) };
    if (rooms.some((r) => insidePoly(between, r))) continue;
    w.thicknessMm += gap;
    w.x1 -= (n.x * gap) / 2; w.y1 -= (n.y * gap) / 2;
    w.x2 -= (n.x * gap) / 2; w.y2 -= (n.y * gap) / 2;
  }
}

/**
 * A cabinet run stands where the floor's outline stops: its front is no wall.
 * Sanitary ware (rounded corners: a wall-hung toilet) hangs ON a wall — the
 * outline behind it is that wall, so it covers nothing.
 */
function nearFixture(p: Point, fixtures: Fixture[]): boolean {
  // A picture's rooms run under their furniture to the wall (hollowWalls.ts): its edge there is the wall, not a front.
  return fixtures.some((f) => !f.rounded && !f.picture && Math.abs(p.x - f.x) <= f.w / 2 + COVER_SLOP_MM && Math.abs(p.y - f.y) <= f.h / 2 + COVER_SLOP_MM);
}

/**
 * `drawn`, when given, says whether the drawing has a line at a point just
 * outside a room's floor. A read picture grows rooms that meet in open floor
 * (a kitchen open to the hall): only a stretch the drawing actually draws
 * becomes a wall; the rest stays a room boundary without one. It is asked with
 * the side's direction, so it can tell a line along the side from text beside it.
 */
export function outlineWalls(walls: Seg[], rooms: Point[][], fixtures: Fixture[], bodies: Point[][] = [], drawn?: (p: Point, along?: Point) => boolean): Seg[] {
  const added: Seg[] = [];
  for (const raw of rooms) {
    const poly = simplifyRing(raw, SIMPLIFY_MM);
    if (poly.length < 3) continue;
    // Outward normal: the outline's winding decides which side is floor.
    let signed = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      signed += p.x * q.y - q.x * p.y;
    }
    const out = signed > 0 ? -1 : 1;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < MIN_RUN_MM) continue;
      let u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      // Raster outlines lean a little where they step; a near-square edge is square.
      if (Math.abs(u.y) < SQUARE_SIN) u = { x: Math.sign(u.x), y: 0 };
      else if (Math.abs(u.x) < SQUARE_SIN) u = { x: 0, y: Math.sign(u.y) };
      const n = { x: -u.y * out, y: u.x * out };
      growToEdge(walls, a, u, n, L, rooms);
      // Probe just outside the floor: a wall there covers this stretch.
      const covered = (t: number) => {
        const p = { x: a.x + u.x * t + n.x * 30, y: a.y + u.y * t + n.y * 30 };
        return walls.some((w) => bandDistance(p, w) <= COVER_SLOP_MM) ||
          added.some((w) => bandDistance(p, w) <= COVER_SLOP_MM) ||
          nearFixture(p, fixtures) ||
          (drawn !== undefined && !drawn(p, u));
      };
      let runStart: number | null = null;
      const flush = (end: number) => {
        if (runStart === null) return;
        // A run that reaches a corner goes all the way into it.
        const s = runStart <= SAMPLE_MM * 1.5 ? 0 : runStart;
        const e = end >= L - SAMPLE_MM * 1.5 ? L : end;
        runStart = null;
        if (e - s < MIN_RUN_MM) return;
        const thickness = Math.max(OUTLINE_WALL_MM, bodyDepth(a, u, n, s, e, bodies));
        const off = thickness / 2;
        added.push({
          x1: a.x + u.x * s + n.x * off, y1: a.y + u.y * s + n.y * off,
          x2: a.x + u.x * e + n.x * off, y2: a.y + u.y * e + n.y * off,
          thicknessMm: thickness,
        });
      };
      for (let t = SAMPLE_MM / 2; t < L; t += SAMPLE_MM) {
        if (covered(t)) flush(t - SAMPLE_MM / 2);
        else if (runStart === null) runStart = t - SAMPLE_MM / 2;
      }
      flush(L);
    }
  }
  return added;
}
