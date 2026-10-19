/**
 * "Ladda upp en ritning": one door in for every drawing (BACKLOG
 * import-one-door-ask-and-suggest). The person picks a file — from the
 * project or the computer, image or PDF — and the planner says what it is:
 *
 * - a PDF with line work goes to the reader (VectorImportDialog), which tells
 *   a plan from wall views and asks only when it cannot;
 * - a picture, or a PDF that is a picture inside, lies down as a layer under
 *   the plan, and the next steps are offered on it: trace it (AI, one step at
 *   a time) or set its scale. Those used to be menu choices you had to know to pick.
 *
 * Files dropped on the canvas, sent from Filer or dropped as a folder arrive
 * through the handoff queue and take this same road, one at a time.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PenLine, Ruler } from 'lucide-react';
import { getFileUrl } from '@/lib/fileUrl';
import { countPdfPages } from '@/lib/vectorPlan/readPdfPage';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { UnderlayPageDialog, UnderlayPicker, type UnderlayCandidate } from '../UnderlayPicker';
import { isPdf, planLayerFromStoredFile, uploadPlanImage } from '../utils/uploadPlanImage';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { useDrawingHandoff, type DrawingVia, type HandedDrawing } from './state/drawingHandoff';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { VectorImportDialog, type DrawingSource } from './VectorImportDialog';
import { homeEvent } from './sync/plannerHomeEvents';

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
  /** Where a dropped file was let go: it lands there, not in the middle of the view. */
  const dropAt = useRef<{ x: number; y: number } | null>(null);
  const center = () => dropAt.current ?? viewCenter();
  const started = (via: DrawingVia, isPdfFile: boolean) =>
    analytics.capture(AnalyticsEvents.DRAWING_IMPORT_STARTED, { via, file_kind: isPdfFile ? 'pdf' : 'image' });

  const readFailed = () => toast.error(t('floormap.vectorImport.readFailed', 'Kunde inte läsa PDF:en'));

  /** Lay a picture down as a layer, said at once (reading and uploading takes seconds, Cowork F103). */
  const placeLayer = async (name: string, make: () => Promise<FloorMapShape | null>) => {
    const toastId = toast.loading(t('floormap.layerUploading', 'Lägger in "{{name}}" som underlag…', { name }));
    const shape = await make();
    toast.dismiss(toastId);
    if (!shape) return null;
    useFloorMapStore.getState().addShape(shape);
    setLayer(shape);
    return shape;
  };

  const startPdf = async (bytes: Uint8Array, name: string, pageNumber: number | undefined, asLayer: (page: number) => Promise<FloorMapShape | null>) => {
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
    setSource({ bytes, name, pageNumber: page, asLayer: () => placeLayer(name, () => asLayer(page)) });
  };

  const planId = () => useFloorMapStore.getState().currentPlanId || undefined;

  const handleLocal = async (file: File, via: DrawingVia = 'button') => {
    homeEvent('imported_own', { via });
    started(via, isPdf(file));
    const fromDisk = (page: number) => uploadPlanImage(projectId, file, planId(), center(), page);
    if (!isPdf(file)) {
      onOpenChange(false);
      await placeLayer(file.name, () => fromDisk(1));
      return;
    }
    await startPdf(new Uint8Array(await file.arrayBuffer()), file.name, undefined, fromDisk);
  };

  const handleStored = async (file: Pick<UnderlayCandidate, 'path' | 'name' | 'isPdf'>, pageNumber: number | undefined, via: DrawingVia = 'button') => {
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
      await startPdf(bytes, file.name, pageNumber, fromProject);
    } catch {
      readFailed();
    }
  };

  // Handed drawings are taken one at a time, when nothing else is being asked.
  const queued = useDrawingHandoff((s) => s.queue.length);
  const busy = useRef(false);
  const idle = !open && !pendingPages && !source && !layer;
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
      await handleLocal(drawing.file, drawing.via);
    } else {
      dropAt.current = null;
      await handleStored(drawing, undefined, drawing.via);
    }
  };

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
        title={t('floormap.drawingImport.title', 'Ladda upp en ritning')}
        description={t(
          'floormap.drawingImport.description',
          'En planritning, en väggvy eller en bild. Jag läser den på din dator och säger vad jag hittar innan något läggs in.'
        )}
        onUploadLocal={(file) => void handleLocal(file)}
      />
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
      <VectorImportDialog projectId={projectId} source={source} viewCenter={center} onClose={() => setSource(null)} onReopen={setSource} />
      <LayerNextSteps layer={layer} onClose={() => setLayer(null)} />
    </>
  );
};

/** A picture lies under the plan: what can be done with it, said where it happened. */
const LayerNextSteps = ({ layer, onClose }: { layer: FloorMapShape | null; onClose: () => void }) => {
  const { t } = useTranslation();
  const chosen = (choice: string) => analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice });
  const trace = () => {
    if (!layer) return;
    chosen('trace');
    useEditorUiStore.getState().setTraceLayerId(layer.id);
    onClose();
  };
  const calibrate = () => {
    if (!layer) return;
    chosen('calibrate');
    useFloorMapStore.getState().setSelectedShapeIds([layer.id]);
    useFloorMapStore.getState().setActiveTool('calibrate');
    onClose();
  };
  return (
    <Dialog open={layer !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md" data-testid="layer-next-steps">
        <DialogHeader>
          <DialogTitle>{t('floormap.drawingImport.layerTitle', 'Bilden ligger under planen')}</DialogTitle>
          <DialogDescription>
            {t(
              'floormap.drawingImport.layerDescription',
              '"{{name}}" ligger som ett lager under planen, så du kan rita på den. Vad vill du göra nu?',
              // The layer is a rendered picture of the PDF; the person knows it by the file they picked.
              { name: (layer?.name ?? '').replace(/\.(png|jpe?g|webp)$/i, '') }
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <StepButton icon={PenLine} onClick={trace} testId="layer-step-trace"
            label={t('floormap.drawingImport.trace', 'Rita av den, rum för rum')}
            hint={t('floormap.drawingImport.traceHintAi', 'Bilden skickas till AI, som föreslår rum, väggar och dörrar. Du godkänner dem ett steg i taget, på planen du står i.')} />
          <StepButton icon={Ruler} onClick={calibrate} testId="layer-step-calibrate"
            label={t('floormap.drawingImport.calibrate', 'Sätt skalan')}
            hint={t('floormap.drawingImport.calibrateHint', 'Klicka på något vars längd du vet, så mäter allt du ritar rätt.')} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => { chosen('later'); onClose(); }} data-testid="layer-step-done">
            {t('floormap.drawingImport.later', 'Inget nu, jag ritar själv')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const StepButton = ({ icon: Icon, label, hint, onClick, testId }: { icon: typeof PenLine; label: string; hint: string; onClick: () => void; testId: string }) => (
  <Button variant="outline" className="h-auto justify-start gap-3 py-3 text-left" onClick={onClick} data-testid={testId}>
    <Icon className="h-4 w-4 shrink-0 text-gray-500" />
    <span className="flex min-w-0 flex-col whitespace-normal">
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs font-normal text-muted-foreground">{hint}</span>
    </span>
  </Button>
);

