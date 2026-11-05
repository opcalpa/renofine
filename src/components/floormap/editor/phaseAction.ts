/**
 * Setting what happens to shapes in the ombyggnad (befintligt, rivs, nytt):
 * one undo step for all of them, from the details row, the right-click menu or
 * the wall's bar alike. Picking Rivs or Nytt on a plan without fasning switches
 * it on, or the choice would change nothing you can see.
 */

import i18n from '@/i18n/config';
import { toast } from 'sonner';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';
import type { WallSpan } from './geometry/wallSplit';
import { onWallPart } from './wallPartAction';
import { isPhaseable, phaseUpdates, type Phase } from './phase';
import { isPhasingOn, setPlanPhasing } from './phaseState';

export function applyPhase(shapes: FloorMapShape[], phase: Phase): void {
  const ids = new Set(shapes.filter(isPhaseable).map((s) => s.id));
  if (!ids.size) return;
  const fresh = useFloorMapStore.getState().shapes.filter((s) => ids.has(s.id));
  execute('shapes.update', {
    label: i18n.t('phase.undo', 'Ändra fas'),
    changes: fresh.map((s) => ({ id: s.id, updates: phaseUpdates(s, phase) })),
  });
  if (phase !== 'existing' && !isPhasingOn()) {
    setPlanPhasing(true);
    toast.success(i18n.t('phase.switchedOn', 'Ritningen visar nu vad som rivs och vad som är nytt'), {
      description: i18n.t('phase.switchedOnHint', 'Stäng av under Visa överst för att se allt som vanligt.'),
    });
  }
}

/**
 * Rivs or Nytt on one stretch of a long wall (the kitchen's piece, not the
 * bathroom's): the wall is cut at the stretch's ends and only that piece gets
 * the phase. One undo step takes back both the cut and the phase.
 */
export function applyPhaseToPart(wallId: string, part: Pick<WallSpan, 'cut0' | 'cut1'>, phase: Phase): void {
  onWallPart(wallId, part, i18n.t('phase.undoPart', 'Dela väggen och ändra fas'), (piece) => applyPhase([piece], phase));
}
