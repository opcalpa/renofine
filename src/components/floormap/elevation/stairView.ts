/**
 * A stair in the wall view (BACKLOG library-stairs-and-recurring-objects-2026-10-19, beslut A):
 * seen from the side, as it usually is when it runs along a wall, it is its sawtooth, the same
 * steps the plan counts (stairRules.ts) with the stair's underside below them; seen from the
 * front or the back it is its risers. A spiral is its post with the treads winding up round it,
 * from every side; an L and a U are their risers.
 *
 * Pure: no DOM, no React. View-local mm, origin top-left, y down; `h` is the storey.
 */

import { stairElevation, stairRisers, stairSolids, type StairSpec } from '../objectLibrary/grammar/stairRules';
import type { Prim } from '../objectLibrary/grammar/types';

/** As in stairRules.ts: the spiral's post, Ø, and how far round its treads sweep. */
const SPIRAL_POST_MM = 150;
const SPIRAL_SWEEP = (330 * Math.PI) / 180;
/** The flight's thickness under the treads, measured square to its pitch. */
const FLIGHT_THICKNESS_MM = 180;

/** The side of a straight stair: `risers` steps from the floor to the storey, climbing right or left. */
export function stairProfile({ w, h }: { w: number; h: number }, climbsRight: boolean): Prim[] {
  // Seen from the side, the view's width is the run: the same steps the plan counts from it.
  const n = stairRisers(h, w);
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

/**
 * How the stair's own axes lie in the view: `along` is how far one mm along the stair's x (and
 * y, toward its front) moves right in the view; `toward` how far it comes toward the viewer.
 */
export interface StairAxes {
  along: { x: number; y: number };
  toward: { x: number; y: number };
}

/**
 * An L or a U seen in the wall view: its steps (stairSolids, the same blocks 3D builds) projected
 * on the wall, far ones first so the near ones cover them. The flight that runs along the wall
 * shows its sawtooth; the one that comes at you shows its risers, each step's top edge over the
 * one behind it. The silhouette on top in the outline weight.
 */
export function stairProjected(spec: StairSpec, plan: { w: number; d: number }, storeyMM: number, turn: 'left' | 'right' | undefined, axes: StairAxes): Prim[] {
  const solids = stairSolids(spec, plan, storeyMM, turn);
  const along = (p: { x: number; y: number }) => (p.x - plan.w / 2) * axes.along.x + (p.y - plan.d / 2) * axes.along.y;
  const near = (p: { x: number; y: number }) => (p.x - plan.w / 2) * axes.toward.x + (p.y - plan.d / 2) * axes.toward.y;
  const boxes = solids.map((s) => {
    const xs = s.pts.map(along), zs = s.pts.map(near);
    return { x0: Math.min(...xs), x1: Math.max(...xs), near: Math.max(...zs), bottom: s.bottom, top: s.top };
  });
  const left = Math.min(...boxes.map((b) => b.x0));
  const out: Prim[] = [];
  for (const b of [...boxes].sort((a, c) => a.near - c.near)) {
    out.push({ t: 'rect', x: b.x0 - left, y: storeyMM - b.top, w: b.x1 - b.x0, h: b.top - b.bottom, line: 'hair', fill: 'paper' });
  }
  // The skyline: between each pair of edges, the highest step over it. Open below: under the
  // flight there is room, not stair.
  const xs = [...new Set(boxes.flatMap((b) => [b.x0, b.x1]))].sort((a, c) => a - c);
  const pts: number[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const mid = (xs[i] + xs[i + 1]) / 2;
    const top = Math.max(0, ...boxes.filter((b) => b.x0 <= mid && b.x1 >= mid).map((b) => b.top));
    pts.push(xs[i] - left, storeyMM - top, xs[i + 1] - left, storeyMM - top);
  }
  // First (what a tiny one keeps), and again on top so the steps' paper never covers it.
  out.unshift({ t: 'poly', pts, line: 'outline' });
  out.push({ t: 'poly', pts, line: 'outline' });
  return out;
}

/** What the wall view draws for a stair: the sawtooth from the side, the risers otherwise; an L or U as its steps projected. */
export function stairViewPrims(
  spec: StairSpec,
  size: { w: number; h: number },
  view: { faceOn: boolean; climbsRight: boolean; axes?: StairAxes; plan?: { w: number; d: number }; turn?: 'left' | 'right' }
): Prim[] {
  if (spec.form === 'straight' && !view.faceOn) return stairProfile(size, view.climbsRight);
  if (spec.form === 'spiral') return spiralSide(size);
  if ((spec.form === 'l' || spec.form === 'u') && view.axes && view.plan) return stairProjected(spec, view.plan, size.h, view.turn, view.axes);
  return stairElevation({ w: size.w, d: size.h }, spec.form === 'straight' ? view.plan?.d : undefined);
}

/** What of a stair rises past the ceiling: the same lines dashed and unfilled, as hidden lines are drawn. */
export function aboveCeiling(prims: Prim[]): Prim[] {
  return prims.map((p) => ('line' in p ? { ...p, line: 'hidden' as const, fill: undefined } : p));
}
