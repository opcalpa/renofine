/**
 * "Som i originalet" (Carl 16 dec): the selected walls and openings of a copy back to their original's measures as one
 * step, with Ångra; nothing else on the drawing is touched. Offered last under "Tidigare" (earlier/EarlierMenuRow.tsx).
 */
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { useFloorMapStore } from '../../store';
import { commit, undo } from '../core/executor';
import { originalPatches, type OriginalGhost } from './originalParts';
import { originalMeasure } from './originalLabel';

/** The row's words: what going back gives. */
export function backToOriginalText(t: TFunction, ghosts: OriginalGhost[]): string {
  const one = ghosts.length === 1 ? ghosts[0] : null;
  if (one?.kind === 'wall') return t('floormap.original.rowWall', 'Väggen som i originalet, med dörrar och fönster');
  if (one) return t('floormap.original.rowOne', 'Som i originalet ({{label}})', { label: originalMeasure(t, one) });
  return t('floormap.original.rowMany', 'Som i originalet ({{count}} delar)', { count: ghosts.length });
}

export function backToOriginal(t: TFunction, ghosts: OriginalGhost[]): void {
  const patches = originalPatches(ghosts, useFloorMapStore.getState().shapes);
  if (!patches.length) return;
  commit(t('floormap.original.undo', 'Som i originalet'), patches);
  const one = ghosts.length === 1 ? ghosts[0] : null;
  const removed = patches.filter((p) => p.op === 'remove').length;
  const added = patches.filter((p) => p.op === 'add').length;
  toast.success(
    one?.kind === 'wall'
      ? t('floormap.original.doneWall', 'Väggen är som i originalet')
      : one
        ? t('floormap.original.doneOne', 'Som i originalet: {{label}}', { label: originalMeasure(t, one) })
        : t('floormap.original.doneMany', '{{count}} delar som i originalet', { count: ghosts.length }),
    {
      description:
        removed || added ? t('floormap.original.doneOpenings', 'Öppningar tillbaka: {{added}}, borttagna: {{removed}}', { added, removed }) : undefined,
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    },
  );
}
