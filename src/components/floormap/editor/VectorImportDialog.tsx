/**
 * "Läs väggar ur PDF" — an architect's vector drawing in, an editable plan out.
 *
 * Three questions, asked only when needed: which PDF (the project's own, or a
 * local file), which page (multi-page sets), and which scale. The scale is
 * found by trying the common ones and suggesting the one that yields the most
 * plausible rooms; the person sees the per-scale result and may override it.
 *
 * The PDF is read on the device from its bytes. A guest — who cannot upload —
 * gets the same walls and rooms; only the drawing-as-layer underneath needs
 * storage, and its absence is said out loud rather than blocking the import.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { getFileUrl } from '@/lib/fileUrl';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import { countPdfPages, readVectorPage, type VectorPage } from '@/lib/vectorPlan/readPdfPage';
import {
  CANDIDATE_SCALES,
  suggestScale,
  scalesToTry,
  type ScaleCandidate,
} from '@/lib/vectorPlan/scale';
import { evaluateScales, type ScaleRun } from '@/lib/vectorPlan/evaluateScales';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';
import { mainPlanOnly } from '@/lib/vectorPlan/mainPlan';
import { UnderlayPageDialog, UnderlayPicker, type UnderlayCandidate } from '../UnderlayPicker';
import { isPdf, uploadDerived } from '../utils/uploadPlanImage';
import { commitVectorImport, previewVectorImport } from './vectorImport';
import { floorsSkipped, hasFloorPatterns, importFindings, skippedElKinds, skippedKinds } from './importFindings';
import { ImportFindingsList } from './ImportFindingsList';
import { commitFloorOverlay, previewFloorOverlay } from './sheetOverlay';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { useFloorMapStore } from '../store';
import { createPlanInDB } from '../utils/plans';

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

interface Source {
  bytes: Uint8Array;
  name: string;
  pageNumber: number;
}

interface Props {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewCenter: () => { x: number; y: number };
}

const m2 = (mm2: number) => Math.round(mm2);

export const VectorImport = ({ projectId, open, onOpenChange, viewCenter }: Props) => {
  const { t } = useTranslation();
  const [pendingPages, setPendingPages] = useState<{ bytes: Uint8Array; name: string; pageCount: number } | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  // Stable: the scale step re-reads the PDF whenever its inputs change.
  const closeSource = useCallback(() => setSource(null), []);

  const readFailed = () => toast.error(t('floormap.vectorImport.readFailed', 'Kunde inte läsa PDF:en'));

  const startWith = async (bytes: Uint8Array, name: string, pageNumber?: number) => {
    onOpenChange(false);
    if (pageNumber === undefined) {
      const pageCount = await countPdfPages(bytes);
      if (pageCount === 0) return readFailed();
      if (pageCount > 1) {
        setPendingPages({ bytes, name, pageCount });
        return;
      }
    }
    setSource({ bytes, name, pageNumber: pageNumber ?? 1 });
  };

  const handleLocal = async (file: File) => {
    if (!isPdf(file)) {
      toast.error(t('floormap.vectorImport.notPdf', 'Välj en PDF'));
      return;
    }
    await startWith(new Uint8Array(await file.arrayBuffer()), file.name);
  };

  const handleStored = async (file: UnderlayCandidate, pageNumber: number) => {
    const signed = await getFileUrl(file.path);
    if (!signed) return readFailed();
    try {
      const bytes = new Uint8Array(await (await fetch(signed)).arrayBuffer());
      // The picker already asked which page.
      await startWith(bytes, file.name, pageNumber);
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
        pdfOnly
        title={t('floormap.vectorImport.pickerTitle', 'Välj arkitektritningen (PDF)')}
        description={t(
          'floormap.vectorImport.pickerDescription',
          'Väggar, dörrar och rum läses ur ritningens linjer på din dator. Ingen AI, inget skickas iväg.'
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
          if (pending) setSource({ bytes: pending.bytes, name: pending.name, pageNumber: page });
        }}
        onCancel={() => setPendingPages(null)}
      />
      <VectorImportDialog
        projectId={projectId}
        source={source}
        viewCenter={viewCenter}
        onClose={closeSource}
      />
    </>
  );
};

/** The scale step: try every candidate, suggest one, then lay the plan in. */
const VectorImportDialog = ({
  projectId,
  source,
  viewCenter,
  onClose,
}: {
  projectId: string;
  source: Source | null;
  viewCenter: () => { x: number; y: number };
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const [page, setPage] = useState<VectorPage | null>(null);
  const [candidates, setCandidates] = useState<ScaleCandidate[]>([]);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  // A home dropped on top of another drawing is two homes on one plan: start a
  // new plan by default whenever the current one already holds something.
  const [inNewPlan, setInNewPlan] = useState(false);
  // A flooring sheet of the home already on the plan: lay its floors on that
  // plan's rooms instead of drawing the home a second time (null = that, when possible).
  const [wholeSheet, setWholeSheet] = useState(false);
  useEffect(() => {
    if (!source) return;
    setWholeSheet(false);
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    setInNewPlan(shapes.some((s) => s.planId === currentPlanId && s.type !== 'image'));
  }, [source]);

  useEffect(() => {
    setPage(null);
    setUnticked(new Set());
    setCandidates([]);
    setSuggested(null);
    setChosen(null);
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
      const best = suggestScale(found, written);
      setPage(read);
      setCandidates(found);
      setSuggested(best?.scale ?? null);
      setChosen(best?.scale ?? found.find((c) => c.result.rooms.length > 0)?.scale ?? CANDIDATE_SCALES[2]);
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
  // What the chosen scale would place, counted the way the commit places it.
  const findings = useMemo(() => {
    if (!candidate || !page) return [];
    const preview = previewVectorImport(candidate, page.labels, roomFallbackName, page.floor, page.lines);
    return importFindings({
      ...preview.found,
      floorPatterns: hasFloorPatterns(page.hatch, candidate.result.rooms, candidate.mmPerUnit),
    });
  }, [candidate, page, roomFallbackName]);
  const overlay = useMemo(() => {
    if (!candidate || !page) return null;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    return previewFloorOverlay(candidate, page.floor, page.labels, shapes.filter((s) => s.planId === currentPlanId), page.lines);
  }, [candidate, page]);
  const floorOnly = overlay !== null && !wholeSheet;
  const placedCount = (id: string) => findings.find((f) => f.id === id)?.count ?? 0;
  const objectCount = findings
    .filter((f) => (f.fixtureKind || f.elKind) && !unticked.has(f.id))
    .reduce((sum, f) => sum + f.count, 0);
  const toggleFinding = (id: string, included: boolean) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (included) next.delete(id);
      else next.add(id);
      return next;
    });
  const suggestion = candidates.find((c) => c.scale === suggested) ?? null;

  /** The drawing itself as a calibrated layer: best effort, never blocking. */
  const storeUnderlay = async (src: Source, vp: VectorPage) => {
    try {
      const raster = await rasterizePdfPage(
        new File([src.bytes.slice()], src.name, { type: 'application/pdf' }),
        src.pageNumber,
        2400
      );
      if (!raster) return null;
      const storagePath = await uploadDerived(projectId, raster.file);
      return { storagePath, name: raster.file.name, pageWidthPt: vp.lines.width, pageHeightPt: vp.lines.height };
    } catch {
      return null;
    }
  };

  const placeFloor = () => {
    if (!overlay) return;
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const n = commitFloorOverlay(overlay, shapes.filter((s) => s.planId === currentPlanId), t('floormap.vectorImport.floorUndo', 'Golv ur ritningen'), currentPlanId || undefined);
    toast.success(
      n.electrical && !n.rooms
        ? t('floormap.vectorImport.elAdded', 'Lade in {{electrical}} el-objekt ur ritningen', n)
        : n.electrical
        ? t('floormap.vectorImport.sheetAdded', 'Lade in {{electrical}} el-objekt och golv i {{rooms}} rum ur ritningen', n)
        : t('floormap.vectorImport.floorAdded', 'Golvet ur ritningen ligger nu i {{rooms}} rum', n),
    );
    onClose();
  };

  const place = async () => {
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
    if (inNewPlan) {
      const plan = await createPlanInDB(projectId, source.name.replace(/\.pdf$/i, ''));
      if (!plan) {
        setPlacing(false);
        return;
      }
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
    const counts = commitVectorImport({
      candidate,
      labels: page.labels,
      viewCenter: viewCenter(),
      underlay: underlay ?? undefined,
      undoLabel: t('floormap.readWallsFromPdf', 'Läs väggar ur PDF'),
      roomFallbackName,
      skipFixtureKinds: skippedKinds(findings, unticked),
      floor: page.floor,
      skipFloors: floorsSkipped(unticked),
      lines: page.lines,
      skipElKinds: skippedElKinds(findings, unticked),
    });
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

  return (
    <Dialog open={source !== null} onOpenChange={(o) => !o && !placing && onClose()}>
      <DialogContent size="xl" className="md:max-h-[calc(100vh-14rem)]" data-testid="vector-import-dialog">
        <DialogHeader>
          <DialogTitle>{t('floormap.readWallsFromPdf', 'Läs väggar ur PDF')}</DialogTitle>
          <DialogDescription className="truncate">{source?.name}</DialogDescription>
        </DialogHeader>

        {reading || !page ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {progress
              ? t('floormap.vectorImport.tryingScales', 'Prövar skalor och letar rum… {{done}} av {{total}}', progress)
              : t('floormap.vectorImport.reading', 'Läser ritningen…')}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm" data-testid="vector-import-suggestion">
              {suggestion
                ? t('floormap.vectorImport.suggestion', 'Jag föreslår 1:{{scale}} — {{rooms}} rum, {{area}} m²', {
                    scale: suggestion.scale,
                    rooms: suggestion.result.rooms.length,
                    area: m2(suggestion.totalM2),
                  })
                : t(
                    'floormap.vectorImport.noScale',
                    'Jag hittar inga rum i den här ritningen. Mäklarplaner ritar ofta väggarna som fyllda ytor, och dem kan jag inte läsa än. Lägg den som underlag och rita av den, eller välj skala själv om det är en arkitektritning.'
                  )}
            </p>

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

            {overlay && (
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
                        {t('floormap.vectorImport.modeFloorHint', '{{rooms}} rum får golv, med {{zones}} golvzoner där golvet byter. Väggar och rum ändras inte.', {
                          rooms: overlay.rooms.length,
                          zones: overlay.floorZones,
                        })}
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
                    <span>{t('floormap.vectorImport.modeWhole', 'Lägg in hela ritningen')}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('floormap.vectorImport.modeWholeHint', 'Väggar, rum, dörrar och inredning en gång till, som en egen plan')}
                    </span>
                  </span>
                </label>
              </RadioGroup>
            )}

            {!floorOnly && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={inNewPlan}
                  onCheckedChange={(v) => setInNewPlan(v === true)}
                  disabled={placing}
                  data-testid="vector-import-new-plan"
                />
                {t('floormap.vectorImport.inNewPlan', 'Lägg i en ny plan "{{name}}"', {
                  name: source?.name.replace(/\.pdf$/i, '') ?? '',
                })}
              </label>
            )}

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
            {!floorOnly && <ImportFindingsList findings={findings} unticked={unticked} onToggle={toggleFinding} disabled={placing} />}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={placing}>
            {t('common.cancel', 'Avbryt')}
          </Button>
          <Button data-testid="vector-import-confirm" onClick={() => void place()} disabled={!candidate || placing}>
            {placing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {floorOnly
              ? overlay.elSymbols && !overlay.rooms.length
                ? t('floormap.vectorImport.confirmEl', 'Lägg in {{symbols}} el-objekt', { symbols: overlay.elSymbols })
                : overlay.elSymbols
                ? t('floormap.vectorImport.confirmSheet', 'Lägg in {{symbols}} el-objekt och golv i {{rooms}} rum', { symbols: overlay.elSymbols, rooms: overlay.rooms.length })
                : t('floormap.vectorImport.confirmFloor', 'Lägg golvet i {{rooms}} rum', { rooms: overlay.rooms.length })
              : findings.length
              ? t('floormap.vectorImport.confirmCounts', 'Lägg in {{rooms}} rum, {{walls}} väggar och {{objects}} objekt', {
                  rooms: placedCount('rooms'),
                  walls: placedCount('walls'),
                  objects: objectCount,
                })
              : t('floormap.vectorImport.confirm', 'Lägg in')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
