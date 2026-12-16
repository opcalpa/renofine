/**
 * "Som i originalet" in the menu of a wall or an opening in a copy that differs from its original (Carl 16 dec): the
 * selected parts go back to the original's measures as one undo step, and nothing else on the drawing is touched. The
 * row says the original's measure; the ghost on the sheet shows where it stood.
 */
import { useTranslation } from 'react-i18next';
import { History } from 'lucide-react';
import { toast } from 'sonner';
import { useFloorMapStore } from '../../store';
import { commit, undo } from '../core/executor';
import { originalPatches } from './originalParts';
import { originalMeasure } from './originalLabel';
import { useOriginalGhosts } from './useOriginals';

export function OriginalMenuRow({ className, onDone }: { className: string; onDone?: () => void }) {
  const { t } = useTranslation();
  const ghosts = useOriginalGhosts();
  if (!ghosts.length) return null;
  const one = ghosts.length === 1 ? ghosts[0] : null;

  const back = () => {
    const shapes = useFloorMapStore.getState().shapes;
    const patches = originalPatches(ghosts, shapes);
    if (!patches.length) return;
    commit(t('floormap.original.undo', 'Som i originalet'), patches);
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
          removed || added
            ? t('floormap.original.doneOpenings', 'Öppningar tillbaka: {{added}}, borttagna: {{removed}}', { added, removed })
            : undefined,
        action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
      },
    );
    onDone?.();
  };

  return (
    <button
      className={className}
      data-testid="original-back"
      title={t('floormap.original.hint', 'Måtten från ritningen du kopierade. Inget annat på ritningen ändras.')}
      onClick={back}
    >
      <History className="h-4 w-4" />
      <span className="min-w-0 whitespace-normal">
        {one?.kind === 'wall'
          ? t('floormap.original.rowWall', 'Väggen som i originalet, med dörrar och fönster')
          : one
            ? t('floormap.original.rowOne', 'Som i originalet ({{label}})', { label: originalMeasure(t, one) })
            : t('floormap.original.rowMany', 'Som i originalet ({{count}} delar)', { count: ghosts.length })}
      </span>
    </button>
  );
}
