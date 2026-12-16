/**
 * SVG renderer for grammar prims — the library panel's thumbnails. Same rules
 * as the canvas, with non-scaling strokes so a 2 m sofa and a socket read with
 * the same hairline.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CODE_FALLBACK, OBJECT_STYLE, codeKey, lineDashed, lineInk } from './objectStyle';
import { fillColor, primPath } from './toSymbol';
import type { Prim } from './types';

export const GrammarSvg: React.FC<{
  prims: Prim[];
  w: number;
  h: number;
  className?: string;
  /** A frame of its own (a model drawn at its row's scale, with room for the ceiling or floor it meets). */
  viewBox?: string;
  /** Drawn under the thing: the ceiling or floor line it hangs from or stands on. */
  children?: React.ReactNode;
}> = ({ prims, w, h, className, viewBox, children }) => {
  const { t } = useTranslation();
  const pad = Math.max(w, h) * 0.04;
  return (
    <svg
      viewBox={viewBox ?? `${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`}
      className={className}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      {children}
      {prims.map((p, i) => {
        // Thumbnails stay line drawings: a material's look needs the real size to read.
        if (p.t === 'pattern' || p.t === 'note') return null;
        if (p.t === 'code') {
          return (
            <text
              key={i}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.min(w, h) * 0.22}
              fontWeight={300}
              fill={OBJECT_STYLE.ink}
            >
              {t(codeKey(p.code), CODE_FALLBACK[p.code])}
            </text>
          );
        }
        return (
          <path
            key={i}
            d={primPath(p) ?? ''}
            fill={fillColor(p.fill) ?? 'none'}
            stroke={lineInk(p.line)}
            strokeWidth={OBJECT_STYLE.linePx[p.line]}
            strokeDasharray={lineDashed(p.line) ? OBJECT_STYLE.hiddenDashPx.join(' ') : undefined}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
};
