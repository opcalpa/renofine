/**
 * Heating: the panel radiator and the site-built cover in front of it, the
 * hot-water heater, and a sauna's stove and benches. Same contract as
 * `rules.ts` — first prim is the silhouette.
 */

import { box, seg } from './prims';
import type { GrammarDims, GrammarSpec, Prim } from './types';

export type HeatSpec = Extract<GrammarSpec, { kind: 'radiator' | 'radiatorCover' | 'waterHeater' | 'saunaHeater' | 'saunaBench' }>;
const HEAT_KINDS: ReadonlySet<string> = new Set(['radiator', 'radiatorCover', 'waterHeater', 'saunaHeater', 'saunaBench']);
export const isHeatSpec = (spec: GrammarSpec): spec is HeatSpec => HEAT_KINDS.has(spec.kind);

/** A sauna bench's slats, along its length: one per ~95 mm. */
const BENCH_SLAT_MM = 95;

/** Vertical profiles on a panel radiator's face: one per ~50 mm. */
export const profilesFor = (w: number) => Math.max(4, Math.round(w / 50));
/** Slats in a cover's front: one per ~40 mm. */
export const slatsFor = (w: number) => Math.max(4, Math.round(w / 40));

export function heatPlan(spec: HeatSpec, { w, d }: GrammarDims): Prim[] {
  if (spec.kind === 'waterHeater') {
    // The round tank in its square, its code in the middle.
    const r = Math.min(w, d) / 2;
    return [{ t: 'circle', x: w / 2, y: d / 2, r, line: 'outline', fill: 'tone' }, { t: 'code', x: w / 2, y: d / 2, code: 'waterHeater' }];
  }
  if (spec.kind === 'saunaHeater') {
    // The rail round the stove, the stones a few circles in the basket.
    const m = Math.min(40, w * 0.1, d * 0.1);
    const out: Prim[] = [box(w, d), { t: 'rect', x: m, y: m, w: w - 2 * m, h: d - 2 * m, line: 'hair', fill: 'paper' }];
    // Stones, not burners: many small and uneven, packed in the basket.
    const r = Math.min(w, d) * 0.045;
    const stones = [[0.25, 0.27, 1], [0.42, 0.24, 0.8], [0.6, 0.3, 1.1], [0.76, 0.25, 0.85], [0.3, 0.47, 0.9], [0.5, 0.5, 1.15], [0.7, 0.48, 0.9], [0.24, 0.7, 1.05], [0.44, 0.73, 0.85], [0.62, 0.7, 1], [0.78, 0.72, 0.8]];
    for (const [fx, fy, k] of stones) out.push({ t: 'circle', x: w * fx, y: d * fy, r: r * k, line: 'hair' });
    return out;
  }
  if (spec.kind === 'saunaBench') {
    // Two levels: the upper at the back, the step in front of it, slats along both.
    const step = d * BENCH_STEP_DEPTH;
    const out: Prim[] = [box(w, d), seg(0, d - step, w, d - step, 'outline')];
    for (let y = BENCH_SLAT_MM; y < d - step - 10; y += BENCH_SLAT_MM) out.push(seg(0, y, w, y));
    for (let y = d - step + BENCH_SLAT_MM; y < d - 10; y += BENCH_SLAT_MM) out.push(seg(0, y, w, y));
    return out;
  }
  if (spec.kind === 'radiator') {
    // Two panels seen from above, the valve at one end.
    const out: Prim[] = [box(w, d)];
    if (d >= 60) out.push(seg(0, d / 2, w, d / 2));
    out.push({ t: 'circle', x: w - Math.min(25, w * 0.04), y: d / 2, r: Math.min(12, d * 0.2), line: 'hair' });
    return out;
  }
  // The cover: a board shell, its front slatted (a hairline inside the front edge).
  const t = Math.min(20, d * 0.15);
  return [box(w, d), seg(t, 0, t, d - t), seg(w - t, 0, w - t, d - t), seg(t, d - t, w - t, d - t)];
}

/** A bench's step, as a share of its depth (plan) and of its height (seen from the front). */
const BENCH_STEP_DEPTH = 0.45;
const BENCH_STEP_HEIGHT = 0.45;

/**
 * A sauna bench in 3D as the plan and the wall view draw it: the upper bench at the back,
 * full height, the step in front at under half of it. Object-local mm (y toward the front).
 */
export function benchSolids({ w, d, h }: { w: number; d: number; h: number }): { x: number; y: number; w: number; d: number; h: number }[] {
  const step = d * BENCH_STEP_DEPTH;
  return [
    { x: 0, y: 0, w, d: d - step, h },
    { x: 0, y: d - step, w, d: step, h: h * BENCH_STEP_HEIGHT },
  ];
}

export function heatElevation(spec: HeatSpec, { w, d: h }: GrammarDims): Prim[] {
  if (spec.kind === 'waterHeater') {
    // A tall tank, rounded at the top, the pipes out of its crown.
    const r = Math.min(w / 2, h * 0.12);
    return [box(w, h, { r }), seg(w * 0.35, 0, w * 0.35, -Math.min(120, h * 0.08)), seg(w * 0.65, 0, w * 0.65, -Math.min(120, h * 0.08))];
  }
  if (spec.kind === 'saunaHeater') {
    const basket = h * 0.35;
    return [box(w, h), seg(0, basket, w, basket), { t: 'rect', x: w * 0.1, y: h * 0.45, w: w * 0.8, h: h * 0.35, line: 'hair', fill: 'paper' }];
  }
  if (spec.kind === 'saunaBench') {
    // Seen from the front: the lower step, the upper bench behind and above it.
    const lower = h * BENCH_STEP_HEIGHT;
    return [
      { t: 'poly', pts: [0, 0, w, 0, w, h - lower, w, h, 0, h, 0, h - lower], closed: true, line: 'outline', fill: 'tone' },
      seg(0, h - lower, w, h - lower, 'outline'),
      seg(0, Math.min(45, h * 0.06), w, Math.min(45, h * 0.06)),
      seg(0, h - lower + Math.min(45, h * 0.06), w, h - lower + Math.min(45, h * 0.06)),
    ];
  }
  if (spec.kind === 'radiator') {
    const n = profilesFor(w);
    const out: Prim[] = [box(w, h, { r: Math.min(10, h * 0.03) })];
    const top = Math.min(40, h * 0.08);
    for (let i = 1; i < n; i++) out.push(seg((w * i) / n, top, (w * i) / n, h - top));
    out.push(seg(0, top, w, top), seg(0, h - top, w, h - top));
    return out;
  }
  // Frame round a slatted front; slats stop short of the top board and the plinth.
  const frame = Math.min(40, w * 0.06, h * 0.08);
  const plinth = Math.min(80, h * 0.12);
  const n = slatsFor(w - 2 * frame);
  const out: Prim[] = [
    box(w, h),
    { t: 'rect', x: frame, y: frame, w: w - 2 * frame, h: h - frame - plinth, line: 'hair', fill: 'paper' },
  ];
  for (let i = 1; i < n; i++) {
    const x = frame + ((w - 2 * frame) * i) / n;
    out.push(seg(x, frame, x, h - plinth));
  }
  out.push(seg(0, h - plinth, w, h - plinth));
  return out;
}
