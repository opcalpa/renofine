/**
 * The object grammar's prims (rect, poly, circle, code …) as sheet items:
 * the same lines the planner draws for a cabinet or a basin, moved into the
 * view by an affine. Patterns (veins, speckles) stay off the sheet: in 1:20
 * they are noise, and Jossi's sheets carry none.
 */

import type { Prim, LineWeight, Fill } from '../../objectLibrary/grammar/types';
import { CODE_FALLBACK } from '../../objectLibrary/grammar/objectStyle';
import { HIDDEN_DASH, INK, PEN, apply, arcSegs, circleSegs, polySegs, rectSegs, transformSegs, type Affine, type DItem, type Seg } from './drawing';

export interface PrimStyle {
  /** Every line dashed and nothing filled: what lies under the floor sheet's top, or above the cut. */
  asHidden?: boolean;
  /** The object's own colour for the tone. */
  color?: string | null;
  /** No tone at all (the ceiling plan draws the furnishing as a ghost). */
  noFill?: boolean;
  /** Code letters in the sheet's language. */
  codeText?: (code: keyof typeof CODE_FALLBACK) => string;
  /** Code text size, paper mm. */
  codeSize?: number;
}

const PEN_OF: Record<LineWeight, number> = { outline: PEN.outline, hair: PEN.hair, hidden: PEN.hidden, swing: PEN.hair };

function primSegs(p: Prim): Seg[] | null {
  switch (p.t) {
    case 'rect': {
      const r = Math.min(p.r ?? 0, p.w / 2, p.h / 2);
      if (!r) return rectSegs(p.x, p.y, p.w, p.h);
      const { x, y, w, h } = p;
      return [
        ['M', x + r, y],
        ...arcSegs(x + w - r, y + r, r, r, -Math.PI / 2, 0, true),
        ...arcSegs(x + w - r, y + h - r, r, r, 0, Math.PI / 2, true),
        ...arcSegs(x + r, y + h - r, r, r, Math.PI / 2, Math.PI, true),
        ...arcSegs(x + r, y + r, r, r, Math.PI, (3 * Math.PI) / 2, true),
        ['Z'],
      ];
    }
    case 'circle':
      return circleSegs(p.x, p.y, p.r);
    case 'ellipse':
      return [...arcSegs(p.x, p.y, p.rx, p.ry, 0, Math.PI * 2), ['Z']];
    case 'poly': {
      const pts = [];
      for (let i = 0; i + 1 < p.pts.length; i += 2) pts.push({ x: p.pts[i], y: p.pts[i + 1] });
      return polySegs(pts, !!p.closed);
    }
    default:
      return null;
  }
}

const fillOf = (fill: Fill | undefined, style: PrimStyle): string | undefined => {
  if (!fill || style.asHidden || style.noFill) return undefined;
  if (fill === 'tone') return style.color || INK.tone;
  if (fill === 'paper') return INK.paper;
  if (fill.startsWith('#')) return fill;
  return INK.cut;
};

/** Prims drawn in the object's own mm box, moved onto the view by `m`. */
export function primItems(prims: Prim[], m: Affine, style: PrimStyle = {}): DItem[] {
  const out: DItem[] = [];
  for (const p of prims) {
    if (p.t === 'pattern') continue;
    if (p.t === 'code') {
      const [x, y] = apply(m, p.x, p.y);
      const label = style.codeText ? style.codeText(p.code) : CODE_FALLBACK[p.code];
      out.push({ k: 'text', x, y, text: label, size: style.codeSize ?? 1.6, anchor: 'middle', color: style.asHidden ? INK.hidden : INK.ink });
      continue;
    }
    if (p.t === 'note') {
      const [x, y] = apply(m, p.x, p.y);
      out.push({ k: 'text', x: x + 0.6, y, text: p.text, size: 1.4, anchor: 'start', color: INK.hidden });
      continue;
    }
    const segs = primSegs(p);
    if (!segs) continue;
    const hiddenLine = style.asHidden || p.line === 'hidden';
    const dashed = hiddenLine || p.line === 'swing';
    out.push({
      k: 'path',
      segs: transformSegs(segs, m),
      fill: fillOf(p.fill, style),
      stroke: hiddenLine ? INK.hidden : INK.ink,
      width: style.asHidden ? PEN.hidden : PEN_OF[p.line],
      dash: dashed ? HIDDEN_DASH : undefined,
    });
  }
  return out;
}
