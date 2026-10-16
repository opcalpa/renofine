/**
 * "Som bild hittar jag 7 rum": the picture rung offered where the line reader
 * gave up (VectorImportDialog's "none" state). The dialog reads the page;
 * this says what it found and how sure the measures are, and lands the
 * rooms as a suggestion to adjust — one undo step, under Visning like any
 * import. Nothing is guessed silently: the scale's source is said out loud.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import type { VectorPage } from '@/lib/vectorPlan/readPdfPage';
import { storeDrawing } from '../utils/uploadPlanImage';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { commitVectorImport } from './vectorImport';
import type { PictureCandidate } from './pictureImport';
import type { DrawingSource } from './VectorImportDialog';

interface Props {
  source: DrawingSource;
  page: VectorPage;
  projectId: string;
  viewCenter: () => { x: number; y: number };
  roomFallbackName: (n: number, kind?: 'balcony') => string;
  onDone: () => void;
  /** The page read as a picture, by the dialog (it decides the ladder's rung on it). */
  found: PictureCandidate;
}

export function PictureSuggestion({ source, page, projectId, viewCenter, roomFallbackName, onDone, found }: Props) {
  const { t } = useTranslation();
  const [placing, setPlacing] = useState(false);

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
