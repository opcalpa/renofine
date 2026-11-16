/**
 * Where the plan keeps its fasning switch: on the plan's own view settings,
 * saved with the plan, so the customer who opens the drawing sees the same
 * dashes as the firm that drew them.
 */

import { useFloorMapStore } from '../store';
import type { FloorMapPlan } from '../types';
import { useMemo } from 'react';
import { shapesInStage, type PhaseStage } from './phase';
import type { FloorMapShape } from '../types';
import { updatePlanInDB } from '../utils/plans';
import { writesToProject } from './sync/projectWrites';

export const planPhasing = (plans: FloorMapPlan[], planId: string | null): boolean =>
  !!planId && !!plans.find((p) => p.id === planId)?.viewSettings?.phasing;

/** Fasning on for the plan in view (render layers, the Visning switch). */
export const usePlanPhasing = (): boolean => useFloorMapStore((s) => planPhasing(s.plans, s.currentPlanId));

/** Fasning on for the plan in view, read at the moment (commands, callbacks). */
export function isPhasingOn(): boolean {
  const { plans, currentPlanId } = useFloorMapStore.getState();
  return planPhasing(plans, currentPlanId);
}

/** The stage the plan in view shows with fasning on (phase.ts `PhaseStage`). */
export const usePlanPhaseStage = (): PhaseStage =>
  useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.phaseStage ?? 'all');

/** What the plan in view shows at its stage: the plan, the 3D and the wall view draw the same rivningsplan or finished layout. */
export function useStageShapes(shapes: FloorMapShape[]): FloorMapShape[] {
  const phasing = usePlanPhasing();
  const stage = usePlanPhaseStage();
  return useMemo(() => shapesInStage(shapes, stage, phasing), [shapes, stage, phasing]);
}

/** Show the whole ombyggnad, only the rivningsplan or only the finished layout. Kept with the plan, like fasning. */
export function setPlanPhaseStage(stage: PhaseStage): void {
  const { plans, currentPlanId, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === currentPlanId);
  if (!plan || !currentPlanId) return;
  const viewSettings = { ...plan.viewSettings, phaseStage: stage };
  updatePlan(currentPlanId, { viewSettings });
  if (writesToProject()) void updatePlanInDB(currentPlanId, { viewSettings }, { quiet: true, silentFailure: true });
}

/** Switch fasning for the plan in view. A guest or a read-only viewer keeps it for this visit only. */
export function setPlanPhasing(on: boolean): void {
  const { plans, currentPlanId, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === currentPlanId);
  if (!plan || !currentPlanId) return;
  const viewSettings = { ...plan.viewSettings, phasing: on };
  updatePlan(currentPlanId, { viewSettings });
  if (writesToProject()) void updatePlanInDB(currentPlanId, { viewSettings }, { quiet: true, silentFailure: true });
}

/** Instruktioner in the margin on or off for the plan in view; kept with the plan, like fasning, so the customer sees the same sheet. */
export function setPlanInstructions(on: boolean): void {
  const { plans, currentPlanId, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === currentPlanId);
  if (!plan || !currentPlanId) return;
  const viewSettings = { ...plan.viewSettings, instructions: on };
  updatePlan(currentPlanId, { viewSettings });
  if (writesToProject()) void updatePlanInDB(currentPlanId, { viewSettings }, { quiet: true, silentFailure: true });
}
