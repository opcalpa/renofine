import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Loader2 } from 'lucide-react';
import { Tile } from '@/components/shared/Tile';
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
export function ImportReviewTile({ run, opening, onOpen }: ImportReviewTileProps) {
  const { t, i18n } = useTranslation();
  const when = new Date(run.createdAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  return (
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
    />
  );
}
