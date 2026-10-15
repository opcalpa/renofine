/**
 * "Ladda upp en ritning": one door in for every drawing (BACKLOG
 * import-one-door-ask-and-suggest). The person picks a file — from the
 * project or the computer, image or PDF — and the planner says what it is:
 *
 * - a PDF with line work goes to the reader (VectorImportDialog), which tells
 *   a plan from wall views and asks only when it cannot;
 * - a picture, or a PDF that is a picture inside, lies down as a layer under
 *   the plan, and the next steps are offered on it: trace it, set its scale,
 *   or let AI read it. Those used to be menu choices you had to know to pick.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PenLine, Ruler, Sparkles } from 'lucide-react';
import { getFileUrl } from '@/lib/fileUrl';
import { countPdfPages } from '@/lib/vectorPlan/readPdfPage';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AIFloorPlanImport } from '@/components/project/AIFloorPlanImport';
import { UnderlayPageDialog, UnderlayPicker, type UnderlayCandidate } from '../UnderlayPicker';
import { isPdf, planLayerFromStoredFile, uploadPlanImage } from '../utils/uploadPlanImage';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { VectorImportDialog, type DrawingSource } from './VectorImportDialog';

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
  const [ai, setAi] = useState<{ url?: string; name: string } | null>(null);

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

  const handleLocal = async (file: File) => {
    const fromDisk = (page: number) => uploadPlanImage(projectId, file, planId(), viewCenter(), page);
    if (!isPdf(file)) {
      onOpenChange(false);
      await placeLayer(file.name, () => fromDisk(1));
      return;
    }
    await startPdf(new Uint8Array(await file.arrayBuffer()), file.name, undefined, fromDisk);
  };

  const handleStored = async (file: UnderlayCandidate, pageNumber: number) => {
    const fromProject = (page: number) => planLayerFromStoredFile(projectId, file.path, file.name, planId(), viewCenter(), page);
    if (!file.isPdf) {
      onOpenChange(false);
      await placeLayer(file.name, () => fromProject(1));
      return;
    }
    const signed = await getFileUrl(file.path);
    if (!signed) return readFailed();
    try {
      const bytes = new Uint8Array(await (await fetch(signed)).arrayBuffer());
      // The picker already asked which page.
      await startPdf(bytes, file.name, pageNumber, fromProject);
    } catch {
      readFailed();
    }
  };

  return (
    <>
      <UnderlayPicker
        projectId={projectId}
        open={open}
        onOpenChange={onOpenChange}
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
      <VectorImportDialog projectId={projectId} source={source} viewCenter={viewCenter} onClose={() => setSource(null)} />
      <LayerNextSteps
        layer={layer}
        onClose={() => setLayer(null)}
        onAi={async () => {
          const picture = layer;
          setLayer(null);
          const url = picture?.imageUrl ? (await getFileUrl(picture.imageUrl)) ?? undefined : undefined;
          setAi({ url, name: picture?.name ?? '' });
        }}
      />
      {/* The picture already lying under the plan is the one AI reads: no second upload. */}
      <AIFloorPlanImport
        key={ai?.url ?? 'none'}
        projectId={projectId}
        open={ai !== null}
        onOpenChange={(o) => !o && setAi(null)}
        onImportComplete={() => setAi(null)}
        initialImageUrl={ai?.url}
        initialFileName={ai?.name}
      />
    </>
  );
};

/** A picture lies under the plan: what can be done with it, said where it happened. */
const LayerNextSteps = ({ layer, onClose, onAi }: { layer: FloorMapShape | null; onClose: () => void; onAi: () => void }) => {
  const { t } = useTranslation();
  const trace = () => {
    if (!layer) return;
    useEditorUiStore.getState().setTraceLayerId(layer.id);
    onClose();
  };
  const calibrate = () => {
    if (!layer) return;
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
              'Jag hittar inga linjer att läsa väggar ur, så "{{name}}" ligger som ett lager du kan rita på. Vad vill du göra nu?',
              { name: layer?.name ?? '' }
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <StepButton icon={PenLine} onClick={trace} testId="layer-step-trace"
            label={t('floormap.drawingImport.trace', 'Rita av den, rum för rum')}
            hint={t('floormap.drawingImport.traceHint', 'Jag föreslår väggar och rum ur bilden, du godkänner dem ett i taget.')} />
          <StepButton icon={Ruler} onClick={calibrate} testId="layer-step-calibrate"
            label={t('floormap.drawingImport.calibrate', 'Sätt skalan')}
            hint={t('floormap.drawingImport.calibrateHint', 'Klicka på något vars längd du vet, så mäter allt du ritar rätt.')} />
          <StepButton icon={Sparkles} onClick={onAi} testId="layer-step-ai"
            label={t('floormap.drawingImport.ai', 'Låt AI läsa av den')}
            hint={t('floormap.drawingImport.aiHint', 'Bilden skickas till AI, som ritar en grov plan du rättar efteråt.')} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} data-testid="layer-step-done">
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

