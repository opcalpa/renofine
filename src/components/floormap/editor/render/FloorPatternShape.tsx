/**
 * A room's or a zone's floor drawn as its pieces (staves, planks, tiles),
 * clipped to the outline — the plan's half of floorPattern.ts. The 3D floor
 * and the swatches draw from the same function.
 *
 * Drawn once per zoom into a bitmap (Konva's cache): panning then only moves
 * the picture. Floor patterns were most of a pan frame's cost (p95 50 ms with
 * them, 19 without, Jossi's flooring sheet on a retina screen). Past
 * MAX_CACHE_PX a side the bitmap would outgrow what a GPU takes, so close in
 * the floor is drawn live — only its visible part, which is cheap there.
 */

import React, { useEffect, useRef } from 'react';
import { Shape } from 'react-konva';
import type Konva from 'konva';
import { drawFloor, PATTERN_STROKE, type FloorPattern } from '../../canvas/utils/floorPattern';
import { worldPerMm } from '../core/units';

interface Pt {
  x: number;
  y: number;
}

const MAX_CACHE_PX = 4096;

export const FloorPatternShape: React.FC<{
  /** Outline in world units. */
  points: Pt[];
  pattern: FloorPattern;
  zoom: number;
  opacity: number;
}> = ({ points, pattern, zoom, opacity }) => {
  const ref = useRef<Konva.Shape>(null);
  const perMm = worldPerMm();
  const mm = points.map((p) => ({ x: p.x / perMm, y: p.y / perMm }));
  // Both arrive as fresh objects on every render (a pan re-renders the layer):
  // key the bitmap on their content, or it would be redrawn every frame.
  const key = `${JSON.stringify(pattern)}|${points.map((p) => `${p.x},${p.y}`).join(';')}`;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.clearCache();
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
    const pixelRatio = zoom * (window.devicePixelRatio || 1);
    if (width <= 0 || height <= 0 || Math.max(width, height) * pixelRatio > MAX_CACHE_PX) return;
    node.cache({ x, y, width, height, pixelRatio });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for points and pattern
  }, [key, zoom]);

  return (
    <Shape
      ref={ref}
      listening={false}
      perfectDrawEnabled={false}
      opacity={opacity}
      sceneFunc={(context: Konva.Context) => {
        const ctx = context._context;
        ctx.save();
        ctx.beginPath();
        points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.clip();
        ctx.scale(perMm, perMm);
        drawFloor(ctx, pattern, mm, { pxPerMm: perMm * zoom, stroke: PATTERN_STROKE });
        ctx.restore();
      }}
    />
  );
};
