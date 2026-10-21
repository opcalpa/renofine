/**
 * What the "Se över ritningen" row does: frame a finding, right it as one Ångra
 * step, right every corner as one, and remember per plan what the person chose to
 * leave as it is (`viewSettings.reviewDismissed`, saved with the plan like fasning).
 */

import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { updatePlanInDB } from '../../utils/plans';
import { calculateFitToContent } from '../../canvas/utils/fitToContent';
import { execute, transaction } from '../core/commands';
import { undo } from '../core/executor';
import { mmToWorld } from '../core/units';
import { FIX_ALL_KINDS, planReview, type Finding } from './planReview';

const t = (key: string, fallback: string, vars?: Record<string, unknown>) => i18n.t(key, fallback, vars) as string;
const undoAction = () => ({ label: t('common.undo', 'Ångra'), onClick: () => undo() });

/** How much of the plan round a corner Visa shows: enough to see which room it closes. */
const CORNER_VIEW_MM = 1500;
/** Rätta alla stops after this many steps, whatever happens (a fix that never settles). */
const MAX_FIX_STEPS = 200;

export function dismissedOf(planId: string | null): string[] {
  const { plans } = useFloorMapStore.getState();
  return plans.find((p) => p.id === planId)?.viewSettings?.reviewDismissed ?? [];
}

const canvasSize = () => {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  return { width: canvas?.clientWidth || window.innerWidth, height: canvas?.clientHeight || window.innerHeight };
};

/** Frame what the finding is about and select it. A corner is framed round its gap, not along both walls. */
export function showFinding(f: Finding): void {
  const store = useFloorMapStore.getState();
  const { width, height } = canvasSize();
  const ends = (f.fix?.changes ?? []).flatMap((c) => {
    const l = c.updates.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
    const was = store.shapes.find((s) => s.id === c.id)?.coordinates as typeof l;
    if (!l || !was) return [];
    // The end that moves is the one whose coordinates differ.
    return l.x1 !== was.x1 || l.y1 !== was.y1 ? [{ x: l.x1 ?? 0, y: l.y1 ?? 0 }] : [{ x: l.x2 ?? 0, y: l.y2 ?? 0 }];
  });
  let view = null;
  if (f.kind === 'corner' && ends.length) {
    const r = mmToWorld(CORNER_VIEW_MM);
    const cx = ends.reduce((s, p) => s + p.x, 0) / ends.length;
    const cy = ends.reduce((s, p) => s + p.y, 0) / ends.length;
    const box = { id: 'review-box', type: 'line', coordinates: { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r } } as unknown as FloorMapShape;
    view = calculateFitToContent([box], width, height);
  } else {
    view = calculateFitToContent(store.shapes.filter((s) => f.shapeIds.includes(s.id)), width, height);
  }
  if (view) store.setViewState(view);
  store.setSelectedShapeIds(f.shapeIds);
}

const fixedText = (f: Finding) =>
  f.kind === 'corner' ? t('planReview.fixedCorner', 'Hörnet är slutet') : t('planReview.fixed', 'Rättat');

/** Right one finding: one Ångra step, said in a toast that offers it. */
export function fixFinding(f: Finding): void {
  if (!f.fix) return;
  execute('shapes.update', { label: f.fix.label, changes: f.fix.changes });
  toast.success(fixedText(f), { action: undoAction() });
}

/**
 * Right every finding of the kinds that only join what the drawing meant to join,
 * as ONE Ångra step. Read again after each: closing one corner can move the next.
 */
export function fixAll(planId: string | null): number {
  let count = 0;
  transaction(t('planReview.fixAllStep', 'Slut alla hörn'), () => {
    for (let i = 0; i < MAX_FIX_STEPS; i++) {
      const next = planReview(useFloorMapStore.getState().shapes, planId, dismissedOf(planId)).find(
        (f) => f.fix && FIX_ALL_KINDS.includes(f.kind)
      );
      if (!next?.fix) break;
      execute('shapes.update', { label: next.fix.label, changes: next.fix.changes });
      count++;
    }
  });
  if (count) toast.success(t('planReview.fixedAll', '{{count}} hörn slutna', { count }), { action: undoAction() });
  return count;
}

/** Leave a finding as it is: it is not listed again on this plan. */
export function dismissFinding(planId: string | null, id: string): void {
  const { plans, updatePlan } = useFloorMapStore.getState();
  const plan = plans.find((p) => p.id === planId);
  if (!plan || !planId) return;
  const reviewDismissed = [...new Set([...(plan.viewSettings?.reviewDismissed ?? []), id])];
  const viewSettings = { ...plan.viewSettings, reviewDismissed };
  updatePlan(planId, { viewSettings });
  void updatePlanInDB(planId, { viewSettings }, { quiet: true, silentFailure: true });
}
