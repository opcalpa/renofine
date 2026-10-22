/**
 * The reader behind "Ladda upp en ritning": a PDF's line work in, and first a
 * sentence about what it is (sheetKind.ts) — a plan, wall views, or neither —
 * then the way in that fits it. A plan gets walls, rooms and furniture (or,
 * when it lies on the plan already drawn, only its floor and electrical); wall
 * views open the wall they fit; neither lies down as a layer. Asked only when
 * the detectors disagree, with two buttons.
 *
 * The scale is found by trying the common ones and suggesting the one that
 * yields the most plausible rooms; another can still be picked.
 *
 * The PDF is read on the device from its bytes. A guest — who cannot upload —
 * gets the same walls and rooms; only the drawing-as-layer underneath needs
 * storage, and its absence is said out loud rather than blocking the import.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import { readVectorPage, type VectorPage } from '@/lib/vectorPlan/readPdfPage';
import { readNamesWithAI } from '@/lib/vectorPlan/readNamesWithAI';
import { classifySheet, type SheetKind } from '@/lib/vectorPlan/sheetKind';
import {
  CANDIDATE_SCALES,
  shortOfWrittenArea,
  suggestScale,
  scalesToTry,
  type ScaleCandidate,
} from '@/lib/vectorPlan/scale';
import { totalM2FromTexts } from '@/lib/rasterPlan/picturePlan';
import { evaluateScales, type ScaleRun } from '@/lib/vectorPlan/evaluateScales';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';
import { mainPlanOnly } from '@/lib/vectorPlan/mainPlan';
import { storeDrawing } from '../utils/uploadPlanImage';
import type { FloorMapShape } from '../types';
import { sheetViews } from '../elevation/elevationImport';
import { startWallViewRun } from './ElevationSheetChoice';
import { ImportDock } from './review/ImportDock';
import { useImportDock } from './review/dockState';
import { openImportQuestions } from './ImportQuestionsPanel';
import { commitVectorImport, previewVectorImport, stageVectorImport } from './vectorImport';
import { importsOnPlan } from './importMerge';
import { removeImportFromPlan } from './removeImport';
import { isPlannerHome } from './sync/plannerHomeEvents';
import { importIsSure } from '@/lib/vectorPlan/importConfidence';
import { useEditorUiStore } from './state/uiStore';
import { hasFloorPatterns, importFindings } from './importFindings';
import { PictureSuggestion } from './PictureSuggestion';
import { readPageAsPicture, type PictureCandidate } from './pictureImport';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { commitFloorOverlay, previewFloorOverlay } from './sheetOverlay';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { useFloorMapStore } from '../store';
import { createPlanInDB } from '../utils/plans';
import { drawingsOnPlan, similarDrawingName } from './drawingOrigin';
import { applyPlanRevision, incomingPlan, planRevision } from './planRevisionApply';
import { PlanRevisionChoice, revisionWhat, type ScaleAnswer } from './PlanRevisionChoice';
import type { FolderStep } from './state/drawingHandoff';

/** Resolves once the editor has loaded the given plan (switching is async). */
const planLoaded = (planId: string) =>
  new Promise<boolean>((resolve) => {
    if (useFloorMapStore.getState().loadedPlanId === planId) return resolve(true);
    const timer = setTimeout(() => {
      unsubscribe();
      resolve(false);
    }, 15000);
    const unsubscribe = useFloorMapStore.subscribe((state) => {
      if (state.loadedPlanId !== planId) return;
      clearTimeout(timer);
      unsubscribe();
      resolve(true);
    });
  });

/** A PDF picked to be read, and how to lay it down as a picture instead. */
export interface DrawingSource {
  bytes: Uint8Array;
  name: string;
  pageNumber: number;
  asLayer: () => Promise<FloorMapShape | null>;
  /** Back from the plan with "fel skala": open with the scale choice showing. */
  chooseScale?: boolean;
  /** One sheet of a folder: which of how many, and what the folder list said it is. */
  folder?: FolderStep;
}

/** Fewer lines than this is a picture inside a PDF (a scan, a photo): nothing to read. */
const MIN_LINES = 20;
/** A sheet lying on the drawn plan this well is that plan's floor or electrical: laid there by default. */
const SURE_FIT = 0.8;
/** Found and written area this far apart: the dialog says so and points at the scale. */
const AREA_MISMATCH = 0.15;

const m2 = (mm2: number) => Math.round(mm2);

/** What a sheet lying on the plan adds, in words: "golv i 9 rum och 79 lampor, uttag och brytare". */
function overlayWhat(t: (key: string, fallback: string, opts?: Record<string, unknown>) => string, overlay: { floorRooms: number; elSymbols: number }): string {
  const floor = overlay.floorRooms ? t('floormap.folderImport.floor', 'golv i {{count}} rum', { count: overlay.floorRooms }) : null;
  const el = overlay.elSymbols ? t('floormap.folderImport.el', '{{count}} lampor, uttag och brytare', { count: overlay.elSymbols }) : null;
  return floor && el ? t('floormap.folderImport.floorAndEl', '{{floor}} och {{el}}', { floor, el }) : (floor ?? el ?? '');
}

