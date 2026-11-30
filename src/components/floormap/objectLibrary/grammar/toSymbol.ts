/**
 * Prims → the catalog's static SVGSymbol, generated at the definition's default
 * size. Keeps every older consumer (legacy canvas, ghost overlay) drawing the
 * same objects without knowing about the grammar. Codes are dropped there —
 * text has no place in a path list.
 */

import type { SVGSymbol } from '../types';
import { OBJECT_STYLE, lineInk } from './objectStyle';
import type { Fill, Prim } from './types';

/** Stroke widths in mm, for renderers that scale strokes with the symbol. */
const STROKE_MM = { outline: 14, hair: 7, hidden: 8, swing: 10 } as const;

export function primPath(p: Prim): string | null {
  switch (p.t) {
    case 'rect': {
      const r = Math.min(p.r ?? 0, p.w / 2, p.h / 2);
      if (!r) return `M${p.x},${p.y} h${p.w} v${p.h} h${-p.w} z`;
      return (
        `M${p.x + r},${p.y} h${p.w - 2 * r} a${r},${r} 0 0 1 ${r},${r} v${p.h - 2 * r} ` +
        `a${r},${r} 0 0 1 ${-r},${r} h${-(p.w - 2 * r)} a${r},${r} 0 0 1 ${-r},${-r} ` +
        `v${-(p.h - 2 * r)} a${r},${r} 0 0 1 ${r},${-r} z`
      );
    }
    case 'circle':
      return `M${p.x - p.r},${p.y} a${p.r},${p.r} 0 1 0 ${2 * p.r},0 a${p.r},${p.r} 0 1 0 ${-2 * p.r},0 z`;
    case 'ellipse':
      return `M${p.x - p.rx},${p.y} a${p.rx},${p.ry} 0 1 0 ${2 * p.rx},0 a${p.rx},${p.ry} 0 1 0 ${-2 * p.rx},0 z`;
    case 'poly': {
      const [x0, y0, ...rest] = p.pts;
      let d = `M${x0},${y0}`;
      for (let i = 0; i < rest.length; i += 2) d += ` L${rest[i]},${rest[i + 1]}`;
      return p.closed ? `${d} z` : d;
    }
    case 'code':
    case 'note':
    case 'pattern':
      return null;
  }
}

export const fillColor = (fill: Fill | undefined, own?: string | null): string | undefined =>
  fill?.startsWith('#')
    ? fill
    : fill === 'tone'
    ? own || OBJECT_STYLE.tone
    : fill === 'paper'
      ? OBJECT_STYLE.paper
      : fill === 'cut'
        ? OBJECT_STYLE.cut
        : undefined;

export function primsToSymbol(prims: Prim[], w: number, h: number): SVGSymbol {
  const paths: SVGSymbol['paths'] = [];
  for (const p of prims) {
    const d = primPath(p);
    if (!d || p.t === 'code' || p.t === 'note' || p.t === 'pattern') continue;
    paths.push({
      d,
      fill: fillColor(p.fill) ?? 'none',
      stroke: lineInk(p.line),
      strokeWidth: STROKE_MM[p.line],
    });
  }
  return { viewBox: `0 0 ${w} ${h}`, paths, defaultStroke: OBJECT_STYLE.ink };
}
