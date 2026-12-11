/**
 * "Dela" and "Slå ihop" on a worktop (Carl 11 dec: it must work in every view): one place for the plan, the wall view
 * and 3D, so the cut, the message and Ångra are the same wherever the worktop is clicked.
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { execute } from '../editor/core/commands';
import { undo } from '../editor/core/executor';
import { joinWorktops, piecesAtJoints, type SceneWorktop } from '../3d/utils/sceneWorktops';

export { piecesAtJoints };
import { openWorktopDetails } from './openDetails';

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');
const undoAction = () => ({ label: i18n.t('common.undo', 'Ångra'), onClick: () => undo() });

/** Anything to cut or join on this piece. */
export const canCutOrJoin = (all: SceneWorktop[], w: SceneWorktop) => w.joints.length > 0 || piecesAtJoints(all, w).length > 0;

/** Cut the piece at the place nearest `fromLeftMM` (through every row under it); the left piece stays open. */
export function cutWorktop(w: SceneWorktop, fromLeftMM: number): boolean {
  const j = [...w.joints].sort((p, q) => Math.abs(p.fromLeftMM - fromLeftMM) - Math.abs(q.fromLeftMM - fromLeftMM))[0];
  if (!j) return false;
  execute('worktop.split', { cuts: j.cuts, label: i18n.t('worktop3d.splitUndo', 'Dela bänkskivan') });
  openWorktopDetails(j.cuts.flatMap((c) => c.leftIds));
  toast.success(
    i18n.t('worktop3d.splitDone', 'Två skivor: {{a}} och {{b}} mm. Klicka på en av dem för att ändra den.', { a: fmt(j.fromLeftMM), b: fmt(w.length - j.fromLeftMM) }),
    { action: undoAction() }
  );
  return true;
}

/** Join two pieces at the joint between them; the joined top stays open. */
export function joinPieces(a: SceneWorktop, b: SceneWorktop): boolean {
  const parts = joinWorktops(a, b);
  if (!parts) return false;
  execute('worktop.join', { parts, label: i18n.t('worktop3d.joinUndo', 'Slå ihop bänkskivan') });
  openWorktopDetails(parts.flatMap((p) => p.ids));
  toast.success(i18n.t('worktop3d.joinDone', 'En skiva igen: {{mm}} mm', { mm: fmt(a.length + b.length) }), { action: undoAction() });
  return true;
}
