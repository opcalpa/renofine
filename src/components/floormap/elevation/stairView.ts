/**
 * A stair in the wall view (BACKLOG library-stairs-and-recurring-objects-2026-10-19, beslut A):
 * seen from the side, as it usually is when it runs along a wall, it is its sawtooth, the same
 * steps the plan counts (stairRules.ts) with the stair's underside below them; seen from the
 * front or the back it is its risers. A spiral is its post with the treads winding up round it,
 * from every side; an L and a U are their risers.
 *
 * Pure: no DOM, no React. View-local mm, origin top-left, y down; `h` is the storey.
 */

import { stairElevation, stairRisers, type StairSpec } from '../objectLibrary/grammar/stairRules';
import type { Prim } from '../objectLibrary/grammar/types';

/** As in stairRules.ts: the spiral's post, Ø, and how far round its treads sweep. */
const SPIRAL_POST_MM = 150;
const SPIRAL_SWEEP = (330 * Math.PI) / 180;
/** The flight's thickness under the treads, measured square to its pitch. */
const FLIGHT_THICKNESS_MM = 180;

/** The side of a straight stair: `risers` steps from the floor to the storey, climbing right or left. */
export function stairProfile({ w, h }: { w: number; h: number }, climbsRight: boolean): Prim[] {
  const n = stairRisers(h);
  const going = w / n, rise = h / n;
  const pts: { x: number; y: number }[] = [{ x: 0, y: h }];
  for (let i = 0; i < n; i++) {
    pts.push({ x: i * going, y: h - (i + 1) * rise }, { x: (i + 1) * going, y: h - (i + 1) * rise });
  }
  // The underside runs parallel to the pitch, from under the top step down to the floor.
  const drop = Math.min(h * 0.5, (FLIGHT_THICKNESS_MM * Math.hypot(w, h)) / w);
  pts.push({ x: w, y: drop }, { x: Math.min(w, (drop * w) / h), y: h });
  const xs = (x: number) => (climbsRight ? x : w - x);
  return [{ t: 'poly', pts: pts.flatMap((p) => [xs(p.x), p.y]), closed: true, line: 'outline', fill: 'paper' }];
}

/** A spiral from the side: the post floor to storey, each tread a thin slab at its level, as wide as its wedge looks. */
export function spiralSide({ w, h }: { w: number; h: number }): Prim[] {
  const risers = stairRisers(h);
  const n = Math.max(2, risers - 1);
  const rise = h / risers;
  const thin = Math.min(60, rise * 0.4);
  const cx = w / 2, R = w / 2, r = SPIRAL_POST_MM / 2;
  const step = SPIRAL_SWEEP / n;
  const out: Prim[] = [];
  for (let i = 0; i < n; i++) {
    // The same wedges the plan draws (stairRules.ts), seen square on: their x extent.
    const xs = [0, 0.25, 0.5, 0.75, 1].flatMap((k) => {
      const a = -(i + k) * step;
      return [cx + r * Math.sin(a), cx + R * Math.sin(a)];
    });
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    out.push({ t: 'rect', x: x0, y: h - (i + 1) * rise, w: Math.max(1, x1 - x0), h: thin, line: 'hair', fill: 'paper' });
  }
  out.push({ t: 'rect', x: cx - r, y: 0, w: 2 * r, h, line: 'outline', fill: 'paper' });
  return out;
}

/** What the wall view draws for a stair: the sawtooth from the side, the risers otherwise. */
export function stairViewPrims(spec: StairSpec, size: { w: number; h: number }, view: { faceOn: boolean; climbsRight: boolean }): Prim[] {
  if (spec.form === 'straight' && !view.faceOn) return stairProfile(size, view.climbsRight);
  if (spec.form === 'spiral') return spiralSide(size);
  return stairElevation({ w: size.w, d: size.h });
}
