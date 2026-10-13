/**
 * The worktop in plan, the way an architect draws it: one outline over the
 * whole run of base units (its front edge out past the fronts by the
 * overhang), the units under it as hidden lines — the joints between them and
 * their front edge dashed — and the sink and hob drawn on top as cut-outs.
 * With "Ytmönster" on, the top shows its material (veined, speckled, grain).
 *
 * Drawn between the base units and everything else, never listening: the
 * cabinets under it stay what you click and drag.
 */

import React, { useMemo } from 'react';
import { Group, Line, Rect, Shape } from 'react-konva';
import type { FloorMapShape } from '../../types';
import { OBJECT_STYLE } from '../../objectLibrary/grammar';
import { resolveSceneObject } from '../../3d/utils/sceneObjects';
import { sceneWorktops, type SceneWorktop } from '../../3d/utils/sceneWorktops';
import { drawSlabPattern, seedOf, slabLookOf } from '../../canvas/utils/slabPattern';
import { mmToWorld } from '../core/units';
import { useFloorMapStore } from '../../store';

/** The runs over these objects, in plan; the base units' ids tell the caller what to draw first. */
export function usePlanWorktops(objects: FloorMapShape[]): SceneWorktop[] {
  return useMemo(() => {
    const ppm = mmToWorld(1);
    const resolved = objects.map((o) => resolveSceneObject(o, ppm)).filter((o): o is NonNullable<typeof o> => !!o);
    return sceneWorktops(resolved);
  }, [objects]);
}

/** The worktop a base unit carries, if it is part of a run; for the link from Objektdetaljer. */
export function useWorktopOf(unitId: string | null): SceneWorktop | null {
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const objects = useMemo(
    () => shapes.filter((s) => s.metadata?.isUnifiedObject && (!planId || !s.planId || s.planId === planId)),
    [shapes, planId]
  );
  const worktops = usePlanWorktops(objects);
  return unitId ? worktops.find((w) => w.ids.includes(unitId)) ?? null : null;
}

const WorktopPlan: React.FC<{ w: SceneWorktop; zoom: number; showPattern: boolean }> = ({ w, zoom, showPattern }) => {
  const k = mmToWorld(1);
  const L = w.length * k;
  const D = w.depth * k;
  const px = 1 / zoom;
  const look = slabLookOf(w.spec?.material);
  const fill = w.color ?? OBJECT_STYLE.tone;
  const hidden = { stroke: OBJECT_STYLE.ink, strokeWidth: OBJECT_STYLE.linePx.hidden * px, dash: OBJECT_STYLE.hiddenDashPx.map((v) => v * px), perfectDrawEnabled: false, listening: false };
  const front = -D / 2 + w.unitsDepth * k;
  const leftEdge = -L / 2 + (w.spec?.overhangLeftMM ?? 0) * k;
  const rightEdge = L / 2 - (w.spec?.overhangRightMM ?? 0) * k;
  return (
    <Group x={w.centerX * k} y={w.centerY * k} rotation={w.rotationDeg} listening={false} name="plan-worktop">
      <Rect x={-L / 2} y={-D / 2} width={L} height={D} fill={fill} perfectDrawEnabled={false} />
      {showPattern && look !== 'plain' && (
        <Shape
          perfectDrawEnabled={false}
          sceneFunc={(context) => {
            const ctx = context._context as CanvasRenderingContext2D;
            ctx.save();
            ctx.translate(-L / 2, -D / 2);
            ctx.scale(k, k);
            drawSlabPattern(ctx, look, w.length, w.depth, { pxPerMm: k * zoom, seed: seedOf(w.ids[0] ?? '') });
            ctx.restore();
          }}
        />
      )}
      {w.joints.map((j) => (
        <Line key={j} points={[j * k, -D / 2, j * k, front]} {...hidden} />
      ))}
      {front < D / 2 - px && <Line points={[leftEdge, front, rightEdge, front]} {...hidden} />}
      <Rect
        x={-L / 2}
        y={-D / 2}
        width={L}
        height={D}
        stroke={OBJECT_STYLE.ink}
        strokeWidth={OBJECT_STYLE.linePx.outline * px}
        perfectDrawEnabled={false}
      />
    </Group>
  );
};

export const WorktopsPlan: React.FC<{ worktops: SceneWorktop[]; zoom: number; showPattern: boolean }> = ({ worktops, zoom, showPattern }) => (
  <>
    {worktops.map((w) => (
      <WorktopPlan key={w.ids.join('|')} w={w} zoom={zoom} showPattern={showPattern} />
    ))}
  </>
);
