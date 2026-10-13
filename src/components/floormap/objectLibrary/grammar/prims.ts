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

const BAR_MM = 14;

/**
 * A handle centred at (x, y), `len` long — a bar, a knob, or nothing (push to
 * open). The bar has its real thickness so two doors meeting read as a pair of
 * handles, not as a line drawn twice.
 */
export function handlePrim(style: HandleStyle | undefined, x: number, y: number, len: number, horizontal = false): Prim[] {
  if (style === 'none') return [];
  if (style === 'knob') return [{ t: 'circle', x, y, r: Math.min(14, len * 0.15), line: 'outline', fill: 'paper' }];
  // A drawer's bar lies across it; a door's stands along the opening edge.
  if (horizontal) return [{ t: 'rect', x: x - len / 2, y: y - BAR_MM / 2, w: len, h: BAR_MM, r: BAR_MM / 2, line: 'outline', fill: 'paper' }];
  return [{ t: 'rect', x: x - BAR_MM / 2, y: y - len / 2, w: BAR_MM, h: len, r: BAR_MM / 2, line: 'outline', fill: 'paper' }];
}
