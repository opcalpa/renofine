/**
 * "Vad ska hända med filerna?" — shown when a folder is dropped on a project
 * page. Two honest destinations: let Renaida read them into the project's data
 * (rooms/tasks/purchases/plans), or just file them in the archive.
 *
 * `whitespace-normal` sits on the inner span, NOT on the Button, and that
 * placement is the whole fix (Carl, 2026-09-03: the hint ran off the right edge
 * and the modal had to be scrolled sideways).
 *
 * `Button`'s base class carries `whitespace-nowrap`. Adding `whitespace-normal`
 * to the same element does nothing: Tailwind emits `.whitespace-normal` BEFORE
 * `.whitespace-nowrap` in the stylesheet, so at equal specificity nowrap wins
 * no matter what order you write the classes in — the same cascade trap as the
 * `max-w-*`-on-DialogContent one in CLAUDE.md. On a CHILD element it wins
 * outright, because a declaration on the element always beats an inherited one.
 *
 * `min-w-0` is the other half — a flex child will not wrap until it may shrink.
 */

import { useTranslation } from 'react-i18next';
import { FolderArchive, PencilRuler, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export type DropTargetChoice = 'renaida' | 'files' | 'planner';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileCount: number;
  onChoose: (choice: DropTargetChoice) => void;
  /** A few drawings or pictures: offer to open them in the planner first. */
  offerPlanner?: boolean;
}

export function DropTargetChoiceDialog({ open, onOpenChange, fileCount, onChoose, offerPlanner = false }: Props) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>
            {t('folderDrop.target.title', '{{count}} filer släppta', { count: fileCount })}
          </DialogTitle>
          <DialogDescription>
            {t('folderDrop.target.description', 'Vad vill du att jag gör med dem?')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          {offerPlanner && (
            <Button
              variant="outline"
              className="h-auto justify-start gap-3 py-4 text-left"
              onClick={() => { onChoose('planner'); onOpenChange(false); }}
              data-testid="drop-choice-planner"
            >
              <PencilRuler className="h-5 w-5 shrink-0 text-primary" />
              <span className="flex min-w-0 flex-col gap-0.5 whitespace-normal">
                <span className="font-medium">{t('folderDrop.target.planner', 'Öppna i ritverktyget')}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {t('folderDrop.target.plannerHint', 'En fil i taget: ritverktyget säger om det är en planritning, en väggvy eller en bild, och du väljer vad som läggs in.')}
                </span>
              </span>
            </Button>
          )}
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 py-4 text-left"
            onClick={() => { onChoose('renaida'); onOpenChange(false); }}
          >
            <Sparkles className="h-5 w-5 shrink-0 text-primary" />
            <span className="flex min-w-0 flex-col gap-0.5 whitespace-normal">
              <span className="font-medium">{t('folderDrop.target.renaida', 'Läs in med Renaida')}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {t('folderDrop.target.renaidaHint', 'Kvitton blir inköp, offerter blir arbeten, ritningar hamnar i planritaren. Filerna sparas också.')}
              </span>
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 py-4 text-left"
            onClick={() => { onChoose('files'); onOpenChange(false); }}
          >
            <FolderArchive className="h-5 w-5 shrink-0 text-primary" />
            <span className="flex min-w-0 flex-col gap-0.5 whitespace-normal">
              <span className="font-medium">{t('folderDrop.target.files', 'Bara spara i Filer')}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {t('folderDrop.target.filesHint', 'Sorteras i rätt mapp — inget läggs till i projektets data.')}
              </span>
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
