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
const SQUARE_SIN = Math.sin((4 * Math.PI) / 180);
/** How far outside the floor a wall face may lie and still count as covering it. */
const COVER_SLOP_MM = 120;

/** Distance from p to a wall's band edge, negative inside the band; Infinity off its length. */
function bandDistance(p: Point, w: Seg): number {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const L = Math.hypot(dx, dy) || 1;
  const t = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L;
  if (t < -w.thicknessMm / 2 || t > L + w.thicknessMm / 2) return Infinity;
  return Math.abs((p.x - w.x1) * dy - (p.y - w.y1) * dx) / L - w.thicknessMm / 2;
}

function nearFixture(p: Point, fixtures: Fixture[]): boolean {
  return fixtures.some((f) => Math.abs(p.x - f.x) <= f.w / 2 + COVER_SLOP_MM && Math.abs(p.y - f.y) <= f.h / 2 + COVER_SLOP_MM);
}

export function outlineWalls(walls: Seg[], rooms: Point[][], fixtures: Fixture[]): Seg[] {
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
      // Probe just outside the floor: a wall there covers this stretch.
      const covered = (t: number) => {
        const p = { x: a.x + u.x * t + n.x * 30, y: a.y + u.y * t + n.y * 30 };
        return walls.some((w) => bandDistance(p, w) <= COVER_SLOP_MM) ||
          added.some((w) => bandDistance(p, w) <= COVER_SLOP_MM) ||
          nearFixture(p, fixtures);
      };
      let runStart: number | null = null;
      const flush = (end: number) => {
        if (runStart === null) return;
        // A run that reaches a corner goes all the way into it.
        const s = runStart <= SAMPLE_MM * 1.5 ? 0 : runStart;
        const e = end >= L - SAMPLE_MM * 1.5 ? L : end;
        runStart = null;
        if (e - s < MIN_RUN_MM) return;
        const off = OUTLINE_WALL_MM / 2;
        added.push({
          x1: a.x + u.x * s + n.x * off, y1: a.y + u.y * s + n.y * off,
          x2: a.x + u.x * e + n.x * off, y2: a.y + u.y * e + n.y * off,
          thicknessMm: OUTLINE_WALL_MM,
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
