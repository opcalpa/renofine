/**
 * A folder of drawings in "Ladda upp en ritning" (BACKLOG
 * drawings-folder-builds-the-twin, beslut 19 okt): ONE list saying what each
 * sheet is and what it adds, the ones that do not belong to the plan grey with
 * their reason, and ONE button. No ticks per sheet: the sheets then go in one
 * at a time through the same steps as a single drawing, in the list's order.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { SortedSheet } from '@/lib/vectorPlan/sheetRole';
import { useFloorMapStore } from '../store';
import { readFolder, type FolderFile, type FolderReading } from './folderSheets';

const shownName = (name: string) => name.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '');

/** What the sheet is and adds, in words: "golv i 9 rum", "4 väggvyer", "en annan version av planen". */
export function sheetWhat(t: TFunction, s: SortedSheet, baseRooms: number): string {
  const el = () => t('floormap.folderImport.el', '{{count}} lampor, uttag och brytare', { count: s.elSymbols });
  const floor = () =>
    baseRooms && s.floorRooms <= baseRooms
      ? t('floormap.folderImport.floorOf', 'golv i {{count}} av {{rooms}} rum', { count: s.floorRooms, rooms: baseRooms })
      : t('floormap.folderImport.floor', 'golv i {{count}} rum', { count: s.floorRooms });
  switch (s.why) {
    case 'base':
      return t('floormap.folderImport.base', 'grunden: väggar, rum, dörrar och fönster');
    case 'floor':
      return floor();
    case 'el':
      return el();
    case 'floorAndEl':
      return t('floormap.folderImport.floorAndEl', '{{floor}} och {{el}}', { floor: floor(), el: el() });
    case 'views':
      return t('floormap.folderImport.views', '{{count}} väggvyer, hängs på väggarna de visar', { count: s.views });
    case 'viewsNewVersion':
      return t('floormap.folderImport.viewsNewVersion', 'ny version av {{other}}: {{count}} väggvyer, hängs på väggarna de visar', { count: s.views, other: shownName(s.versionOf ?? '') });
    case 'viewsOlder':
      return t('floormap.folderImport.viewsOlder', 'en äldre version av {{other}}, som läses in i stället', { other: shownName(s.versionOf ?? '') });
    case 'viewsNoPlan':
      return t('floormap.folderImport.viewsNoPlan', '{{count}} väggvyer, men ingen plan att hänga dem på', { count: s.views });
    case 'detail':
      return t('floormap.folderImport.detail', 'en detaljritning utan rum eller väggvyer, hör inte till planen');
    case 'samePlan':
      return t('floormap.folderImport.samePlan', 'samma plan igen, inget nytt att lägga till');
    case 'otherVersion':
      return t('floormap.folderImport.otherVersion', 'en annan version av planen: väggarna skiljer sig från grunden, så den läggs inte in. Läs in den för sig om den är den nyaste.');
    case 'otherPlan':
      return t('floormap.folderImport.otherPlan', 'en annan plan: väggarna stämmer inte med grunden');
    case 'document':
      return t('floormap.folderImport.document', 'ett dokument med text, ingen ritning');
    case 'scan':
      return t('floormap.folderImport.scan', 'en skannad sida utan linjer att läsa');
    case 'picture':
      return t('floormap.folderImport.picture', 'en bild: läs in den för sig om den är en plan');
  }
}

export function FolderImportDialog({
  files,
  onStart,
  onCancel,
}: {
  files: FolderFile[] | null;
  /** The sheets that go in, in order, and the ones left out with their reason. */
  onStart: (reading: FolderReading) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [reading, setReading] = useState<FolderReading | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);

  useEffect(() => {
    setReading(null);
    setProgress(null);
    if (!files) return;
    let stop = false;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    void readFolder(
      files,
      shapes.filter((s) => s.planId === currentPlanId),
      (done, total, name) => !stop && setProgress({ done, total, name }),
      () => stop,
    )
      .then((r) => !stop && setReading(r))
      .catch((error) => {
        console.error('Reading the folder failed:', error);
        if (!stop) onCancel();
      });
    return () => {
      stop = true;
    };
  }, [files, onCancel]);

  const inGoing = reading?.sheets.filter((s) => s.goesIn) ?? [];
  const base = inGoing.find((s) => s.role === 'base');

  return (
    <Dialog open={files !== null} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent size="xl" className="md:max-h-[calc(100vh-14rem)]" data-testid="folder-import-dialog">
        <DialogHeader>
          <DialogTitle>{t('floormap.folderImport.title', '{{count}} ritningar', { count: files?.length ?? 0 })}</DialogTitle>
          <DialogDescription>
            {reading
              ? base
                ? t('floormap.folderImport.intro', 'Så här bygger de planen tillsammans. Grunden läggs in först, sedan de andra bladen ett i taget, i den här ordningen.')
                : t('floormap.folderImport.introOnto', 'Så här lägger de sig på planen du har, ett blad i taget, i den här ordningen.')
              : t('floormap.folderImport.introReading', 'Jag läser varje blad på din dator för att se vad det är och vad det tillför.')}
          </DialogDescription>
        </DialogHeader>

        {!reading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground" data-testid="folder-import-reading">
            <Loader2 className="h-4 w-4 animate-spin" />
            {progress && progress.name
              ? t('floormap.folderImport.reading', 'Läser {{n}} av {{total}}: {{name}} …', { n: progress.done + 1, total: progress.total, name: shownName(progress.name) })
              : t('floormap.folderImport.readingStart', 'Läser ritningarna …')}
          </div>
        ) : (
          // mb-6: the sticky footer's negative margin would otherwise hide the last row under the buttons.
          <ol className="mb-6 max-h-[45vh] min-w-0 divide-y overflow-y-auto overflow-x-hidden border-y text-sm" data-testid="folder-import-list">
            {reading.sheets.map((s) => {
              const step = s.goesIn ? inGoing.indexOf(s) + 1 : null;
              return (
                <li key={s.index} className={`flex items-baseline gap-3 py-2 ${s.goesIn ? '' : 'text-muted-foreground'}`} data-testid="folder-import-sheet" data-goes-in={s.goesIn ? 'true' : 'false'}>
                  <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{step ?? ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${s.role === 'base' ? 'font-medium' : ''}`}>{shownName(s.name)}</span>
                    <span className="block break-words text-xs text-muted-foreground">{sheetWhat(t, s, reading.baseRooms)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <DialogFooter className="sticky bottom-0 z-10 -mx-4 -mb-4 border-t bg-card px-4 pb-4 pt-3 md:-mx-6 md:-mb-6 md:px-6 md:pb-6">
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel', 'Avbryt')}
          </Button>
          <Button onClick={() => reading && onStart(reading)} disabled={!reading || inGoing.length === 0} data-testid="folder-import-start">
            {base
              ? t('floormap.folderImport.startBase', 'Lägg in grunden först')
              : t('floormap.folderImport.start', 'Lägg in {{count}} blad, ett i taget', { count: inGoing.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
