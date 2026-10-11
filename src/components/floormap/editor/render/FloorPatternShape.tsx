/**
 * A room's or a zone's floor drawn as its pieces (staves, planks, tiles),
 * clipped to the outline — the plan's half of floorPattern.ts. The 3D floor
 * and the swatches draw from the same function.
 */

import React from 'react';
import { Shape } from 'react-konva';
import type Konva from 'konva';
import { drawFloorPattern, floorRun, reach, PATTERN_STROKE, type FloorPattern } from '../../canvas/utils/floorPattern';
import { worldPerMm } from '../core/units';

interface Pt {
  x: number;
  y: number;
}

export const FloorPatternShape: React.FC<{
  /** Outline in world units. */
  points: Pt[];
  pattern: FloorPattern;
  zoom: number;
  opacity: number;
}> = ({ points, pattern, zoom, opacity }) => {
  const perMm = worldPerMm();
  const mm = points.map((p) => ({ x: p.x / perMm, y: p.y / perMm }));
  const run = floorRun(mm);
  const radius = reach(run.origin, mm);
  return (
    <Shape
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
        drawFloorPattern(ctx, pattern, {
          origin: run.origin,
          angle: run.angle,
          radius,
          pxPerMm: perMm * zoom,
          stroke: PATTERN_STROKE,
        });
        ctx.restore();
      }}
    />
  );
};
