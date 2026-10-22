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
import { v4 as uuidv4 } from 'uuid';
import { execute, transaction } from './core/commands';
import { commit } from './core/executor';
import { splitWallPatches, type WallSpan } from './geometry/wallSplit';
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
      description: i18n.t('phase.switchedOnHint', 'Stäng av under Visning för att se allt som vanligt.'),
    });
  }
}

/**
 * Rivs or Nytt on one stretch of a long wall (the kitchen's piece, not the
 * bathroom's): the wall is cut at the stretch's ends and only that piece gets
 * the phase. One undo step takes back both the cut and the phase.
 */
export function applyPhaseToPart(wallId: string, part: Pick<WallSpan, 'cut0' | 'cut1'>, phase: Phase): void {
  const shapes = useFloorMapStore.getState().shapes;
  const wall = shapes.find((s) => s.id === wallId);
  if (!wall) return;
  const label = i18n.t('phase.undoPart', 'Dela väggen och ändra fas');
  const pieceId = transaction(label, () => {
    const { patches, pieces } = splitWallPatches(wall, [part.cut0, part.cut1], shapes, uuidv4);
    if (patches.length) commit(label, patches);
    const piece = pieces.find((p) => Math.abs(p.t0 - Math.max(0, part.cut0)) < 1e-6) ?? pieces[0];
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === piece.id);
    if (fresh) applyPhase([fresh], phase);
    return piece.id;
  });
  useFloorMapStore.getState().setSelectedShapeIds([pieceId]);
}
