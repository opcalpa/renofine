/**
 * A stair in the wall view (BACKLOG library-stairs-and-recurring-objects-2026-10-19, beslut A):
 * seen from the side, as it usually is when it runs along a wall, it is its sawtooth, the same
 * steps the plan counts (stairRules.ts) with the stair's underside below them; seen from the
 * front or the back it is its risers. A spiral, an L and a U are their risers from every side.
 *
 * Pure: no DOM, no React. View-local mm, origin top-left, y down; `h` is the storey.
 */

import { stairElevation, stairRisers, type StairSpec } from '../objectLibrary/grammar/stairRules';
import type { Prim } from '../objectLibrary/grammar/types';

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

/** What the wall view draws for a stair: the sawtooth from the side, the risers otherwise. */
export function stairViewPrims(spec: StairSpec, size: { w: number; h: number }, view: { faceOn: boolean; climbsRight: boolean }): Prim[] {
  if (spec.form === 'straight' && !view.faceOn) return stairProfile(size, view.climbsRight);
  return stairElevation({ w: size.w, d: size.h });
}
