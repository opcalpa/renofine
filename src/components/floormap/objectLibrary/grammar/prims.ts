/** Small builders shared by the rule files. All sizes in mm. */

import type { HandleStyle, LineWeight, Prim } from './types';

type RectPrim = Extract<Prim, { t: 'rect' }>;

/** The object's outline box — toned, as fixed furnishings are. */
export const box = (w: number, h: number, extra: Partial<RectPrim> = {}): Prim => ({
  t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: 'tone', ...extra,
});

/** Outline box on paper — loose furniture and open areas. */
export const sheet = (w: number, h: number, extra: Partial<RectPrim> = {}): Prim => box(w, h, { fill: 'paper', ...extra });

export const seg = (x1: number, y1: number, x2: number, y2: number, line: LineWeight = 'hair'): Prim => ({
  t: 'poly', pts: [x1, y1, x2, y2], line,
});

/** A handle centred at (x, y), `len` long — a bar, a knob, or nothing (push to open). */
export function handlePrim(style: HandleStyle | undefined, x: number, y: number, len: number): Prim[] {
  if (style === 'none') return [];
  if (style === 'knob') return [{ t: 'circle', x, y, r: Math.min(14, len * 0.15), line: 'outline' }];
  return [seg(x, y - len / 2, x, y + len / 2, 'outline')];
}
