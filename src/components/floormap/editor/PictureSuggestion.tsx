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
import { planAreas } from '../utils/planAreas';
import { transaction, undo } from './core/executor';
import { markMeasuresGuessed } from './measuresGuessed';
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

/** Words that say a picture shows one storey, not the whole home (beslut D, nattkö 20 okt). */
const ONE_FLOOR = /(övre hall|övervåning|nedervåning|entréplan|entreplan|bottenplan|sutteräng|källare|vind|våning|plan\s*\d|\d\s*tr(appa|\.)?\b)/iu;

function showsOneFloor(fileName: string, names: string[]): boolean {
  return [fileName, ...names].some((text) => ONE_FLOOR.test(text));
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

type ImportOptions = Parameters<typeof commitVectorImport>[0];

/** The boarea of the shapes an import added, as the legend measures it. */
function addedBoarea(before: Set<string>): number {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return planAreas(shapes.filter((sh) => !before.has(sh.id)), currentPlanId).boaM2;
}

const TRIAL = Symbol('trial import');

/**
 * The boarea an import lands at, from a trial import rolled back at once: the rooms grow to their walls'
 * inner faces only when they land, and the boarea counts the interior walls, so neither is known before
 * (ho01 at 128 m² landed at 145 when the picture's rooms alone were made 128).
 */
function trialBoarea(options: ImportOptions): number {
  const before = new Set(useFloorMapStore.getState().shapes.map((sh) => sh.id));
  let boa = 0;
  try {
    transaction('trial import', () => {
      commitVectorImport(options);
      boa = addedBoarea(before);
      throw TRIAL;
    });
  } catch (error) {
    if (error !== TRIAL) throw error;
  }
  return boa;
}

const tr = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

/** What a picture's rooms are laid in from: the same whether at the read scale or again at a given area. */
interface Landing {
  found: PictureCandidate;
  name: string;
  storagePath: string | null;
  viewCenter: () => { x: number; y: number };
  roomFallbackName: (n: number, kind?: 'balcony') => string;
  writtenM2: number | null;
}

/**
 * Lay the picture's rooms in. With no area given and a guessed scale, the rooms go in first and the
 * dock asks for the home's area beside them (beslut 5 nov: a question asked before anything shows is
 * skipped, blind review 4 nov); the answer lays them in again at that size, one Ångra step each.
 */
function landPicture(l: Landing, givenM2: number | null, staged = false, typed = true): void {
  let read = (givenM2 && l.found.withTotalM2?.(givenM2)) || l.found;
  // The candidate is in pixels of the read picture, so the layer's size is too.
  const underlay = l.storagePath ? { storagePath: l.storagePath, name: l.name, pageWidthPt: read.sheet.width, pageHeightPt: read.sheet.height } : undefined;
  const optionsFor = (r: PictureCandidate): ImportOptions => ({
    candidate: r.candidate,
    labels: r.labels,
    viewCenter: l.viewCenter(),
    besideDrawn: true,
    underlay,
    undoLabel: tr('floormap.pictureImport.undo', 'Rum ur ritningen som bild'),
    importName: l.name,
    roomFallbackName: l.roomFallbackName,
  });
  // The given area is the boarea: measured on a trial import and read once more at the area that lands on it.
  if (givenM2 && read !== l.found) {
    // Without the underlay: a layer landing opens its next steps, and the trial's would be left behind empty.
    const landed = trialBoarea({ ...optionsFor(read), underlay: undefined });
    if (landed > 0 && Math.abs(landed - givenM2) / givenM2 > 0.02) read = l.found.withTotalM2?.((givenM2 * givenM2) / landed) ?? read;
  }
  const guessed = read.scaleSource === 'guess' && !givenM2;
  const asksArea = guessed && !!l.found.withTotalM2;
  // Guessed measures are never sure: the rooms are shown and the area asked before the walls go in.
  // Laid in again at a given area, it keeps the rhythm it started in: the walls are still asked about (blind review 5 nov).
  const sure = !staged && !asksArea && importIsSure({ rooms: l.found.indoorRooms, named: l.found.namedIndoor, foundM2: l.found.totalM2, writtenM2: l.writtenM2, roomMisses: l.found.roomMisses });
  const importOptions = optionsFor(read);
  const before = new Set(useFloorMapStore.getState().shapes.map((sh) => sh.id));
  const sayArea = () => {
    // An area read off the picture is not said back: the suggestion already said the measures follow it.
    if (!givenM2 || !typed) return;
    // Said back as the legend measures it, on the import's own shapes (blind review 19 okt: the legend summed
    // the demo's plan and the garage too, and 128 read as 197,8).
    toast.info(tr('floormap.pictureImport.areaKept', 'Bostaden blev ≈ {{boa}} m² boarea (du skrev {{given}} m²).', { boa: Math.round(addedBoarea(before)), given: givenM2 }));
  };
  const beside = (movedBeside?: boolean) => {
    if (movedBeside) toast.info(tr('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
  };
  markMeasuresGuessed(guessed);

  if (!sure) {
    const staged = stageVectorImport(importOptions);
    const ui = useEditorUiStore.getState();
    ui.setImportPreview(staged.preview.walls.length ? staged.preview : null);
    ui.setImportStages({
      name: l.name,
      rooms: read.candidate.result.rooms.length,
      stages: staged.stages,
      roomFloors: staged.roomFloors,
      askArea: asksArea
        ? {
            oneFloor: showsOneFloor(l.name, l.found.names),
            before,
            apply: (m2: number) => {
              analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: 'stage_rooms_area', area_given: true });
              undo();
              useEditorUiStore.getState().setImportStages(null);
              useEditorUiStore.getState().setImportPreview(null);
              landPicture(l, m2, true);
            },
          }
        : undefined,
    });
    beside(staged.movedBeside);
    sayArea();
    return;
  }
  const counts = commitVectorImport(importOptions);
  openImportQuestions();
  beside(counts.movedBeside);
  toast.success(
    tr('floormap.pictureImport.added', 'Lade in {{rooms}} rum och {{walls}} väggar som förslag. Dra i väggarna där de inte stämmer.', {
      rooms: counts.rooms,
      walls: counts.walls,
    })
  );
  sayArea();
  // Guessed with no area to ask for: said again where it can be fixed (blind review 19 okt).
  if (guessed && l.storagePath) askForScale(l.storagePath);
}

export function PictureSuggestion({ name, storeUnderlay, viewCenter, roomFallbackName, onDone, found, writtenM2 }: Props) {
  const { t } = useTranslation();
  const [placing, setPlacing] = useState(false);
  // A guessed scale asks for the home's area, which every listing states (held-out 19 okt: 12 of 12 pictures had none),
  // once the rooms are on the plan (beslut 5 nov).
  const asksArea = found.scaleSource === 'guess' && !!found.withTotalM2;
  const [earlier] = useState(() => earlierImport(name));
  const [replace, setReplace] = useState(true);
  // Every room named and the area near the written one (Lazuli): one sweep. Otherwise rooms first, then stage by stage.
  const sure = !asksArea && importIsSure({ rooms: found.indoorRooms, named: found.namedIndoor, foundM2: found.totalM2, writtenM2, roomMisses: found.roomMisses });

  // What else comes with the rooms, said before anything lands (blind review 19 okt: only rooms were named).
  const openings = useMemo(() => previewVectorImport(found.candidate, found.labels, roomFallbackName).found, [found, roomFallbackName]);
  const measures =
    found.scaleSource === 'written'
      ? t('floormap.pictureImport.scaleWritten', 'Måtten följer skalan som står på ritningen.')
      : found.scaleSource === 'roomAreas'
        ? t('floormap.pictureImport.scaleRooms', 'Måtten följer ytorna som står i rummen.')
        : found.scaleSource === 'totalArea'
          ? t('floormap.pictureImport.scaleTotal', 'Måtten följer lägenhetens yta som står på ritningen.')
          : asksArea
            ? t('floormap.pictureImport.scaleAskAfter', 'Bilden säger inte hur stor bostaden är. När rummen ligger på planen frågar jag om ytan, så stämmer måtten.')
            : t('floormap.pictureImport.scaleGuess', 'Måtten är gissade: sätt skalan efteråt genom att klicka på något du vet längden på.');

  const place = async () => {
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: 'picture_rooms', area_given: false });
    setPlacing(true);
    // After the spinner has shown: storing and reading take seconds on a large picture.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (earlier && replace) removeImportFromPlan(earlier, t('floormap.vectorImport.replaceStep', 'Ersätt ritningen'));
    let storagePath: string | null = null;
    try {
      storagePath = await storeUnderlay();
    } catch (error) {
      console.error('Storing the picture underlay failed:', error);
    }
    // An area written on the picture is the boarea, as one typed by hand is (Gotlandsgatan 11 dec: 64 m² in the
    // listing landed as 72,6 m² of floor when it was spread over the rooms' open floor only).
    const written = found.scaleSource === 'totalArea' ? found.writtenTotalM2 ?? null : null;
    landPicture({ found, name, storagePath, viewCenter, roomFallbackName, writtenM2 }, written, false, !written);
    setPlacing(false);
    onDone();
  };

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3" data-testid="picture-suggestion">
      <p className="text-sm">
        {found.nameless ? t('floormap.pictureImport.foundNameless', 'Bilden har inga rumsnamn, men väggarna sluter {{count}} rum. De heter Rum 1, Rum 2 och så vidare tills du döper dem: dubbelklicka på ett rum efteråt.', {
          count: found.candidate.result.rooms.length,
        }) : t('floormap.pictureImport.found', 'Som bild hittar jag {{count}} rum: {{names}}.', {
          count: found.candidate.result.rooms.length,
          names:
            found.names.join(', ') +
            (found.candidate.result.rooms.length > found.names.length
              ? t('floormap.pictureImport.andUnnamed', ' och {{count}} utan namn', { count: found.candidate.result.rooms.length - found.names.length })
              : ''),
        })}{' '}
        {openings.doors + openings.windows > 0 &&
          t('floormap.pictureImport.openingsIn', 'I väggarna: {{doors}} och {{windows}}.', {
            doors: t('floormap.pictureImport.doorCount', { count: openings.doors }),
            windows: t('floormap.pictureImport.windowCount', { count: openings.windows }),
          }) + ' '}
        {t('floormap.pictureImport.rough', 'Väggarna blir ungefärliga, ett förslag att justera.')} {measures}
      </p>
      {earlier && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={replace} onCheckedChange={(v) => setReplace(v === true)} disabled={placing} data-testid="picture-import-replace" />
          {t('floormap.vectorImport.replaceEarlier', 'Ersätt "{{name}}" som redan ligger på planen', { name: earlier.name ?? name })}
        </label>
      )}
      <Button onClick={() => void place()} disabled={placing} className="h-auto py-2 text-left" data-testid="picture-import-confirm">
        {placing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        <span className="min-w-0 whitespace-normal">
        {sure
          ? t('floormap.pictureImport.confirm', 'Lägg in {{count}} rum som förslag', { count: found.candidate.result.rooms.length })
          : t('floormap.vectorImport.confirmStaged', 'Lägg in {{rooms}} rum, väggarna får du se först', { rooms: found.candidate.result.rooms.length })}
        </span>
      </Button>
    </div>
  );
}
