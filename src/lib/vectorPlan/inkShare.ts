/**
 * How much of each wall the drawing actually draws (BACKLOG import-questions-on-canvas, B):
 * the share of its length that has ink along it, an opening in it, or another wall
 * across it. A wall the reader read is near 1; one it made up to close a loop
 * (a gap bridged, a room side with no line) is low. What only the drawing can
 * settle is asked about where this share is low, never where it is high.
 *
 * Pure, millimetres in and out. Runs in Node (type stripping) and the browser.
 */

import type { Point } from './rooms.ts';

type Seg = { x1: number; y1: number; x2: number; y2: number };
type Wall = Seg & { thicknessMm: number };

/** Ink this far off a wall's face still draws it, mm (a single line drawn on the centreline, a face a hand off). */
const SLOP_MM = 60;
/** Ink this close to parallel draws the wall (cos 5°). */
const PARALLEL_COS = Math.cos((5 * Math.PI) / 180);
/** Probe spacing along a wall, mm. */
const STEP_MM = 100;

const length = (s: Seg) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

/** Merge [a, b] intervals and sum their length inside [0, max]. */
function covered(spans: [number, number][], max: number): number {
  const sorted = spans.map(([a, b]) => [Math.max(0, Math.min(a, b)), Math.min(max, Math.max(a, b))] as const).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let sum = 0, end = -Infinity;
  for (const [a, b] of sorted) {
    if (b <= end) continue;
    sum += b - Math.max(a, end);
    end = b;
  }
  return sum;
}

/**
 * One share per wall, 0–1. `ink` is everything the drawing draws that a wall can stand on (wall strips'
 * centre lines, single lines, door, passage and window lines); `drawn`, when given (a picture), is asked
 * for ink near points along the wall as well.
 */
export function inkShares(walls: Wall[], ink: Seg[], drawn?: (p: Point, along?: Point) => boolean): number[] {
  return walls.map((w, wi) => {
    const L = length(w);
    if (L === 0) return 1;
    const u = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L };
    const n = { x: -u.y, y: u.x };
    const reach = w.thicknessMm / 2 + SLOP_MM;
    const spans: [number, number][] = [];
    const along = (p: Point) => (p.x - w.x1) * u.x + (p.y - w.y1) * u.y;
    const across = (p: Point) => Math.abs((p.x - w.x1) * n.x + (p.y - w.y1) * n.y);
    for (const s of ink) {
      const sl = length(s);
      if (sl === 0) continue;
      if (Math.abs(((s.x2 - s.x1) * u.x + (s.y2 - s.y1) * u.y) / sl) < PARALLEL_COS) continue;
      const a = { x: s.x1, y: s.y1 }, b = { x: s.x2, y: s.y2 };
      if (across(a) <= reach && across(b) <= reach) spans.push([along(a), along(b)]);
    }
    // Another wall meeting or crossing this one covers its own thickness of it.
    walls.forEach((o, oi) => {
      if (oi === wi) return;
      for (const p of [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }]) {
        if (across(p) > reach) continue;
        const t = along(p);
        if (t >= -o.thicknessMm && t <= L + o.thicknessMm) spans.push([t - o.thicknessMm / 2, t + o.thicknessMm / 2]);
      }
    });
    if (drawn) {
      for (let t = STEP_MM / 2; t < L; t += STEP_MM) {
        const p = { x: w.x1 + u.x * t, y: w.y1 + u.y * t };
        if (drawn(p)) spans.push([t - STEP_MM / 2, t + STEP_MM / 2]);
      }
    }
    return Math.min(1, covered(spans, L) / L);
  });
}
