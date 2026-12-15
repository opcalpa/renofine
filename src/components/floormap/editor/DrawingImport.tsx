/**
 * "Ladda upp en ritning": one door in for every drawing (BACKLOG
 * import-one-door-ask-and-suggest). The person picks a file — from the
 * project or the computer, image or PDF — and the planner says what it is:
 *
 * - a PDF with line work goes to the reader (VectorImportDialog), which tells
 *   a plan from wall views and asks only when it cannot;
 * - a picture, or a PDF that is a picture inside, lies down as a layer under
 *   the plan, and the next steps are offered on it: trace it or set its scale.
 *   Tracing reads the rooms the way a PDF read as a picture is read (the vision
 *   model gives only the names); the AI tracer is the fallback when that finds
 *   no rooms. Those used to be menu choices you had to know to pick.
 *
 * Files dropped on the canvas, sent from Filer or dropped as a folder arrive
 * through the handoff queue and take this same road, one at a time.
 */

import type { DroppedFile } from '@/lib/dropTree';
import { openAdded, pickedFiles } from '../import/addedFiles';
import { sayingSoWhenMany } from '../import/sayingSoWhenMany';
import { sortAdded, onlyDrawings } from '../import/sortAdded';
import { useAddStore } from '../import/addStore';
import { ListingLinkRow } from '../import/ListingLinkRow';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2, PenLine, Ruler } from 'lucide-react';
import { getFileUrl } from '@/lib/fileUrl';
import { countPdfPages } from '@/lib/vectorPlan/readPdfPage';
import { Button } from '@/components/ui/button';
import { UnderlayPageDialog, UnderlayPicker, type UnderlayCandidate } from '../UnderlayPicker';
import { isPdf, planLayerFromStoredFile, uploadPlanImage } from '../utils/uploadPlanImage';
import { useFloorMapStore } from '../store';
import { updatePlanInDB } from '../utils/plans';
import type { FloorMapShape, ViewSettings } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { isDrawingFile, useDrawingHandoff, type DrawingVia, type FolderStep, type HandedDrawing } from './state/drawingHandoff';
import { FolderImportDialog, sheetWhat } from './FolderImportDialog';
import type { FolderFile, FolderReading } from './folderSheets';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { VectorImportDialog, type DrawingSource } from './VectorImportDialog';
import { homeEvent, isPlannerHome } from './sync/plannerHomeEvents';
import { PictureSuggestion } from './PictureSuggestion';
import { useImportDock } from './review/dockState';
import { ImportDock } from './review/ImportDock';
import { boxOf, frameBesideDock } from './review/dockCamera';
import { readImageAsPicture, type PictureCandidate } from './pictureImport';

interface Props {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewCenter: () => { x: number; y: number };
}

