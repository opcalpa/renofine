/**
 * The sheet on screen: the same items the PDF draws, as SVG in paper mm. What
 * you look at in the room sheet is what the snickare gets.
 */

import React, { useId } from 'react';
import type { DItem, Seg } from './drawing';
import type { SheetPage } from './sheetLayout';
import { baselineStart, fontSizeMm } from './textPlacement';

const d = (segs: Seg[]) =>
  segs
    .map((s) => (s[0] === 'Z' ? 'Z' : `${s[0]}${s.slice(1).map((v) => +(v as number).toFixed(3)).join(' ')}`))
    .join('');

/** The items as SVG, in whatever units they were built in (a worker's room picture draws them in model mm). */
export const SheetItems: React.FC<{ items: DItem[]; prefix: string }> = ({ items, prefix }) => (
  <>
    {items.map((it, i) => {
      if (it.k === 'path') {
        return (
          <path
            key={i}
            d={d(it.segs)}
            fill={it.fill ?? 'none'}
            stroke={it.stroke ?? 'none'}
            strokeWidth={it.width}
            strokeDasharray={it.dash?.join(' ')}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      }
      if (it.k === 'text') {
        // The browser measures the text itself: anchor at the baseline's own point.
        const at = baselineStart({ ...it, anchor: 'start' }, 0);
        return (
          <text
            key={i}
            transform={`translate(${at.x} ${at.y})${at.deg ? ` rotate(${at.deg})` : ''}`}
            fontSize={fontSizeMm(it)}
            fontFamily="Helvetica, Arial, sans-serif"
            fontWeight={it.bold ? 600 : 400}
            fill={it.color ?? '#1f2328'}
            textAnchor={it.anchor ?? 'start'}
          >
            {it.text}
          </text>
        );
      }
      const id = `${prefix}-clip-${i}`;
      return (
        <g key={i}>
          <clipPath id={id}>
            <rect x={it.x} y={it.y} width={it.w} height={it.h} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <SheetItems items={it.items} prefix={id} />
          </g>
        </g>
      );
    })}
  </>
);

export const SheetSvg: React.FC<{ page: SheetPage; className?: string; testid?: string }> = ({ page, className, testid = 'drawing-sheet-svg' }) => {
  const prefix = useId().replace(/:/g, '');
  return (
    <svg
      viewBox={`0 0 ${page.w} ${page.h}`}
      className={className}
      data-testid={testid}
      role="img"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* The paper itself: the SVG may be wider than the sheet, the desk shows around it. */}
      <rect x={0} y={0} width={page.w} height={page.h} fill="#ffffff" stroke="rgba(0,0,0,0.12)" strokeWidth={0.4} />
      <SheetItems items={page.items} prefix={prefix} />
    </svg>
  );
};
