/**
 * The kitchen's three ways to cook (Carl 14 dec), drawn from their real size:
 *
 * - a hob set into the worktop: four plates, a glass edge from the front;
 * - a free-standing stove (spis) in the row: the same four plates on top, the knobs in a strip, the oven door with its
 *   window and handle, a drawer at the foot; one box from the floor to the worktop's top;
 * - an extractor built into the wall cabinets: a cabinet like its neighbours with a thin fan strip under its doors.
 *
 * Origin top-left of the object's box, mm: in plan y = 0 is the wall, in the wall view y = 0 is the top.
 */

import { box, seg } from './prims';
import type { Prim } from './types';

const GAP = 3;

/** The four plates as the plan draws them, big and small crosswise: a hob's and a stove's top alike. */
export function platePrims(w: number, d: number): Prim[] {
  const big = Math.min(w, d) * 0.17;
  const small = Math.min(w, d) * 0.12;
  return [
    { t: 'circle', x: w * 0.28, y: d * 0.3, r: big, line: 'hair' },
    { t: 'circle', x: w * 0.72, y: d * 0.3, r: small, line: 'hair' },
    { t: 'circle', x: w * 0.28, y: d * 0.7, r: small, line: 'hair' },
    { t: 'circle', x: w * 0.72, y: d * 0.7, r: big, line: 'hair' },
  ];
}

/** A stove from above: its box and its plates, in from the back where the knobs are not. */
export function stovePlan(w: number, d: number): Prim[] {
  return [box(w, d), ...platePrims(w, d)];
}

/** How the stove's face divides, top to bottom: the hob's glass edge, the knob strip, the oven door, the drawer. */
export function stoveBands(w: number, h: number) {
  const glass = Math.min(8, h * 0.02);
  const strip = Math.min(110, h * 0.13);
  const drawer = Math.min(140, h * 0.16);
  const doorTop = glass + strip + GAP;
  const doorBottom = h - drawer - GAP;
  const knobs = [0.2, 0.4, 0.6, 0.8].map((f) => ({ x: w * f, y: glass + strip / 2, r: Math.min(16, strip * 0.18, w * 0.03) }));
  return { glass, strip, drawer, doorTop, doorBottom, knobs };
}

/** A stove seen from the front: glass edge, knobs, the oven door with its window and bar, the drawer under it. */
export function stoveElevation(w: number, h: number): Prim[] {
  const { glass, strip, doorTop, doorBottom, knobs } = stoveBands(w, h);
  const doorH = doorBottom - doorTop;
  const barY = doorTop + Math.min(55, doorH * 0.12);
  const barW = w * 0.72;
  const winTop = barY + Math.min(45, doorH * 0.1);
  const winSide = Math.min(70, w * 0.12);
  const winBottom = doorBottom - Math.min(70, doorH * 0.15);
  return [
    box(w, h),
    // The hob's glass on top, flush with the worktop beside it.
    { t: 'rect', x: 0, y: 0, w, h: glass, line: 'outline', fill: 'tone' },
    seg(0, glass + strip, w, glass + strip),
    ...knobs.map((k): Prim => ({ t: 'circle', x: k.x, y: k.y, r: k.r, line: 'hair', fill: 'paper' })),
    { t: 'rect', x: 0, y: doorTop, w, h: doorH, line: 'outline', fill: 'tone' },
    { t: 'rect', x: (w - barW) / 2, y: barY - 7, w: barW, h: 14, r: 7, line: 'outline', fill: 'paper' },
    { t: 'rect', x: winSide, y: winTop, w: w - 2 * winSide, h: Math.max(0, winBottom - winTop), r: 6, line: 'hair', fill: 'paper' },
    // The drawer at its foot: a plain front with a grip along its top.
    { t: 'rect', x: 0, y: doorBottom + GAP, w, h: h - doorBottom - GAP, line: 'outline', fill: 'tone' },
    seg(w * 0.3, doorBottom + GAP + 18, w * 0.7, doorBottom + GAP + 18),
  ];
}

/** The fan strip under an extractor built into a wall cabinet, mm high. */
export const HOOD_STRIP_MM = 40;

/** The strip under the doors of an extractor in a wall cabinet: its edge and the slide that pulls out. */
export function hoodStripPrims(w: number, h: number): Prim[] {
  const top = h - HOOD_STRIP_MM;
  const inset = Math.min(20, w * 0.04);
  return [
    { t: 'rect', x: 0, y: top, w, h: HOOD_STRIP_MM, line: 'outline', fill: 'paper' },
    seg(inset, top + HOOD_STRIP_MM * 0.55, w - inset, top + HOOD_STRIP_MM * 0.55),
  ];
}