export const DrawingImport = ({ projectId, open, onOpenChange, viewCenter }: Props) => {
  const { t } = useTranslation();
  const [pendingPages, setPendingPages] = useState<{ bytes: Uint8Array; name: string; pageCount: number; asLayer: (page: number) => Promise<FloorMapShape | null> } | null>(null);
  const [source, setSource] = useState<DrawingSource | null>(null);
  const [layer, setLayer] = useState<FloorMapShape | null>(null);
  /** The picture as the person gave it: read from this, not from the layer's copy (kept as JPEG when not stored). */
  const original = useRef<Blob | null>(null);
  /** Where a dropped file was let go: it lands there, not in the middle of the view. */
  const dropAt = useRef<{ x: number; y: number } | null>(null);
  const center = () => dropAt.current ?? viewCenter();
  const started = (via: DrawingVia, isPdfFile: boolean) =>
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_STARTED, { via, file_kind: isPdfFile ? 'pdf' : 'image' });

  const readFailed = () => toast.error(t('floormap.vectorImport.readFailed', 'Kunde inte läsa PDF:en'));

  /** Lay a picture down as a layer, said at once (reading and uploading takes seconds, Cowork F103). */
  const placeLayer = async (name: string, make: () => Promise<FloorMapShape | null>, picture: Blob | null = null) => {
    const toastId = toast.loading(t('floormap.layerUploading', 'Lägger in "{{name}}" som underlag…', { name }));
    const shape = await make();
    toast.dismiss(toastId);
    if (!shape) return null;
    useFloorMapStore.getState().addShape(shape);
    original.current = picture;
    setLayer(shape);
    return shape;
  };

  const startPdf = async (bytes: Uint8Array, name: string, pageNumber: number | undefined, asLayer: (page: number) => Promise<FloorMapShape | null>, folder?: FolderStep) => {
    onOpenChange(false);
    if (pageNumber === undefined) {
      const pageCount = await countPdfPages(bytes);
      if (pageCount === 0) return readFailed();
      if (pageCount > 1) {
        setPendingPages({ bytes, name, pageCount, asLayer });
        return;
      }
    }
    const page = pageNumber ?? 1;
    setSource({ bytes, name, pageNumber: page, asLayer: () => placeLayer(name, () => asLayer(page)), folder });
  };

  const planId = () => useFloorMapStore.getState().currentPlanId || undefined;

  const handleLocal = async (file: File, via: DrawingVia = 'button', folder?: FolderStep) => {
    homeEvent('imported_own', { via });
    started(via, isPdf(file));
    const fromDisk = (page: number) => uploadPlanImage(projectId, file, planId(), center(), page);
    if (!isPdf(file)) {
      onOpenChange(false);
      await placeLayer(file.name, () => fromDisk(1), file);
      return;
    }
    await startPdf(new Uint8Array(await file.arrayBuffer()), file.name, folder ? 1 : undefined, fromDisk, folder);
  };

  const handleStored = async (file: Pick<UnderlayCandidate, 'path' | 'name' | 'isPdf'>, pageNumber: number | undefined, via: DrawingVia = 'button', folder?: FolderStep) => {
    started(via, file.isPdf);
    const fromProject = (page: number) => planLayerFromStoredFile(projectId, file.path, file.name, planId(), center(), page);
    if (!file.isPdf) {
      onOpenChange(false);
      await placeLayer(file.name, () => fromProject(1));
      return;
    }
    const signed = await getFileUrl(file.path);
    if (!signed) return readFailed();
    try {
      const bytes = new Uint8Array(await (await fetch(signed)).arrayBuffer());
      // The picker already asked which page; a file handed from elsewhere is asked here.
      await startPdf(bytes, file.name, folder ? 1 : pageNumber, fromProject, folder);
    } catch {
      readFailed();
    }
  };

  // A drawing a folder import filed with this plan is read the first time the plan is open,
  // once its shapes are loaded (a layer added before that is wiped by the load).
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const loadedPlanId = useFloorMapStore((s) => s.loadedPlanId);
  const pending = useFloorMapStore((s) => s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.pendingDrawing ?? null);
  useEffect(() => {
    if (!pending || !currentPlanId || loadedPlanId !== currentPlanId) return;
    const plan = useFloorMapStore.getState().plans.find((p) => p.id === currentPlanId);
    if (!plan) return;
    const viewSettings = { ...plan.viewSettings, pendingDrawing: null };
    useFloorMapStore.getState().updatePlan(currentPlanId, { viewSettings });
    void updatePlanInDB(currentPlanId, { viewSettings }, { quiet: true });
    useDrawingHandoff.getState().hand([{ kind: 'stored', path: pending.path, name: pending.name, isPdf: pending.isPdf, via: 'folder_drop' }]);
  }, [pending, currentPlanId, loadedPlanId]);

  // Handed drawings are taken one at a time, when nothing else is being asked.
  const queued = useDrawingHandoff((s) => s.queue.length);
  const folder = useDrawingHandoff((s) => s.folder);
  // A sheet's steps on the plan (rooms → walls → furnishings) finish before the next sheet of a folder opens,
  // and the wall view is closed first (the next sheet's dialog would open behind it). A drawing dropped on
  // its own comes at once, as before.
  const staging = useEditorUiStore((s) => s.importStages !== null);
  // "Öppna den" on a wall view sheet asks for the wall view first; until that has opened, the plan is not idle
  // (blind review 21 okt: the next sheet was taken in that moment and lost when the wall view replaced the plan).
  const inPlanView = useFloorMapStore((s) => s.viewMode !== 'elevation');
  const wallViewAsked = useEditorUiStore((s) => s.elevationRequest !== null);
  const onPlan = inPlanView && !wallViewAsked;
  const nextOfFolder = useDrawingHandoff((s) => !!s.queue[0]?.folder);
  const busy = useRef(false);
  // A sheet of wall views is worked through in the dock, also in the wall view: the next sheet waits for "Fortsätt importen".
  const wallRun = useImportDock((s) => s.run !== null);
  const idle = !open && !pendingPages && !source && !layer && !folder && !wallRun && (!nextOfFolder || (!staging && onPlan));
  useEffect(() => {
    if (!idle || busy.current || queued === 0) return;
    const next = useDrawingHandoff.getState().take();
    if (!next) return;
    busy.current = true;
    void runHanded(next).finally(() => {
      busy.current = false;
    });
    // runHanded reads fresh state through its own closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle, queued]);

  const runHanded = async (drawing: HandedDrawing) => {
    if (drawing.kind === 'file') {
      dropAt.current = drawing.at ?? null;
      await handleLocal(drawing.file, drawing.via, drawing.folder);
    } else {
      dropAt.current = null;
      await handleStored(drawing, undefined, drawing.via, drawing.folder);
    }
  };

  // "Lägg till blad" in Lager (and the empty plan's upload) opens this door: each ask once. The count is
  // never reset, so a toolbar mounted again (Vägg → Plan) must not read an old ask as new (Cowork F604:
  // the dialog opened by itself, listing the file already uploaded).
  const pickerAsked = useDrawingHandoff((s) => s.pickerAsked);
  const pickerSeen = useRef(pickerAsked);
  useEffect(() => {
    if (pickerAsked > pickerSeen.current) onOpenChange(true);
    pickerSeen.current = pickerAsked;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerAsked]);

  // Several drawings at once: one list of what each sheet is, then in its order, one at a time.
  const folderFiles = useMemo<FolderFile[] | null>(
    () =>
      folder?.map((d) =>
        d.kind === 'file'
          ? { name: d.file.name, isPdf: isPdf(d.file), modified: d.file.lastModified, bytes: async () => new Uint8Array(await d.file.arrayBuffer()) }
          : {
              name: d.name,
              isPdf: d.isPdf,
              bytes: async () => {
                const signed = await getFileUrl(d.path);
                if (!signed) throw new Error('not signed');
                return new Uint8Array(await (await fetch(signed)).arrayBuffer());
              },
            },
      ) ?? null,
    [folder],
  );
  const startFolder = (reading: FolderReading, inNewPlan?: boolean) => {
    const handed = useDrawingHandoff.getState().folder ?? [];
    const going = reading.sheets.filter((s) => s.goesIn && s.role);
    useDrawingHandoff.getState().queueInOrder(
      going.map((s, i) => ({
        ...handed[s.index],
        folder: { n: i + 1, of: going.length, role: s.role!, why: s.why, ...(s.role === 'base' && inNewPlan !== undefined ? { inNewPlan } : {}) },
      }))
    );
    // Every sheet that is to go in stands in Lager as "inte inlagt" until it has: one the folder stops before,
    // or that is skipped, stays there with "Lägg in" (a sheet that went in drops off the list by its name).
    const notYet = going.map((s) => {
      const d = handed[s.index];
      return { name: s.name, why: s.why, what: t('floormap.folderImport.notLaidIn', 'inte inlagt: mappen avbröts före bladet, eller så hoppades det över'), notLaidIn: true, ...(d.kind === 'stored' ? { path: d.path, isPdf: d.isPdf } : {}) };
    });
    rememberLeftOut([...reading.sheets.filter((s) => !s.goesIn).map((s) => ({ name: s.name, why: s.why, what: sheetWhat(t, s, reading.baseRooms) })), ...notYet]);
  };
  const closeFolder = useCallback(() => useDrawingHandoff.getState().closeFolder(), []);
  // A room marked on the plan is where photos go, unless they plainly show another (Carl 27 nov).
  const markedRoom = () => {
    const { shapes, selectedShapeIds } = useFloorMapStore.getState();
    const name = selectedShapeIds.length === 1 ? shapes.find((s) => s.id === selectedShapeIds[0] && s.type === 'room')?.name?.trim() : undefined;
    return name ? { room: name, roomSoft: true } : undefined;
  };
  // Lägg in: only drawings go the road they always went; photos, receipts or a camera photo open the sheet.
  const routeAdded = async (added: DroppedFile[]) => {
    const { files: opened, failed } = await openAdded(added);
    if (failed) toast.info(t('addSheet.zipFailed', { count: failed, defaultValue_one: '1 fil i zip-mappen gick inte att öppna', defaultValue_other: '{{count}} filer i zip-mappen gick inte att öppna' }));
    const files = opened.filter(isDrawingFile);
    if (!files.length) return void toast.info(t('addSheet.nothingIn', 'Det finns inga ritningar eller bilder där'));
    const { sorted } = await sayingSoWhenMany(files.length, () => sortAdded(files));
    if (onlyDrawings(sorted)) {
      if (files.length === 1) return handleLocal(files[0]);
      onOpenChange(false);
      return useDrawingHandoff.getState().hand(files.map((file) => ({ kind: 'file' as const, file, via: 'button' as const })));
    }
    onOpenChange(false);
    useAddStore.getState().open(sorted, markedRoom());
  };

  // Stable: the reader restarts its reading when this changes, and the camera now moves while it is open.
  const closeSource = useCallback(() => setSource(null), []);

  return (
    <>
      <UnderlayPicker
        projectId={projectId}
        open={open}
        onOpenChange={(o) => {
          if (o) dropAt.current = null;
          onOpenChange(o);
        }}
        onPick={(file, page) => void handleStored(file, page)}
        title={t('addSheet.title', 'Lägg in')}
        examples
        onUploadKind={(files, kind) => {
          // A tile said what the files are: straight down that road, nothing asked.
          if (kind === 'drawing') {
            if (files.length > 1) {
              onOpenChange(false);
              useDrawingHandoff.getState().hand(files.map((file) => ({ kind: 'file' as const, file, via: 'button' as const })));
            } else void handleLocal(files[0]);
            return;
          }
          onOpenChange(false);
          useAddStore.getState().open(files.map((file) => ({ file, kind })), markedRoom());
          useAddStore.getState().commit();
        }}
        description={t(
          'floormap.drawingImport.description',
          'En planritning, en väggvy eller en bild. Jag läser den på din dator och säger vad jag hittar innan något läggs in.'
        )}
        linkRow={
          <ListingLinkRow
            onRead={(read) => {
              // What the link gave opens as dropped files do: the heaps, each with what it becomes.
              onOpenChange(false);
              useAddStore.getState().open(read.sorted, { fromLink: true });
            }}
          />
        }
        onUploadLocal={(file) => void routeAdded(pickedFiles([file]))}
        onUploadMany={(files) => void routeAdded(files)}
      />
      <FolderImportDialog files={idleForFolder(open, pendingPages, source, layer, staging) ? folderFiles : null} onStart={startFolder} onCancel={closeFolder} />
      <UnderlayPageDialog
        open={pendingPages !== null}
        name={pendingPages?.name ?? ''}
        pageCount={pendingPages?.pageCount ?? 1}
        onPick={(page) => {
          const pending = pendingPages;
          setPendingPages(null);
          if (pending) void startPdf(pending.bytes, pending.name, page, pending.asLayer);
        }}
        onCancel={() => setPendingPages(null)}
      />
      <VectorImportDialog projectId={projectId} source={source} viewCenter={center} onClose={closeSource} onReopen={setSource} />
      <LayerNextSteps layer={layer} original={original} onClose={() => setLayer(null)} viewCenter={center} />
    </>
  );
};

/** The folder list waits for whatever else is being asked to finish. */
const idleForFolder = (open: boolean, ...busy: unknown[]) => !open && busy.every((b) => !b);

/**
 * The folder's sheets that were not laid in, with their reason, on the plan (viewSettings): Lager lists
 * them under the drawings that went in, grey, so "varför kom inte kaplistan in?" has an answer there.
 */
function rememberLeftOut(rows: NonNullable<ViewSettings['sheetsLeftOut']>) {
  const store = useFloorMapStore.getState();
  const planId = store.currentPlanId;
  const plan = store.plans.find((p) => p.id === planId);
  if (!planId || !plan || !rows.length) return;
  const kept = (plan.viewSettings?.sheetsLeftOut ?? []).filter((r) => !rows.some((n) => n.name === r.name));
  const viewSettings = { ...plan.viewSettings, sheetsLeftOut: [...kept, ...rows] };
  store.updatePlan(planId, { viewSettings });
  if (!isPlannerHome()) void updatePlanInDB(planId, { viewSettings }, { quiet: true });
}

/** A picture lies under the plan: what can be done with it, said where it happened. */
const LayerNextSteps = ({ layer, original, onClose, viewCenter }: { layer: FloorMapShape | null; original: { current: Blob | null }; onClose: () => void; viewCenter: () => { x: number; y: number } }) => {
  const { t } = useTranslation();
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState<PictureCandidate | null>(null);
  const chosen = (choice: string) => analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice });
  const close = () => {
    setReading(false);
    setFound(null);
    onClose();
  };
  /** The old road: the picture to the AI tracer, approved stage by stage. */
  const traceWithAi = (shape: FloorMapShape) => {
    useEditorUiStore.getState().setTraceLayerId(shape.id);
    close();
  };
  // Renofine reads the rooms itself (the vision model only gives the names); the AI tracer only
  // when that finds fewer than two rooms (BACKLOG picture-trace-gpt-boxes-killinge-2026-10-19).
  const trace = async () => {
    if (!layer) return;
    chosen('trace');
    setReading(true);
    const picture = await (async () => {
      // The file as given when there is one: a layer kept only in the browser is a JPEG copy, and its
      // blur takes the window's glass lines with it (Killinge in the demo: the living room ran out).
      const numbered = (n: number) => t('floormap.vectorImport.roomFallback', 'Rum {{n}}', { n });
      if (original.current) return readImageAsPicture(original.current, layer.name ?? '', numbered);
      if (!layer.imageUrl) return null;
      const signed = await getFileUrl(layer.imageUrl);
      if (!signed) return null;
      return readImageAsPicture(await (await fetch(signed)).blob(), layer.name ?? '', numbered);
    })().catch((error) => {
      console.error('Reading the picture failed:', error);
      return 'failed' as const;
    });
    setReading(false);
    // Not read (offline, too many reads this hour): said, and nothing is sent anywhere else.
    if (picture === 'failed') {
      analytics.capture(AnalyticsEvents.DRAWING_IMPORT_READ, { kind: 'picture', outcome: 'failed' });
      toast.error(t('floormap.drawingImport.pictureFailed', 'Kunde inte läsa bilden just nu. Försök igen om en stund.'));
      return;
    }
    if (picture) {
      // What a picture gave, for the import funnel: how many rooms, how many named, where the scale came from.
      analytics.capture(AnalyticsEvents.DRAWING_IMPORT_READ, {
        kind: 'picture',
        outcome: 'rooms',
        rooms: picture.indoorRooms,
        named: picture.namedIndoor,
        nameless: !!picture.nameless,
        scale: picture.scaleSource,
      });
      setFound(picture);
      return;
    }
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_READ, { kind: 'picture', outcome: 'ai_trace' });
    toast.info(t('floormap.drawingImport.pictureFallback', 'Jag hittar inga rum jag litar på i bilden, så AI ritar av den i stället, ett steg i taget.'));
    traceWithAi(layer);
  };
  const calibrate = () => {
    if (!layer) return;
    chosen('calibrate');
    useFloorMapStore.getState().setSelectedShapeIds([layer.id]);
    useFloorMapStore.getState().setActiveTool('calibrate');
    close();
  };
  const roomFallbackName = (n: number, kind?: 'balcony') =>
    kind === 'balcony' ? t('floormap.vectorImport.balconyFallback', 'Balcony') : t('floormap.vectorImport.roomFallback', 'Rum {{n}}', { n });
  // In the import's dock at the left edge, the picture framed beside it: never a modal over what it asks about
  // (beslut 16 okt; blind review 4 nov: the picture was hidden behind the dialog's dimming).
  return layer ? (
    <ImportDock
      testId="layer-next-steps"
      sheet={{ name: layer.name ?? '' }}
      title={t('floormap.drawingImport.layerTitle', 'Bilden ligger under planen')}
      onClose={reading ? undefined : close}
      footer={
        !found && (
          <Button variant="ghost" size="sm" disabled={reading} onClick={() => { chosen('later'); close(); }} data-testid="layer-step-done">
            {t('floormap.drawingImport.later', 'Inget nu, jag ritar själv')}
          </Button>
        )
      }
    >
      <FrameLayer id={layer.id} />
      {found ? (
        <PictureSuggestion
          name={layer.name ?? ''}
          storeUnderlay={async () => {
            // The import lays the picture down again at the size it was read in, under its rooms.
            useFloorMapStore.getState().deleteShape(layer.id);
            return layer.imageUrl ?? null;
          }}
          viewCenter={viewCenter}
          roomFallbackName={roomFallbackName}
          onDone={close}
          found={found}
          writtenM2={null}
        />
      ) : reading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="layer-step-reading">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('floormap.drawingImport.readingPicture', 'Läser rummen ur bilden …')}
        </p>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {t('floormap.drawingImport.layerDescriptionDock', 'Du kan rita ovanpå den. Vad vill du göra nu?')}
          </p>
          <StepButton icon={PenLine} onClick={() => void trace()} testId="layer-step-trace" primary
            label={t('floormap.drawingImport.trace', 'Hämta rummen ur bilden')}
            hint={t('floormap.drawingImport.traceHintPictureAfter', 'Rumsnamnen läses av AI. Bara bilden skickas, ≈ 3 öre.')} />
          <StepButton icon={Ruler} onClick={calibrate} testId="layer-step-calibrate"
            label={t('floormap.drawingImport.calibrate', 'Sätt skalan')}
            hint={t('floormap.drawingImport.calibrateHint', 'Klicka på något vars längd du vet, så mäter allt du ritar rätt.')} />
        </div>
      )}
    </ImportDock>
  ) : null;
};

/** The picture just laid down, framed beside the dock once. */
const FrameLayer = ({ id }: { id: string }) => {
  useEffect(() => {
    frameBesideDock(boxOf([id]), 0.8);
  }, [id]);
  return null;
};

/** One way on from the picture; `primary` is the one most people want (blind review 3: three alike buttons, no lead). */
const StepButton = ({ icon: Icon, label, hint, onClick, testId, primary }: { icon: typeof PenLine; label: string; hint: string; onClick: () => void; testId: string; primary?: boolean }) => (
  <Button variant={primary ? 'default' : 'outline'} className="h-auto justify-start gap-3 py-3 text-left" onClick={onClick} data-testid={testId}>
    <Icon className={`h-4 w-4 shrink-0 ${primary ? 'text-primary-foreground/80' : 'text-gray-500'}`} />
    <span className="flex min-w-0 flex-col whitespace-normal">
      <span className="text-sm font-medium">{label}</span>
      <span className={`text-xs font-normal ${primary ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>{hint}</span>
    </span>
  </Button>
);

