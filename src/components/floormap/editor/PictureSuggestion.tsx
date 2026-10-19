/**
 * "Som bild hittar jag 7 rum": the picture rung offered where the line reader
 * gave up (VectorImportDialog's "none" state). The dialog reads the page;
 * this says what it found and how sure the measures are, and lands the
 * rooms as a suggestion to adjust — one undo step, under Visning like any
 * import. Nothing is guessed silently: the scale's source is said out loud.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { openImportQuestions } from './ImportQuestionsPanel';
import { commitVectorImport, previewVectorImport, stageVectorImport } from './vectorImport';
import { importIsSure } from '@/lib/vectorPlan/importConfidence';
import { useEditorUiStore } from './state/uiStore';
import type { PictureCandidate } from './pictureImport';
import { useFloorMapStore } from '../store';
import { importsOnPlan } from './importMerge';
import { removeImportFromPlan } from './removeImport';
import { Checkbox } from '@/components/ui/checkbox';
import i18n from '@/i18n/config';

interface Props {
  /** The drawing's file name: the import's name, and how an earlier copy is found. */
  name: string;
  /** Store the read picture and give its storage path, for the underlay; null = no underlay. */
  storeUnderlay: () => Promise<string | null>;
  viewCenter: () => { x: number; y: number };
  roomFallbackName: (n: number, kind?: 'balcony') => string;
  onDone: () => void;
  /** The page read as a picture, by the dialog (it decides the ladder's rung on it). */
  found: PictureCandidate;
  /** The flat's area stated on the sheet; null when none. */
  writtenM2: number | null;
}

/** After a guessed scale: one click from the toast to measuring something on the picture under the rooms. */
function askForScale(storagePath: string) {
  const layer = [...useFloorMapStore.getState().shapes].reverse().find((sh) => sh.type === 'image' && sh.imageUrl === storagePath);
  if (!layer) return;
  toast(i18n.t('floormap.pictureImport.scaleNow', 'Måtten är gissade. Klicka på något du vet längden på, så stämmer allt.'), {
    duration: 12000,
    action: {
      label: i18n.t('floormap.pictureImport.scaleAction', 'Sätt skalan'),
      onClick: () => {
        useFloorMapStore.getState().setSelectedShapeIds([layer.id]);
        useFloorMapStore.getState().setActiveTool('calibrate');
      },
    },
  });
}

/** The same drawing (by file name) already on the plan: replaced by default, never a second copy beside it. */
function earlierImport(name: string) {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return importsOnPlan(shapes, currentPlanId).find((i) => i.name === name);
}

export function PictureSuggestion({ name, storeUnderlay, viewCenter, roomFallbackName, onDone, found, writtenM2 }: Props) {
  const { t } = useTranslation();
  const [placing, setPlacing] = useState(false);
  const [earlier] = useState(() => earlierImport(name));
  const [replace, setReplace] = useState(true);
  // Every room named and the area near the written one (Lazuli): one sweep. Otherwise rooms first, then stage by stage.
  const sure = importIsSure({ rooms: found.indoorRooms, named: found.namedIndoor, foundM2: found.totalM2, writtenM2, roomMisses: found.roomMisses });

  // What else comes with the rooms, said before anything lands (blind review 19 okt: only rooms were named).
  const openings = useMemo(() => previewVectorImport(found.candidate, found.labels, roomFallbackName).found, [found, roomFallbackName]);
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
    if (earlier && replace) removeImportFromPlan(earlier, t('floormap.vectorImport.replaceStep', 'Ersätt ritningen'));
    let underlay: { storagePath: string; name: string; pageWidthPt: number; pageHeightPt: number } | undefined;
    try {
      const storagePath = await storeUnderlay();
      // The candidate is in pixels of the read picture, so the layer's size is too.
      if (storagePath) underlay = { storagePath, name, pageWidthPt: found.sheet.width, pageHeightPt: found.sheet.height };
    } catch (error) {
      console.error('Storing the picture underlay failed:', error);
    }
    const importOptions = {
      candidate: found.candidate,
      labels: found.labels,
      viewCenter: viewCenter(),
      besideDrawn: true,
      underlay,
      undoLabel: t('floormap.pictureImport.undo', 'Rum ur ritningen som bild'),
      importName: name,
      roomFallbackName,
    };
    if (!sure) {
      const staged = stageVectorImport(importOptions);
      setPlacing(false);
      useEditorUiStore.getState().setImportPreview(staged.preview.walls.length ? staged.preview : null);
      useEditorUiStore.getState().setImportStages({ name, rooms: found.candidate.result.rooms.length, stages: staged.stages });
      if (staged.movedBeside) toast.info(t('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
      onDone();
      return;
    }
    const counts = commitVectorImport(importOptions);
    openImportQuestions();
    setPlacing(false);
    if (counts.movedBeside) toast.info(t('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
    toast.success(
      t('floormap.pictureImport.added', 'Lade in {{rooms}} rum och {{walls}} väggar som förslag. Dra i väggarna där de inte stämmer.', {
        rooms: counts.rooms,
        walls: counts.walls,
      })
    );
    // Guessed measures are said again where they can be fixed (blind review 19 okt: the dialog said it once, then nothing).
    if (found.scaleSource === 'guess' && underlay) askForScale(underlay.storagePath);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3" data-testid="picture-suggestion">
      <p className="text-sm">
        {t('floormap.pictureImport.found', 'Som bild hittar jag {{count}} rum: {{names}}.', {
          count: found.candidate.result.rooms.length,
          names: found.names.join(', '),
        })}{' '}
        {openings.doors + openings.windows > 0 &&
          t('floormap.pictureImport.openings', 'I väggarna: {{doors}} dörrar och {{windows}} fönster.', { doors: openings.doors, windows: openings.windows }) + ' '}
        {t('floormap.pictureImport.rough', 'Väggarna blir ungefärliga, ett förslag att justera.')} {measures}
      </p>
      {earlier && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={replace} onCheckedChange={(v) => setReplace(v === true)} disabled={placing} data-testid="picture-import-replace" />
          {t('floormap.vectorImport.replaceEarlier', 'Ersätt "{{name}}" som redan ligger på planen', { name: earlier.name ?? name })}
        </label>
      )}
      <Button onClick={() => void place()} disabled={placing} data-testid="picture-import-confirm">
        {placing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {sure
          ? t('floormap.pictureImport.confirm', 'Lägg in {{count}} rum som förslag', { count: found.candidate.result.rooms.length })
          : t('floormap.vectorImport.confirmStaged', 'Lägg in {{rooms}} rum, väggarna får du se först', { rooms: found.candidate.result.rooms.length })}
      </Button>
    </div>
  );
}
