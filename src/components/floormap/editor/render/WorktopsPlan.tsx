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
import { PHASE_STYLE, type Phase } from '../phase';

/** The runs over these objects, in plan; the base units' ids tell the caller what to draw first. */
export function usePlanWorktops(objects: FloorMapShape[]): SceneWorktop[] {
  return useMemo(() => {
    const ppm = mmToWorld(1);
    const resolved = objects.map((o) => resolveSceneObject(o, ppm)).filter((o): o is NonNullable<typeof o> => !!o);
    return sceneWorktops(resolved);
  }, [objects]);
}

/**
 * Every piece of the worktop these units belong to (two for an L), read from
 * the current plan — what Bänkskivedetaljer and Objektdetaljer show.
 */
/** Every worktop on the current plan: the pieces on the other side of a joint. */
export function useAllWorktops(): SceneWorktop[] {
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const objects = useMemo(
    () => shapes.filter((s) => s.metadata?.isUnifiedObject && (!planId || !s.planId || s.planId === planId)),
    [shapes, planId]
  );
  return usePlanWorktops(objects);
}

export function useWorktopGroup(unitIds: string[] | null): SceneWorktop[] {
  const worktops = useAllWorktops();
  return useMemo(() => {
    if (!unitIds?.length) return [];
    const hit = worktops.find((w) => w.groupIds.some((id) => unitIds.includes(id)));
    return hit ? worktops.filter((w) => w.groupIds === hit.groupIds) : [];
  }, [worktops, unitIds]);
}

/**
 * Fasning (only while it is shown): a worktop over torn-out units is torn out
 * too, a dashed outline with nothing filled; one that stays is inked grey.
 */
export type WorktopLook = 'plain' | 'muted' | 'demolish' | 'hidden';

const WorktopPlan: React.FC<{ w: SceneWorktop; zoom: number; showPattern: boolean; look?: WorktopLook }> = ({ w, zoom, showPattern, look: shown = 'plain' }) => {
  const k = mmToWorld(1);
  const L = w.length * k;
  const D = w.depth * k;
  const px = 1 / zoom;
  const look = slabLookOf(w.spec?.material);
  const fill = w.color ?? OBJECT_STYLE.tone;
  if (shown === 'demolish') {
    return (
      <Group x={w.centerX * k} y={w.centerY * k} rotation={w.rotationDeg} listening={false} name="plan-worktop-demolish">
        <Rect
          x={-L / 2}
          y={-D / 2}
          width={L}
          height={D}
          stroke={PHASE_STYLE.demolishInk}
          strokeWidth={PHASE_STYLE.demolishLinePx * px}
          dash={PHASE_STYLE.demolishDashPx.map((v) => v * px)}
          perfectDrawEnabled={false}
        />
      </Group>
    );
  }
  // Golv sheet: where the kitchen row stands, as a hidden line; nothing filled.
  if (shown === 'hidden') {
    return (
      <Group x={w.centerX * k} y={w.centerY * k} rotation={w.rotationDeg} listening={false} name="plan-worktop-hidden">
        <Rect
          x={-L / 2}
          y={-D / 2}
          width={L}
          height={D}
          stroke={OBJECT_STYLE.ink}
          strokeWidth={OBJECT_STYLE.linePx.hidden * px}
          dash={OBJECT_STYLE.hiddenDashPx.map((v) => v * px)}
          perfectDrawEnabled={false}
        />
      </Group>
    );
  }
  const ink = shown === 'muted' ? PHASE_STYLE.existingInk : OBJECT_STYLE.ink;
  const hidden = { stroke: ink, strokeWidth: OBJECT_STYLE.linePx.hidden * px, dash: OBJECT_STYLE.hiddenDashPx.map((v) => v * px), perfectDrawEnabled: false, listening: false };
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
      {w.hidden.map(([x1, y1, x2, y2], i) => (
        <Line key={i} points={[x1 * k, y1 * k, x2 * k, y2 * k]} {...hidden} />
      ))}
      <Rect
        x={-L / 2}
        y={-D / 2}
        width={L}
        height={D}
        stroke={ink}
        strokeWidth={OBJECT_STYLE.linePx.outline * px}
        perfectDrawEnabled={false}
      />
    </Group>
  );
};

export const WorktopsPlan: React.FC<{ worktops: SceneWorktop[]; zoom: number; showPattern: boolean; lookOf?: (w: SceneWorktop) => WorktopLook }> = ({
  worktops,
  zoom,
  showPattern,
  lookOf,
}) => (
  <>
    {worktops.map((w) => (
      <WorktopPlan key={w.ids.join('|')} w={w} zoom={zoom} showPattern={showPattern} look={lookOf?.(w)} />
    ))}
  </>
);

/** How the plan draws a worktop under fasning: its units' phases decide (worktopPhase). */
export function worktopLookOf(phasing: boolean, phase: Phase): WorktopLook {
  if (!phasing) return 'plain';
  return phase === 'demolish' ? 'demolish' : phase === 'existing' ? 'muted' : 'plain';
}
