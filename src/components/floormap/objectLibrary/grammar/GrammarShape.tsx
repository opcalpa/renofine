/**
 * Konva renderer for grammar prims. Draws in mm inside a group scaled to the
 * canvas; line widths and text are divided back out so they stay constant in
 * screen pixels at every zoom.
 */

import React from 'react';
import { Circle, Ellipse, Group, Line, Rect, Shape, Text } from 'react-konva';
import { useTranslation } from 'react-i18next';
import { CODE_FALLBACK, OBJECT_STYLE, codeKey, lineDashed, lineInk } from './objectStyle';
import { fillColor } from './toSymbol';
import type { Prim } from './types';
import { drawSlabPattern, seedOf } from '../../canvas/utils/slabPattern';
import { PHASE_STYLE, type Phase } from '../../editor/phase';

interface GrammarShapeProps {
  prims: Prim[];
  /** Canvas units per mm (the group's scale). */
  unitsPerMm: number;
  /** Screen pixels per mm (unitsPerMm × stage zoom). */
  screenPxPerMm: number;
  /** Object size in mm, to decide how much detail fits on screen. */
  w: number;
  h: number;
  /** The object's own colour; replaces the tone. */
  color?: string | null;
  /** The object's rotation on screen; codes turn back by it so they always read upright. */
  rotation?: number;
  x?: number;
  y?: number;
  /** Konva node name, for tests to find what was drawn. */
  name?: string;
  /** Draw the material's look (the plan hides it behind "Ytmönster"). Default on. */
  showPattern?: boolean;
  /** Keeps the look the same every time this object is drawn (its id). */
  seed?: string;
  /** Fasning: torn out = every line dashed, nothing filled; new = heavier lines. */
  phase?: Phase;
  /** Fasning shown and the object stays (befintligt): its lines in grey, so black reads as new. */
  muted?: boolean;
}

export const GrammarShape: React.FC<GrammarShapeProps> = ({
  prims,
  unitsPerMm,
  screenPxPerMm,
  w,
  h,
  color,
  rotation = 0,
  x = 0,
  y = 0,
  name,
  showPattern = true,
  seed = '',
  phase = 'existing',
  muted = false,
}) => {
  const { t } = useTranslation();
  const px = 1 / screenPxPerMm; // one screen pixel, in mm
  const detailed = Math.min(w, h) * screenPxPerMm >= OBJECT_STYLE.detailMinPx;
  // A marking (a hole's centre line on an 18 mm shelf) is kept on an object too thin for its other detail.
  const shown = detailed ? prims : [...prims.slice(0, 1), ...prims.slice(1).filter((p) => (p.t === 'poly' || p.t === 'note') && p.mark)];
  const fontMm = OBJECT_STYLE.codeFontPx * px;

  return (
    <Group name={name} x={x} y={y} scaleX={unitsPerMm} scaleY={unitsPerMm} listening={false}>
      {shown.map((p, i) => {
        if (p.t === 'pattern') {
          if (!showPattern || phase === 'demolish') return null;
          return (
            <Shape
              key={i}
              perfectDrawEnabled={false}
              sceneFunc={(context) => {
                const ctx = context._context as CanvasRenderingContext2D;
                ctx.save();
                ctx.translate(p.x, p.y);
                drawSlabPattern(ctx, p.look, p.w, p.h, { pxPerMm: screenPxPerMm, seed: seedOf(seed) });
                ctx.restore();
              }}
            />
          );
        }
        if (p.t === 'code') {
          if (Math.min(w, h) < fontMm * 2) return null;
          const label = t(codeKey(p.code), CODE_FALLBACK[p.code]);
          const boxW = fontMm * 6;
          return (
            <Text
              key={i}
              x={p.x}
              y={p.y}
              offsetX={boxW / 2}
              offsetY={fontMm / 2}
              rotation={-rotation}
              width={boxW}
              align="center"
              text={label}
              fontSize={fontMm}
              fontStyle="300"
              letterSpacing={fontMm * 0.12}
              fill={muted ? PHASE_STYLE.existingInk : OBJECT_STYLE.ink}
              perfectDrawEnabled={false}
            />
          );
        }
        if (p.t === 'note') {
          // A measure beside what it measures, small and grey like the plan's dimension text.
          const noteMm = OBJECT_STYLE.noteFontPx * px;
          return (
            <Text
              key={i}
              x={p.x + noteMm * 0.5}
              y={p.y}
              offsetY={noteMm / 2}
              text={p.text}
              fontSize={noteMm}
              fill={OBJECT_STYLE.noteInk}
              perfectDrawEnabled={false}
            />
          );
        }
        const stroke = muted && p.line !== 'hidden' ? PHASE_STYLE.existingInk : lineInk(p.line);
        const demolish = phase === 'demolish';
        const common = {
          stroke,
          strokeWidth: OBJECT_STYLE.linePx[p.line] * px * (phase === 'new' ? PHASE_STYLE.newLineScale : 1),
          dash: demolish
            ? PHASE_STYLE.demolishDashPx.map((v) => v * px)
            : lineDashed(p.line)
              ? OBJECT_STYLE.hiddenDashPx.map((v) => v * px)
              : undefined,
          fill: demolish ? undefined : fillColor(p.fill, color),
          perfectDrawEnabled: false,
        };
        if (p.t === 'rect') {
          return <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} cornerRadius={p.r} {...common} />;
        }
        if (p.t === 'circle') return <Circle key={i} x={p.x} y={p.y} radius={p.r} {...common} />;
        if (p.t === 'ellipse') return <Ellipse key={i} x={p.x} y={p.y} radiusX={p.rx} radiusY={p.ry} {...common} />;
        return <Line key={i} points={p.pts} closed={p.closed} lineJoin="miter" {...common} />;
      })}
    </Group>
  );
};
