/**
 * Heating: the panel radiator and the site-built cover in front of it. Same
 * contract as `rules.ts` — first prim is the silhouette.
 */

import { box, seg } from './prims';
import type { GrammarDims, GrammarSpec, Prim } from './types';

export type HeatSpec = Extract<GrammarSpec, { kind: 'radiator' | 'radiatorCover' }>;
export const isHeatSpec = (spec: GrammarSpec): spec is HeatSpec => spec.kind === 'radiator' || spec.kind === 'radiatorCover';

/** Vertical profiles on a panel radiator's face: one per ~50 mm. */
export const profilesFor = (w: number) => Math.max(4, Math.round(w / 50));
/** Slats in a cover's front: one per ~40 mm. */
export const slatsFor = (w: number) => Math.max(4, Math.round(w / 40));

export function heatPlan(spec: HeatSpec, { w, d }: GrammarDims): Prim[] {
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

export function heatElevation(spec: HeatSpec, { w, d: h }: GrammarDims): Prim[] {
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
