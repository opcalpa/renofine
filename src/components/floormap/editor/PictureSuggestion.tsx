/**
 * "Som bild hittar jag 7 rum": the picture rung offered where the line reader
 * gave up (VectorImportDialog's "none" state). It reads the page in the
 * background, says what it found and how sure the measures are, and lands the
 * rooms as a suggestion to adjust — one undo step, under Visning like any
 * import. Nothing is guessed silently: the scale's source is said out loud.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import type { VectorPage } from '@/lib/vectorPlan/readPdfPage';
import { storeDrawing } from '../utils/uploadPlanImage';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { commitVectorImport } from './vectorImport';
import { readPageAsPicture, type PictureCandidate } from './pictureImport';
import type { DrawingSource } from './VectorImportDialog';

interface Props {
  source: DrawingSource;
  page: VectorPage;
  projectId: string;
  viewCenter: () => { x: number; y: number };
  roomFallbackName: (n: number, kind?: 'balcony') => string;
  onDone: () => void;
  /** Said once the reading settles, so the dialog leads with a found plan instead of its "cannot read" line. */
  onRead: (found: boolean) => void;
}

export function PictureSuggestion({ source, page, projectId, viewCenter, roomFallbackName, onDone, onRead }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<'reading' | 'none' | PictureCandidate>('reading');
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState('reading');
    readPageAsPicture(source.bytes, source.pageNumber, page, source.name)
      .then((found) => {
        if (cancelled) return;
        setState(found ?? 'none');
        onRead(!!found);
      })
      .catch((error) => {
        console.error('Reading the page as a picture failed:', error);
        if (cancelled) return;
        setState('none');
        onRead(false);
      });
    return () => {
      cancelled = true;
    };
    // onRead is the dialog's setter; reading again on every render would cost seconds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, page]);

  if (state === 'none') return null;
  if (state === 'reading') {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="picture-reading">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('floormap.pictureImport.reading', 'Jag läser den som bild i stället, med rumsnamnen som står på den …')}
      </p>
    );
  }

  const found = state;
  const measures =
    found.scaleSource === 'written'
      ? t('floormap.pictureImport.scaleWritten', 'Måtten följer skalan som står på ritningen.')
      : found.scaleSource === 'roomAreas'
        ? t('floormap.pictureImport.scaleRooms', 'Måtten följer ytorna som står i rummen.')
        : found.scaleSource === 'totalArea'
          ? t('floormap.pictureImport.scaleTotal', 'Måtten följer lägenhetens yta som står på ritningen.')
          : t('floormap.pictureImport.scaleGuess', 'Måtten är gissade: sätt skalan efteråt genom att klicka på något du vet längden på.');

  const place = async () => {
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: 'picture_rooms' });
    setPlacing(true);
    let underlay: { storagePath: string; name: string; pageWidthPt: number; pageHeightPt: number } | undefined;
    try {
      const raster = await rasterizePdfPage(new File([source.bytes.slice()], source.name, { type: 'application/pdf' }), source.pageNumber, 2400);
      if (raster) {
        // The candidate is in pixels of the read page, so the layer's size is too.
        underlay = {
          storagePath: await storeDrawing(projectId, raster.file),
          name: raster.file.name,
          pageWidthPt: page.lines.width * found.pxPerPt,
          pageHeightPt: page.lines.height * found.pxPerPt,
        };
      }
    } catch (error) {
      console.error('Storing the picture underlay failed:', error);
    }
    const counts = commitVectorImport({
      candidate: found.candidate,
      labels: found.labels,
      viewCenter: viewCenter(),
      besideDrawn: true,
      underlay,
      undoLabel: t('floormap.pictureImport.undo', 'Rum ur ritningen som bild'),
      importName: source.name,
      roomFallbackName,
    });
    setPlacing(false);
    if (counts.movedBeside) toast.info(t('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
    toast.success(
      t('floormap.pictureImport.added', 'Lade in {{rooms}} rum och {{walls}} väggar som förslag. Dra i väggarna där de inte stämmer.', {
        rooms: counts.rooms,
        walls: counts.walls,
      })
    );
    onDone();
  };

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3" data-testid="picture-suggestion">
      <p className="text-sm">
        {t('floormap.pictureImport.found', 'Som bild hittar jag {{count}} rum: {{names}}.', {
          count: found.candidate.result.rooms.length,
          names: found.names.join(', '),
        })}{' '}
        {t('floormap.pictureImport.rough', 'Väggarna blir ungefärliga, ett förslag att justera.')} {measures}
      </p>
      <Button onClick={() => void place()} disabled={placing} data-testid="picture-import-confirm">
        {placing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {t('floormap.pictureImport.confirm', 'Lägg in {{count}} rum som förslag', { count: found.candidate.result.rooms.length })}
      </Button>
    </div>
  );
}
