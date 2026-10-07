import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, History, Loader2, MoreHorizontal, Trash2 } from 'lucide-react';
import { Tile } from '@/components/shared/Tile';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { listImportRuns, type ImportRunSummary } from '@/services/agent/importRuns';

/** The project's import runs, re-read when `reloadKey` changes. */
export function useImportRuns(projectId: string, reloadKey?: number): ImportRunSummary[] {
  const [runs, setRuns] = useState<ImportRunSummary[]>([]);
  useEffect(() => {
    if (!projectId) return;
    void listImportRuns(projectId).then(setRuns);
  }, [projectId, reloadKey]);
  return runs;
}

interface ImportReviewTileProps {
  run: ImportRunSummary;
  opening: boolean;
  onOpen: (run: ImportRunSummary) => void;
  /** The run list ("Tidigare importer"). */
  onShowHistory?: () => void;
  /** Throw the run away. Asked first; the files stay in Files either way. */
  onDiscard?: (run: ImportRunSummary) => Promise<void>;
}

/**
 * "Att stämma av" — an import that is read and waiting for the person.
 *
 * It used to be a green button floating above the Files page ("Importer ·
 * 1 väntar"), outside the page frame and easy to read as decoration. A reading
 * of 39 receipts waiting for answers is the most expensive thing on the page
 * to leave lying, so it sits first among the tiles and disappears once the
 * run is applied or thrown away.
 */
export function ImportReviewTile({ run, opening, onOpen, onShowHistory, onDiscard }: ImportReviewTileProps) {
  const { t, i18n } = useTranslation();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const when = new Date(run.createdAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  return (
    <div className="relative min-w-0">
    <Tile
      tone="attention"
      icon={opening ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock className="h-3.5 w-3.5" />}
      kicker={t('importRuns.tileKicker', 'Att stämma av')}
      value={t('importRuns.tilePurchases', '{{count}} inköp', { count: run.purchaseCount })}
      sub={
        run.flaggedCount > 0
          ? t('importRuns.tileSubFlagged', 'Import {{when}} · {{count}} behöver din blick', {
              when,
              count: run.flaggedCount,
            })
          : t('importRuns.tileSub', 'Import {{when}} · {{files}} filer lästa', { when, files: run.filesRead })
      }
      hint={t('importRuns.tileHint', 'Stäm av →')}
      onClick={() => onOpen(run)}
      className="h-full pr-10"
    />
    {/* Beside the tile, not in it: the tile is a button, and a menu inside a
        button is two clicks fighting over one target. Kasta lives here and
        on the run list — never on the review's own Avbryt, which saves. */}
    {(onShowHistory || onDiscard) && (
      <div className="absolute right-2 top-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t('importRuns.tileMenu', 'Fler val för importen')}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onShowHistory && (
              <DropdownMenuItem onClick={onShowHistory}>
                <History className="mr-2 h-4 w-4" />
                {t('importRuns.history', 'Tidigare importer')}
              </DropdownMenuItem>
            )}
            {onDiscard && (
              <>
                {onShowHistory && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setConfirmDiscard(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  {t('importRuns.discardAction', 'Kasta importen…')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )}
    {onDiscard && (
      <AlertDialog open={confirmDiscard} onOpenChange={(o) => !discarding && setConfirmDiscard(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('importRuns.discardTitle', 'Kasta importen?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                'importRuns.discardBody',
                'Granskningen av {{count}} inköp försvinner och inget av det läggs in i projektet. Filerna ligger kvar i Filer.',
                { count: run.purchaseCount },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={discarding}>{t('common.cancel', 'Avbryt')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={discarding}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.preventDefault();
                setDiscarding(true);
                try {
                  await onDiscard(run);
                  setConfirmDiscard(false);
                } finally {
                  setDiscarding(false);
                }
              }}
            >
              {discarding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('importRuns.discardConfirm', 'Kasta')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )}
    </div>
  );
}