/** Read the sheet, say what it is, then lay it in the way that fits it. */
export const VectorImportDialog = ({
  projectId,
  source,
  viewCenter,
  onClose,
  onReopen,
}: {
  projectId: string;
  source: DrawingSource | null;
  viewCenter: () => { x: number; y: number };
  onClose: () => void;
  /** Open the same drawing again: "Nej: fel skala" on the plan comes back here. */
  onReopen?: (source: DrawingSource) => void;
}) => {
  const { t } = useTranslation();
  const [page, setPage] = useState<VectorPage | null>(null);
  const [candidates, setCandidates] = useState<ScaleCandidate[]>([]);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [views, setViews] = useState<ReturnType<typeof sheetViews>>(null);
  // The person's answer when the sheet reads as both a plan and wall views.
  const [kindAnswer, setKindAnswer] = useState<'plan' | 'elevation' | null>(null);
  const [otherScale, setOtherScale] = useState(false);
  /** The page read as a picture, where the line reader fell short; null when not read or nothing found. */
  const [picture, setPicture] = useState<PictureCandidate | null>(null);
  const [readingPicture, setReadingPicture] = useState(false);
  /** The lines fell short of the area written on the sheet, and no line reading is offered: found vs written m². */
  const [handover, setHandover] = useState<{ found: number; written: number } | null>(null);
  /** The flat's area as the sheet or file name states it: the yardstick for the gate and for confidence. */
  const [writtenM2, setWrittenM2] = useState<number | null>(null);
  // The names drawn as lines, read by a vision model on the user's yes: what it found, or that it is reading.
  const [aiNames, setAiNames] = useState<{ reading: boolean; found: string[] | null }>({ reading: false, found: null });
  // A home dropped on top of another drawing is two homes on one plan: start a
  // new plan by default whenever the current one already holds something.
  const [inNewPlan, setInNewPlan] = useState(false);
  // A flooring sheet of the home already on the plan: lay its floors on that
  // plan's rooms instead of drawing the home a second time (null = that, when possible).
  const [wholeSheet, setWholeSheet] = useState<boolean | null>(null);
  // The same drawing already on the plan (by file name): replaced by default, so a
  // second read in another scale does not lie beside or over the first.
  const earlier = useMemo(() => {
    if (!source) return undefined;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return importsOnPlan(shapes, currentPlanId).find((i) => i.name === source.name);
  }, [source]);
  const [replaceEarlier, setReplaceEarlier] = useState(true);
  // "Är det en ny version av …?": the person's answer (null = the default, yes when the file name is alike).
  const [asRevisionAnswer, setAsRevisionAnswer] = useState<boolean | null>(null);
  const [scaleAnswer, setScaleAnswer] = useState<ScaleAnswer>(null);
  useEffect(() => {
    if (!source) return;
    setAsRevisionAnswer(null);
    setScaleAnswer(null);
    setReplaceEarlier(true);
    setWholeSheet(null);
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    // The same drawing already here: replacing it is the default, not a second copy in a new plan
    // (blind review 19 okt: the demo cannot make plans, so "ny plan" quietly gave doubles).
    const again = importsOnPlan(shapes, currentPlanId).some((i) => i.name === source.name);
    // A folder's base whose plan the folder dialog already asked about goes where the person said.
    const asked = source.folder?.inNewPlan;
    setInNewPlan(asked ?? (!again && !isPlannerHome() && shapes.some((s) => s.planId === currentPlanId && s.type !== 'image')));
  }, [source]);

  useEffect(() => {
    setPage(null);
    setCandidates([]);
    setSuggested(null);
    setChosen(null);
    setViews(null);
    setKindAnswer(null);
    setOtherScale(Boolean(source?.chooseScale));
    setPicture(null);
    setReadingPicture(false);
    setHandover(null);
    setWrittenM2(null);
    setAiNames({ reading: false, found: null });
    if (!source) return;
    let cancelled = false;
    let run: ScaleRun | null = null;
    setReading(true);
    setProgress(null);
    void (async () => {
      const read = await readVectorPage(source.bytes, source.pageNumber);
      if (cancelled) return;
      if (!read) {
        setReading(false);
        toast.error(t('floormap.vectorImport.readFailed', 'Kunde inte läsa PDF:en'));
        onClose();
        return;
      }
      // A scan or a photo saved as PDF: a picture to draw on, not lines to read.
      if (read.lines.segments.length < MIN_LINES) {
        analytics.capture(AnalyticsEvents.DRAWING_IMPORT_READ, { kind: 'scan' });
        setReading(false);
        onClose();
        await source.asLayer();
        return;
      }
      // Seconds per scale on an architect's sheet: in workers, side by side.
      const written = scalesFromText(read.labels.map((l) => l.text));
      run = evaluateScales(read.lines, scalesToTry(written), (done, total) => setProgress({ done, total }));
      let found: ScaleCandidate[];
      try {
        found = await run.promise;
      } catch (error) {
        console.error('Scale evaluation failed:', error);
        if (cancelled) return;
        setReading(false);
        toast.error(t('floormap.vectorImport.readFailed', 'Kunde inte läsa PDF:en'));
        onClose();
        return;
      }
      if (cancelled) return;
      // The ladder's gate: the area written on the sheet ("89 kvm") is the yardstick. Lines that find
      // under half of it hand over to the picture rung — but only when the picture finds more.
      const writtenM2 = totalM2FromTexts([...read.labels.map((l) => l.text), source.name]);
      // A scale far from that area is the wrong scale (Bygglovalliansen's villa read 5 rooms at 1:75; it says 1:100).
      const nearWritten = suggestScale(found, written, writtenM2);
      const lineM2 = Math.round((nearWritten ?? suggestScale(found, written))?.totalM2 ?? 0);
      const sheet = sheetViews(read.lines, read.floor);
      const short = shortOfWrittenArea(nearWritten, writtenM2);
      let pictureRead: PictureCandidate | null = null;
      if (short || (!nearWritten && !sheet?.views.length)) {
        setProgress(null);
        setReadingPicture(true);
        pictureRead = await readPageAsPicture(source.bytes, source.pageNumber, read, source.name).catch((error) => {
          console.error('Reading the page as a picture failed:', error);
          return null;
        });
        if (cancelled) return;
      }
      const handOver = !!pictureRead && (!nearWritten || pictureRead.totalM2 > nearWritten.totalM2);
      const best = handOver ? null : nearWritten;
      setViews(handOver ? null : sheet);
      setPage(read);
      setCandidates(found);
      setPicture(pictureRead);
      setWrittenM2(writtenM2);
      setHandover(short && !best && writtenM2 ? { found: lineM2, written: Math.round(writtenM2) } : null);
      setSuggested(best?.scale ?? null);
      setChosen(best?.scale ?? found.find((c) => c.result.rooms.length > 0)?.scale ?? CANDIDATE_SCALES[2]);
      setReadingPicture(false);
      setReading(false);
    })();
    return () => {
      cancelled = true;
      run?.cancel();
    };
  }, [source, onClose, t]);

  // The plan alone: a sale plan's legend, scale bar and key plan are not walls.
  const candidate = useMemo(() => {
    const c = candidates.find((x) => x.scale === chosen);
    return c ? { ...c, result: mainPlanOnly(c.result) } : null;
  }, [candidates, chosen]);
  const roomFallbackName = useCallback(
    (n: number, kind?: 'balcony') =>
      kind === 'balcony' ? t('floormap.vectorImport.balconyFallback', 'Balcony') : t('floormap.vectorImport.roomFallback', 'Rum {{n}}', { n }),
    [t],
  );
  const suggestion = candidates.find((c) => c.scale === suggested) ?? null;
  // What the chosen scale would place, counted the way the commit places it.
  const preview = useMemo(
    () => (candidate && page ? previewVectorImport(candidate, page.labels, roomFallbackName, page.floor, page.lines) : null),
    [candidate, page, roomFallbackName],
  );
  const findings = useMemo(() => {
    if (!candidate || !page || !preview) return [];
    return importFindings({
      ...preview.found,
      floorPatterns: hasFloorPatterns(page.hatch, candidate.result.rooms, candidate.mmPerUnit),
    });
  }, [candidate, page, preview]);
  // Sure of itself (every room named off the sheet, area near the written one): one sweep. Otherwise stage by stage.
  const indoor = useMemo(() => {
    if (!candidate || !preview) return null;
    const rooms = candidate.result.rooms.map((room, i) => ({ room, i })).filter(({ room }) => room.kind !== 'balcony');
    return { rooms, named: rooms.filter(({ room, i }) => !preview.unnamed[i] && preview.names[i] !== roomFallbackName(i + 1, room.kind)).length };
  }, [candidate, preview, roomFallbackName]);
  const sure = useMemo(() => {
    if (!indoor) return true;
    return importIsSure({
      rooms: indoor.rooms.length,
      named: indoor.named,
      foundM2: indoor.rooms.reduce((sum, { room }) => sum + room.areaMm2 / 1e6, 0),
      writtenM2,
    });
  }, [indoor, writtenM2]);
  // No text on the page at all (an AutoCAD export draws its words as lines) and rooms without a name:
  // a vision model can read them, but only on a yes, since the page then leaves the computer.
  const namesUnread = !!page && page.labels.length === 0 && !!indoor && indoor.named < indoor.rooms.length;
  const readNames = async () => {
    if (!source || !page) return;
    setAiNames({ reading: true, found: null });
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: 'ai_names' });
    try {
      const labels = await readNamesWithAI(source.bytes, source.name, source.pageNumber, page.lines);
      setAiNames({ reading: false, found: labels.map((l) => l.text) });
      if (labels.length) setPage((p) => (p ? { ...p, labels } : p));
    } catch (error) {
      console.error('Reading the names with AI failed:', error);
      setAiNames({ reading: false, found: null });
      toast.error(t('floormap.vectorImport.aiNamesFailed', 'Namnen gick inte att läsa just nu. Du får frågorna i stället.'));
    }
  };
  const overlay = useMemo(() => {
    if (!candidate || !page) return null;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return previewFloorOverlay(candidate, page.floor, page.labels, shapes.filter((s) => s.planId === currentPlanId), page.lines);
  }, [candidate, page]);
  // A plan drawing already here that this may be a new version of: one with a name alike, else one it lies right on.
  const revisionTarget = useMemo(() => {
    // A folder's layer sheet lies on the base it was sorted against: not a new version of it.
    if (!source || source.folder?.role === 'layer') return null;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const plans = drawingsOnPlan(shapes, currentPlanId).filter((d) => d.kind === 'plan' && d.walls >= 3);
    const alike = plans.find((d) => similarDrawingName(d.name, source.name));
    if (alike) return { drawing: alike, nameAlike: true };
    return overlay && overlay.fit >= SURE_FIT && plans[0] ? { drawing: plans[0], nameAlike: false } : null;
  }, [source, overlay]);
  const revision = useMemo(() => {
    if (!revisionTarget || !candidate || !page) return null;
    const incoming = incomingPlan(candidate, page.labels, roomFallbackName);
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return { incoming, plan: planRevision(revisionTarget.drawing.drawingId, incoming, shapes, currentPlanId) };
  }, [revisionTarget, candidate, page, roomFallbackName]);
  const revisionOn = !!revision?.plan.fits && (asRevisionAnswer ?? !!revisionTarget?.nameAlike);
  const revisionName = revisionTarget?.drawing.name ?? '';
  // On the plan already drawn: lay its floor and electrical there when it fits well; a looser fit is offered, not chosen.
  // A layer sheet of a folder: the folder list already said it lies on the base, so laying it on is the default.
  const floorOnly = !revisionOn && overlay !== null && (wholeSheet === null ? overlay.fit >= SURE_FIT || source?.folder?.role === 'layer' : !wholeSheet);
  const kind: SheetKind | null = page
    ? kindAnswer ?? classifySheet({ rooms: suggestion?.plausibleRooms ?? 0, views: views?.views.length ?? 0, fitsPlan: overlay !== null, writtenArea: writtenM2 !== null })
    : null;
  // What the reader said, once per drawing (the picture rung has answered by then).
  const readSentFor = useRef<DrawingSource | null>(null);
  useEffect(() => {
    if (!source || !page || reading || !kind || readSentFor.current === source) return;
    readSentFor.current = source;
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_READ, {
      kind,
      rooms: suggestion?.plausibleRooms ?? 0,
      ...(kind === 'none' ? { picture_rooms_found: picture !== null, handed_over: handover !== null } : {}),
    });
  }, [source, page, reading, kind, picture, handover, suggestion]);
  const choseEvent = (choice: string) => analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice });

  const placedCount = (id: string) => findings.find((f) => f.id === id)?.count ?? 0;

  /** The drawing itself as a calibrated layer: best effort, never blocking. */
  const storeUnderlay = async (src: DrawingSource, vp: VectorPage) => {
    try {
      const raster = await rasterizePdfPage(
        new File([src.bytes.slice()], src.name, { type: 'application/pdf' }),
        src.pageNumber,
        2400
      );
      if (!raster) return null;
      const storagePath = await storeDrawing(projectId, raster.file);
      return { storagePath, name: raster.file.name, pageWidthPt: vp.lines.width, pageHeightPt: vp.lines.height };
    } catch {
      return null;
    }
  };

  const placeFloor = () => {
    if (!overlay) return;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const n = commitFloorOverlay(overlay, shapes.filter((s) => s.planId === currentPlanId), t('floormap.vectorImport.floorUndo', 'Golv ur ritningen'), currentPlanId || undefined, source?.name);
    toast.success(
      n.electrical && !n.rooms
        ? t('floormap.vectorImport.elAdded', 'Lade in {{electrical}} el-objekt ur ritningen', n)
        : n.electrical
        ? t('floormap.vectorImport.sheetAdded', 'Lade in {{electrical}} el-objekt och golv i {{rooms}} rum ur ritningen', n)
        : t('floormap.vectorImport.floorAdded', 'Golvet ur ritningen ligger nu i {{rooms}} rum', n),
    );
    onClose();
  };

  /** A new version of a drawing already here: its own parts refined, in one undo step. */
  const placeRevision = async () => {
    if (!source || !page || !candidate || !revision || !revisionTarget) return;
    setPlacing(true);
    const underlay = await storeUnderlay(source, page);
    const done = applyPlanRevision({
      drawingId: revisionTarget.drawing.drawingId,
      incoming: revision.incoming,
      scale: scaleAnswer ?? undefined,
      importName: source.name,
      undoLabel: t('floormap.planRevision.undo', 'Ny version av ritningen'),
      underlay: underlay ? { ...underlay, mmPerPt: candidate.mmPerUnit } : undefined,
    });
    setPlacing(false);
    const what = revisionWhat(t, { ...done, openingsMoved: done.doorsMoved, openingsAdded: done.doorsAdded, openingsRemoved: done.doorsRemoved });
    const kept = done.kept ? ` ${t('floormap.planRevision.kept', '{{count}} saker du själv har ändrat står kvar som du gjorde dem.', { count: done.kept })}` : '';
    toast.success(
      (what
        ? t('floormap.planRevision.done', 'Planen följer nu {{name}}: {{what}}.', { name: source.name, what })
        : t('floormap.planRevision.doneNothing', 'Planen följer nu {{name}}. Inget behövde ändras.', { name: source.name })) + kept,
    );
    openImportQuestions();
    onClose();
  };

  const place = async () => {
    if (revisionOn) {
      await placeRevision();
      return;
    }
    if (floorOnly) {
      placeFloor();
      return;
    }
    if (!source || !page || !candidate) return;
    if (candidate.result.rooms.length === 0) {
      toast.error(t('floormap.vectorImport.noRooms', 'Hittade inga rum i PDF:en — är den en vektorritning?'));
      return;
    }
    setPlacing(true);
    const replacing = !!earlier && replaceEarlier && !inNewPlan;
    if (replacing) removeImportFromPlan(earlier, t('floormap.vectorImport.replaceStep', 'Ersätt ritningen'));
    // A sheet that fits the plan you have, laid in whole, is never laid on top of it: its walls doubled the
    // plan's loops and the rooms were reconciled into nonsense (Carl's el-plan, 19 Oct). It gets a plan of its own.
    const ownPlan = inNewPlan || (overlay !== null && !replacing);
    // The demo (and an offline tab) cannot make a plan: the drawing then goes beside the one you have.
    const plan = ownPlan && !isPlannerHome()
      ? await createPlanInDB(projectId, source.name.replace(/\.pdf$/i, ''), { silentFailure: true })
      : null;
    if (ownPlan && !plan) {
      toast.info(t('floormap.vectorImport.newPlanFallback', 'En ny plan gick inte att göra här, så ritningen läggs bredvid planen du har.'));
    }
    if (plan) {
      const store = useFloorMapStore.getState();
      store.addPlan(plan);
      store.setCurrentPlanId(plan.id);
      if (!(await planLoaded(plan.id))) {
        setPlacing(false);
        toast.error(t('floormap.vectorImport.newPlanFailed', 'Den nya planen laddades inte. Försök igen.'));
        return;
      }
    }
    const underlay = await storeUnderlay(source, page);
    const importOptions = {
      candidate,
      labels: page.labels,
      viewCenter: viewCenter(),
      besideDrawn: replacing ? overlay === null : !plan,
      underlay: underlay ?? undefined,
      undoLabel: t('floormap.readWallsFromPdf', 'Läs väggar ur PDF'),
      importName: source.name,
      roomFallbackName,
      floor: page.floor,
      lines: page.lines,
      sheetRole: source.folder?.role === 'base' ? ('base' as const) : undefined,
    };
    if (!sure) {
      const staged = stageVectorImport(importOptions);
      setPlacing(false);
      const again = source;
      useEditorUiStore.getState().setImportPreview(staged.preview.walls.length ? staged.preview : null);
      useEditorUiStore.getState().setImportStages({
        name: source.name,
        rooms: placedCount('rooms'),
        stages: staged.stages,
        roomFloors: staged.roomFloors,
        rescale: onReopen ? () => onReopen({ ...again, chooseScale: true }) : undefined,
      });
      if (staged.movedBeside) toast.info(t('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
      if (!underlay) toast.info(t('floormap.vectorImport.underlaySkippedStaged', 'Ritningen kunde inte sparas som lager under planen. Rummen är inlagda ändå.'));
      onClose();
      return;
    }
    const counts = commitVectorImport(importOptions);
    openImportQuestions();
    setPlacing(false);
    toast.success(
      t('floormap.vectorImport.added', 'Lade in {{rooms}} rum, {{walls}} väggar, {{doors}} dörrar, {{windows}} fönster och {{objects}} objekt ur PDF:en', {
        objects: counts.objects,
        windows: counts.windows,
        rooms: counts.rooms,
        walls: counts.walls,
        doors: counts.doors + counts.passages,
      })
    );
    if (counts.movedBeside) toast.info(t('floormap.vectorImport.beside', 'Ritningen passar inte planen du redan har, så den ligger bredvid i stället för ovanpå.'));
    if (!underlay) {
      toast.info(
        t(
          'floormap.vectorImport.underlaySkipped',
          'Ritningen kunde inte sparas som lager under planen. Väggarna och rummen är inlagda ändå.'
        )
      );
    }
    onClose();
  };

  // While a sheet is read and asked about, the import's other questions wait (one dock at a time).
  const open = source !== null;
  useEffect(() => {
    useImportDock.getState().setSheetOpen(open);
    return () => useImportDock.getState().setSheetOpen(false);
  }, [open]);
  // Wall views go into the dock one view at a time; the sheet itself is done here.
  const runFor = useRef<DrawingSource | null>(null);
  useEffect(() => {
    if (!source || kind !== 'elevation' || !views?.views.length || runFor.current === source) return;
    runFor.current = source;
    startWallViewRun(views.views, source.bytes, source.name, { name: source.name, n: source.folder?.n, of: source.folder?.of });
    onClose();
  }, [source, kind, views, onClose]);

  if (!source || kind === 'elevation') return null;
  const cancelLabel =
    // One sheet of a folder: the rest of the folder comes after it either way.
    source.folder && source.folder.n < source.folder.of ? t('floormap.folderImport.skip', 'Hoppa över bladet') : t('common.cancel', 'Avbryt');
  return (
    <ImportDock
      testId="vector-import-dialog"
      whereTestId="vector-import-name"
      sheet={{ name: source.name, n: source.folder?.n, of: source.folder?.of }}
      title={
        kind === 'plan'
          ? t('floormap.drawingImport.titlePlan', 'Planritning')
          : t('floormap.drawingImport.titleReading', 'Vad är det för ritning?')
      }
      onClose={placing ? undefined : () => { choseEvent('cancel'); onClose(); }}
      closeLabel={cancelLabel}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => { choseEvent('cancel'); onClose(); }} disabled={placing} data-testid="vector-import-cancel">
            {cancelLabel}
          </Button>
          {kind === 'none' && (
            <Button
              size="sm"
              data-testid="drawing-as-layer"
              variant={!picture ? 'default' : 'outline'}
              onClick={() => {
                choseEvent('as_layer');
                const src = source;
                onClose();
                void src.asLayer();
              }}
            >
              {!picture
                ? t('floormap.drawingImport.asLayer', 'Lägg den som underlag')
                : t('floormap.drawingImport.asLayerOnly', 'Bara som underlag, jag ritar själv')}
            </Button>
          )}
          {kind === 'plan' && <Button size="sm" data-testid="vector-import-confirm" onClick={() => { choseEvent(revisionOn ? 'plan_revision' : floorOnly ? 'floor_on_plan' : 'plan'); void place(); }} disabled={!candidate || placing || aiNames.reading || (revisionOn && !!revision?.plan.scaleFactor && !scaleAnswer)}>
            {placing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {revisionOn
              ? t('floormap.planRevision.confirm', 'Uppdatera planen')
              : floorOnly
              ? overlay.elSymbols && !overlay.rooms.length
                ? t('floormap.vectorImport.confirmEl', 'Lägg in {{symbols}} el-objekt', { symbols: overlay.elSymbols })
                : overlay.elSymbols
                ? t('floormap.vectorImport.confirmSheet', 'Lägg in {{symbols}} el-objekt och golv i {{rooms}} rum', { symbols: overlay.elSymbols, rooms: overlay.rooms.length })
                : t('floormap.vectorImport.confirmFloor', 'Lägg golvet i {{rooms}} rum', { rooms: overlay.rooms.length })
              : t('floormap.vectorImport.showOnPlan', 'Visa på planen')}
          </Button>}
        </>
      }
    >

        {reading || !page ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {readingPicture
              ? t('floormap.pictureImport.reading', 'Jag läser den som bild i stället, med rumsnamnen som står på den …')
              : progress
              ? t('floormap.vectorImport.tryingScales', 'Prövar skalor och letar rum… {{done}} av {{total}}', progress)
              : t('floormap.vectorImport.reading', 'Läser ritningen…')}
          </div>
        ) : kind === 'ask' ? (
          <div className="space-y-3" data-testid="drawing-kind-question">
            <p className="text-sm">
              {t('floormap.drawingImport.ask', 'Jag ser både rum och väggvyer i ritningen. Vad är den?')}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => setKindAnswer('plan')} data-testid="drawing-kind-plan">
                {t('floormap.drawingImport.askPlan', 'En planritning, sedd uppifrån')}
              </Button>
              <Button variant="outline" onClick={() => setKindAnswer('elevation')} data-testid="drawing-kind-elevation">
                {t('floormap.drawingImport.askElevation', 'Väggvyer, väggarna rakt framifrån')}
              </Button>
            </div>
          </div>
        ) : kind === 'none' ? (
          <div className="space-y-3">
            {handover && picture && (
              <p className="text-sm" data-testid="drawing-handover">
                {t('floormap.drawingImport.handover', 'Linjerna ger bara {{found}} av {{written}} m², så jag läser den som bild i stället.', handover)}
              </p>
            )}
            {handover && !picture && (
              <p className="text-sm" data-testid="drawing-handover">
                {t('floormap.drawingImport.shortNoPicture', 'Linjerna ger bara {{found}} av {{written}} m², och som bild hittar jag inga rum jag litar på. Lägg den som underlag, så kan du rita av den.', handover)}
              </p>
            )}
            {!picture && !handover && (
              <p className="text-sm" data-testid="drawing-kind-none">
                {t(
                  'floormap.drawingImport.none',
                  'Jag hittar varken rum eller väggvyer i ritningen. Det händer när väggarna är fyllda ytor eller när dörrarna bara är glipor i väggen, och sådana ritningar kan jag inte läsa än. Lägg den som underlag, så kan du rita av den.'
                )}
              </p>
            )}
            {source && page && picture && (
              <PictureSuggestion
                name={source.name}
                storeUnderlay={async () => {
                  const raster = await rasterizePdfPage(new File([source.bytes.slice()], source.name, { type: 'application/pdf' }), source.pageNumber, 2400);
                  return raster ? storeDrawing(projectId, raster.file) : null;
                }}
                viewCenter={viewCenter}
                roomFallbackName={roomFallbackName}
                onDone={onClose}
                found={picture}
                writtenM2={writtenM2}
              />
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm" data-testid="vector-import-suggestion">
              {overlay && floorOnly
                ? t('floormap.drawingImport.fitsAdds', 'Den passar planen du har: {{what}}.', { what: overlayWhat(t, overlay) })
                : suggestion
                ? t('floormap.drawingImport.plan', 'Det här är en planritning i 1:{{scale}} med {{rooms}} rum, {{area}} m².', {
                    scale: suggestion.scale,
                    rooms: suggestion.result.rooms.length,
                    area: m2(suggestion.totalM2),
                  })
                : t('floormap.drawingImport.planNoScale', 'Jag hittar inga rum vid de vanliga skalorna. Välj skala själv om det är en arkitektritning.')}
              {!(overlay && floorOnly) && suggestion && writtenM2 &&
                ` ${t('floormap.drawingImport.written', 'Ritningen säger {{written}} m².', { written: Math.round(writtenM2) })}`}
              {!(overlay && floorOnly) && suggestion && writtenM2 && Math.abs(suggestion.totalM2 - writtenM2) / writtenM2 > AREA_MISMATCH &&
                ` ${t('floormap.drawingImport.writtenOff', 'Ytan stämmer inte: pröva en annan skala nedan, eller lägg in och rätta rummen på planen.')}`}
              {overlay && !floorOnly &&
                ` ${t('floormap.drawingImport.fitsLoosely', 'Den liknar planen du redan har, men väggarna stämmer inte helt.')}`}
            </p>

            {revision && revisionTarget && (
              <PlanRevisionChoice
                name={revisionName}
                plan={revision.plan}
                incoming={revision.incoming}
                asRevision={revisionOn}
                onAsRevision={setAsRevisionAnswer}
                scale={scaleAnswer}
                onScale={setScaleAnswer}
                disabled={placing}
              />
            )}

            {!floorOnly && !revisionOn && (namesUnread || aiNames.found) && (
              <div className="space-y-2 rounded-md border px-3 py-2 text-sm" data-testid="vector-import-ai-names">
                {aiNames.found ? (
                  <p>
                    {aiNames.found.length
                      ? t('floormap.vectorImport.aiNamesRead', 'AI:n läste {{count}} namn: {{names}}.', { count: aiNames.found.length, names: aiNames.found.join(', ') })
                      : t('floormap.vectorImport.aiNamesNone', 'AI:n hittade inga rumsnamn på sidan. Du får frågorna i stället.')}
                  </p>
                ) : (
                  <>
                    <p>
                      {t('floormap.vectorImport.aiNamesAsk', 'Namnen på ritningen gick inte att läsa, så {{unnamed}} rum saknar namn. Vill du att en AI läser dem ur en bild av sidan? Sidan skickas då iväg (≈ 2 öre).', {
                        unnamed: indoor ? indoor.rooms.length - indoor.named : 0,
                      })}
                    </p>
                    <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => void readNames()} disabled={aiNames.reading || placing} data-testid="vector-import-ai-names-yes">
                      {aiNames.reading && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
                      {aiNames.reading
                        ? t('floormap.vectorImport.aiNamesReading', 'AI:n läser namnen …')
                        : t('floormap.vectorImport.aiNamesYes', 'Ja, låt en AI läsa namnen')}
                    </Button>
                  </>
                )}
              </div>
            )}

            {suggestion && !otherScale ? (
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setOtherScale(true)} data-testid="vector-import-other-scale">
                {t('floormap.drawingImport.otherScale', 'Fel skala? Välj en annan')}
              </Button>
            ) : (
            <>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">{t('floormap.vectorImport.scaleLabel', 'Skala')}</span>
              <Select value={chosen ? String(chosen) : undefined} onValueChange={(v) => setChosen(Number(v))}>
                <SelectTrigger className="w-32" data-testid="vector-import-scale">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((c) => (
                    <SelectItem key={c.scale} value={String(c.scale)}>
                      1:{c.scale}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            </>
            )}

            {overlay && !revisionOn && (
              <RadioGroup
                value={floorOnly ? 'floor' : 'whole'}
                onValueChange={(v) => setWholeSheet(v === 'whole')}
                disabled={placing}
                className="gap-2"
                data-testid="vector-import-mode"
              >
                <label className="flex items-start gap-2 text-sm">
                  <RadioGroupItem value="floor" className="mt-0.5" data-testid="vector-import-mode-floor" />
                  <span className="flex min-w-0 flex-col">
                    <span>
                      {overlay.rooms.length && overlay.elSymbols
                        ? t('floormap.vectorImport.modeFloorAndEl', 'Lägg golvet och elen på planen du har')
                        : overlay.elSymbols
                          ? t('floormap.vectorImport.modeEl', 'Lägg elen på planen du har')
                          : t('floormap.vectorImport.modeFloor', 'Lägg golvet på planen du har')}
                    </span>
                    {overlay.rooms.length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {overlay.floorZones > 0
                          ? t('floormap.vectorImport.modeFloorHintZones', '{{rooms}} rum får golvet som är ritat, och golvet byter på {{zones}} ställen. Väggar och rum ändras inte.', {
                              rooms: overlay.rooms.length,
                              zones: overlay.floorZones,
                            })
                          : t('floormap.vectorImport.modeFloorHintPlain', '{{rooms}} rum får golvet som är ritat. Väggar och rum ändras inte.', { rooms: overlay.rooms.length })}
                      </span>
                    )}
                    {overlay.elSymbols > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {t('floormap.vectorImport.modeElHint', '{{symbols}} lampor, uttag och brytare läggs in där de är ritade, och brytarna tänder sina {{links}} lampor. Väggar och rum ändras inte.', {
                          symbols: overlay.elSymbols,
                          links: overlay.elLinks,
                        })}
                      </span>
                    )}
                  </span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <RadioGroupItem value="whole" className="mt-0.5" data-testid="vector-import-mode-whole" />
                  <span className="flex min-w-0 flex-col">
                    <span>{t('floormap.vectorImport.modeWhole', 'Lägg in hela ritningen som en egen plan')}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('floormap.vectorImport.modeWholeHint', 'Väggar, rum, dörrar och inredning en gång till, som en egen plan')}
                    </span>
                  </span>
                </label>
              </RadioGroup>
            )}

            {!floorOnly && !revisionOn && earlier && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={replaceEarlier}
                  onCheckedChange={(v) => {
                    setReplaceEarlier(v === true);
                    if (v === true) setInNewPlan(false);
                  }}
                  disabled={placing}
                  data-testid="vector-import-replace"
                />
                {t('floormap.vectorImport.replaceEarlier', 'Ersätt "{{name}}" som redan ligger på planen', { name: earlier.name ?? source?.name ?? '' })}
              </label>
            )}
            {/* The demo cannot make a plan: offering one there only led to doubles laid beside (blind review 19 okt). */}
            {!floorOnly && !revisionOn && !isPlannerHome() && overlay === null && (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={inNewPlan}
                  onCheckedChange={(v) => {
                    setInNewPlan(v === true);
                    if (v === true) setReplaceEarlier(false);
                  }}
                  disabled={placing}
                  data-testid="vector-import-new-plan"
                />
                <span className="flex min-w-0 flex-col">
                  <span>
                    {t('floormap.vectorImport.inNewPlan', 'Lägg i en ny plan "{{name}}"', {
                      name: source?.name.replace(/\.pdf$/i, '') ?? '',
                    })}
                  </span>
                  {inNewPlan && (
                    <span className="text-xs text-muted-foreground" data-testid="vector-import-new-plan-hint">
                      {t('floormap.vectorImport.inNewPlanHint', 'Projektet får då {{count}} planer. Kryssa ur så hamnar ritningen i planen "{{plan}}".', {
                        count: useFloorMapStore.getState().plans.length + 1,
                        plan: useFloorMapStore.getState().plans.find((p) => p.id === useFloorMapStore.getState().currentPlanId)?.name ?? '',
                      })}
                    </span>
                  )}
                </span>
              </label>
            )}

            {(otherScale || !suggestion) && (
            <table className="w-full text-xs" data-testid="vector-import-scales">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-normal">{t('floormap.vectorImport.colScale', 'Skala')}</th>
                  <th className="py-1 text-right font-normal">{t('floormap.vectorImport.colRooms', 'Rum')}</th>
                  <th className="py-1 text-right font-normal">{t('floormap.vectorImport.colArea', 'Total yta')}</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.scale} className={cn('border-t', c.scale === chosen && 'font-medium text-primary')}>
                    <td className="py-1">1:{c.scale}</td>
                    <td className="py-1 text-right">{c.result.rooms.length}</td>
                    <td className="py-1 text-right">{m2(c.totalM2)} m²</td>
                  </tr>
                ))}
              </tbody>
            </table>
            )}
          </div>
        )}

    </ImportDock>
  );
};
