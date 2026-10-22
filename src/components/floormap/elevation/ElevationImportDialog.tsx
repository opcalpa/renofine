/**
 * "Läs väggen ur en ritning": pick the architect's PDF, and the elevation that
 * shows this wall is found by its width, read, and laid on the wall — the tiled
 * band on this face, the cabinets at their drawn size. One undo step.
 *
 * Asked in the import's review dock beside the wall, never as a modal over it
 * (import-review-dock-one-diff-at-a-time): a view that draws the wall another
 * length shows both lengths on the wall itself while the question is open.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { readVectorPage } from '@/lib/vectorPlan/readPdfPage';
import type { FloorMapShape } from '../types';
import type { WallSideKey } from '../editor/geometry/wallSides';
import { execute } from '../editor/core/commands';
import { beginGesture, commit, endGesture, transaction, undo } from '../editor/core/executor';
import { cabinetShapes, countBoxes, FIT_SHARE, isWet, matchViews, type HostAt, type ViewMatch } from './elevationImport';
import { handEdited, landOnWall } from '../editor/importMerge';
import { useFloorMapStore } from '../store';
import { worldToMm } from '../editor/core/units';
import { originOf, wallHandEdited } from '../editor/drawingOrigin';
import { wallFaceLengthMm } from '../editor/geometry/faceLength';
import { answeredLength, chooseWallLength, lengthChosenLine, lengthQuestion, lengthQuestionText, type LengthAnswer, type LengthQuestion } from '../editor/lengthConflict';
import { ImportDock } from '../editor/review/ImportDock';
import { useImportDock } from '../editor/review/dockState';
import { continueImport } from '../editor/ElevationSheetChoice';
import { useDrawingHandoff } from '../editor/state/drawingHandoff';
import { LengthChoice } from './LengthChoice';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');
const BAND_SHARE = 0.5;

export function ElevationImportDialog({
  open,
  onClose,
  wall,
  side,
  wallLengthMm,
  hostAt,
  planId,
  roomId,
  standingOnWall,
  preloaded,
  singleWall = true,
}: {
  open: boolean;
  onClose: () => void;
  wall: FloorMapShape;
  side: WallSideKey;
  wallLengthMm: number;
  hostAt: HostAt;
  planId: string | undefined;
  roomId?: string;
  /** Objects already standing on the floor along this wall. */
  standingOnWall: number;
  /** A sheet already chosen on the plan ("Ladda upp en ritning"): read at once, no file question. */
  preloaded?: { bytes: Uint8Array; name: string; view?: { x0: number; floorY: number } } | null;
  /** The page is one wall, not a run of several: only then can the view's length be typed on it. */
  singleWall?: boolean;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [matches, setMatches] = useState<ViewMatch[] | null>(null);
  const [chosen, setChosen] = useState(0);
  const [tiles, setTiles] = useState(true);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [lengthAnswer, setLengthAnswer] = useState<LengthAnswer | null>(null);
  const [typedLength, setTypedLength] = useState('');
  /** The wall was given the view's length: the cabinets go in once the wall view has redrawn it (same Ångra step). */
  const [placeAfterLength, setPlaceAfterLength] = useState<string | null>(null);
  // Opened from the import's dock: this view is one of a sheet's, and laying it on moves the dock to the next.
  const run = useImportDock((s) => s.run);
  const inRun = !!run && !!preloaded && run.name === preloaded.name && run.bytes === preloaded.bytes;
  const waiting = useDrawingHandoff((s) => s.queue.some((d) => d.folder));

  useEffect(() => {
    if (!open) return;
    setMatches(null);
    setFileName(null);
    setChosen(0);
    setLengthAnswer(null);
    setTypedLength('');
    setTiles(true);
    setUpper(true);
    // What already stands where the drawing has a cabinet is updated, not doubled: safe to tick.
    setLower(true);
  }, [open, standingOnWall]);

  useEffect(() => {
    if (open && preloaded) void readBytes(preloaded.bytes, preloaded.name);
  }, [open, preloaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = async (file: File) => readBytes(new Uint8Array(await file.arrayBuffer()), file.name);

  const readBytes = async (bytes: Uint8Array, name: string) => {
    setReading(true);
    setFileName(name);
    const page = await readVectorPage(bytes, 1);
    setReading(false);
    if (!page) {
      toast.error(t('elevationImport.notVector', 'Det gick inte att läsa ritningen. Är det en PDF från ett ritprogram?'));
      return;
    }
    // One row per view: its best-fitting scale only.
    const all = matchViews(page.lines, page.floor, wallLengthMm);
    const seen = new Set<string>();
    const views = all.filter((m) => {
      const key = `${Math.round(m.view.x0)},${Math.round(m.view.floorY)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    setMatches(views.slice(0, 6));
    // The view the dock chose on the sheet, when it says which.
    const want = preloaded?.name === name ? preloaded.view : undefined;
    const near = want ? views.slice(0, 6).reduce((best, m, i, all) => (Math.abs(m.view.x0 - want.x0) + Math.abs(m.view.floorY - want.floorY) < Math.abs(all[best].view.x0 - want.x0) + Math.abs(all[best].view.floorY - want.floorY) ? i : best), 0) : 0;
    setChosen(near);
    setLengthAnswer(null);
  };

  const match = matches?.[chosen] ?? null;
  const ownChanges = useFloorMapStore((st) => st.shapes.filter((x) => x.wallRelative?.wallId === wall.id && handEdited(x)).length);
  const n = match ? countBoxes(match.view) : null;
  // The wall's lower band runs its whole length: only tiles over most of it make one.
  const tileMm = match && match.view.tileShare >= BAND_SHARE ? match.view.tileTopMm : null;
  const partialTiles = match && match.view.tileTopMm !== null && !tileMm ? Math.round(match.view.tileShare * 100) : null;
  // Krockfrågan: the view draws the wall another length than the plan has it (twin-drawings-accumulate).
  const question: LengthQuestion | null = useMemo(() => {
    if (!match || !singleWall) return null;
    const hand = !originOf(wall) || wallHandEdited(wall, worldToMm(1));
    // A plan drawn by hand or read before the scale was kept is taken as an overview, 1:100.
    const planScale = originOf(wall)?.scale ?? 100;
    return lengthQuestion(
      { mm: Math.round(match.view.widthMm), written: false, scale: match.scale, at: Date.now() },
      { mm: Math.round(wallLengthMm), written: false, scale: planScale, at: 0 },
      hand,
    );
  }, [match, singleWall, wall, wallLengthMm]);
  const answer: LengthAnswer = lengthAnswer ?? question?.preferred ?? 'skip';
  useEffect(() => {
    const set = useImportDock.getState().setCompare;
    set(open && question ? { wallId: wall.id, planMm: question.plan, viewMm: question.view } : null);
    return () => set(null);
  }, [open, question, wall.id]);
  const typedValue = typedLength || (question ? String(question.preferred === 'plan' ? question.plan : question.view) : '');
  const newLength = question ? answeredLength(question, answer, typedValue) : null;

  const label = t('elevationImport.undo', 'Vägg ur ritning');

  const apply = () => {
    if (!match) return;
    if (newLength === null) {
      transaction(label, () => place(null));
      return;
    }
    // One Ångra step for both: the wall's new length now, the cabinets once the view has redrawn the longer wall.
    beginGesture(label, { hideOverlays: false });
    const face = wallFaceLengthMm(useFloorMapStore.getState().shapes, wall.id, side);
    const target = face === null ? newLength : face + (newLength - wallLengthMm);
    const chosen = chooseWallLength(wall.id, target, label, face === null ? undefined : side);
    execute('shape.update', {
      id: wall.id,
      updates: { metadata: { ...useFloorMapStore.getState().shapes.find((s) => s.id === wall.id)?.metadata, lengthFrom: { drawing: fileName ?? null, mm: newLength } } },
    });
    setPlaceAfterLength(lengthChosenLine({ ...chosen, lengthMM: newLength }));
  };

  useEffect(() => {
    if (placeAfterLength === null) return;
    try {
      place(placeAfterLength);
    } finally {
      endGesture();
      setPlaceAfterLength(null);
    }
  }, [placeAfterLength]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Tiles and cabinets on the wall, with `lengthLine` said first when the wall's length changed. */
  const place = (lengthLine: string | null) => {
    if (!match) return;
    const kinds = new Set<'base' | 'wall' | 'tall'>([...(upper ? (['wall'] as const) : []), ...(lower ? (['base', 'tall'] as const) : [])]);
    const importId = `elevation-import-${Date.now()}`;
    const cabinets = cabinetShapes(match.view, kinds, { hostAt, planId, roomId, zIndex: 100, vanityName: t('elevationImport.vanity', 'Kommod') }).map((c) => ({
      ...c,
      metadata: { ...c.metadata, importId, importName: fileName ?? undefined },
    }));
    // Koppla före skapa: the plan's module where the view draws a tall cabinet becomes that cabinet.
    const landing = landOnWall(cabinets, useFloorMapStore.getState().shapes);
    {
      if (tiles && tileMm) {
        const current = wall.sides?.[side] ?? {};
        const sides = { ...wall.sides, [side]: { ...current, lower: { material: 'tile' as const, heightMM: tileMm, color: current.lower?.color ?? null } } };
        execute('shape.update', { id: wall.id, updates: { sides } });
      }
      if (landing.add.length) commit(label, landing.add.map((shape) => ({ op: 'add' as const, shape })));
      for (const u of landing.update) execute('shape.update', u);
      if (landing.remove?.length) execute('shape.delete', { ids: landing.remove, confirmed: true });
    }
    // What the view did to what stood there, said in counts (the living twin's four outcomes).
    const changed = landing.update.length - (landing.same ?? 0);
    const outcome = [
      landing.add.length ? t('elevationImport.outcomeNew', '{{count}} nya', { count: landing.add.length }) : null,
      changed ? t('elevationImport.outcomeChanged', '{{count}} fick ritningens mått', { count: changed }) : null,
      landing.same ? t('elevationImport.outcomeSame', '{{count}} stämde redan', { count: landing.same }) : null,
      landing.remove?.length ? t('elevationImport.outcomeRemoved', '{{count}} borttagna, finns inte i den här vyn', { count: landing.remove.length }) : null,
      landing.kept?.length ? t('elevationImport.outcomeKept', '{{count}} som du ändrat själv står kvar', { count: landing.kept.length }) : null,
    ].filter(Boolean);
    // The headline counts what the view put in or changed, not what already stood as drawn (blind review 20 okt).
    const placed = landing.add.length + changed;
    const what = [
      tiles && tileMm ? t('elevationImport.doneTiles', 'kakel till {{mm}} mm', { mm: mmText(tileMm) }) : null,
      placed ? t('elevationImport.doneObjects', '{{n}} objekt', { n: placed }) : null,
    ].filter(Boolean);
    const details = [lengthLine, outcome.length && (landing.update.length || landing.remove?.length || landing.kept?.length) ? outcome.join(', ') : null].filter(Boolean);
    toast.success(
      what.length
        ? t('elevationImport.done', 'Väggen har fått {{what}} ur ritningen', { what: what.join(t('elevationImport.and', ' och ')) })
        : lengthLine
          ? t('elevationImport.doneLength', 'Väggen har fått väggvyns längd')
          : t('elevationImport.doneNothing', 'Väggen stämmer redan med ritningen'),
      {
        ...(details.length ? { description: details.join(' ') } : {}),
        ...(lengthLine ? { duration: 8000, action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } } : {}),
      },
    );
    if (inRun) useImportDock.getState().settle('laid');
    onClose();
  };

  const nothing = !!match && newLength === null && !(tiles && tileMm) && !(upper && n!.wall) && !(lower && n!.base + n!.tall);

  const skip = () => {
    if (inRun) useImportDock.getState().settle('skipped');
    onClose();
  };

  if (!open) return null;
  const viewRow = (m: ViewMatch) => (
    <span className="flex min-w-0 flex-col">
      <span>{t('elevationImport.view', 'Vy {{w}} × {{h}} mm (1:{{scale}})', { w: mmText(m.view.widthMm), h: mmText(m.view.heightMm), scale: m.scale })}</span>
      <span className="text-xs text-muted-foreground">
        {Math.abs(m.view.widthMm - wallLengthMm) <= 5
          ? t('elevationImport.fits', 'Lika bred som väggen')
          : m.off <= FIT_SHARE && !singleWall
          ? t('elevationImport.fits', 'Lika bred som väggen')
          : t('elevationImport.differs', '{{mm}} mm från väggens längd', { mm: mmText(Math.abs(m.view.widthMm - wallLengthMm)) })}
      </span>
    </span>
  );
  const title = reading
    ? t('elevationImport.readingTitle', 'Läser väggvyn …')
    : question
    ? lengthQuestionText(question).question
    : matches?.length
    ? t('elevationImport.layTitle', 'Det här läggs på väggen ({{mm}} mm)', { mm: mmText(wallLengthMm) })
    : t('elevationImport.title', 'Läs väggen ur en ritning');

  return (
    <ImportDock
      inline
      testId="elevation-import-dialog"
      sheet={inRun ? run!.sheet : fileName ? { name: fileName } : null}
      view={inRun ? { n: run!.index + 1, of: run!.views.length } : null}
      title={title}
      // In a sheet's run the footer's Hoppa över vyn is the way out; a cross saying the same was read as "close the import".
      onClose={inRun ? undefined : skip}
      closeLabel={t('common.cancel', 'Avbryt')}
      aside={
        inRun ? (
          <button type="button" onClick={continueImport} className="mt-2 text-xs text-gray-600 underline decoration-gray-300 underline-offset-2 hover:text-gray-900" data-testid="import-dock-continue">
            {t(waiting ? 'importDock.continue' : 'importDock.finish', waiting ? 'Fortsätt importen' : 'Klar med väggvyerna')} ›
          </button>
        ) : null
      }
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={skip} data-testid="elevation-import-skip">
            {inRun ? t('importDock.skipView', 'Hoppa över vyn') : t('common.cancel', 'Avbryt')}
          </Button>
          {matches?.length ? (
            <Button size="sm" onClick={apply} disabled={!match || nothing || placeAfterLength !== null} data-testid="elevation-import-apply">
              {t('elevationImport.apply', 'Lägg på väggen')}
            </Button>
          ) : null}
        </>
      }
    >
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="hidden"
        data-testid="elevation-import-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void read(f);
          e.target.value = '';
        }}
      />

      {reading ? (
        <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('elevationImport.reading', 'Letar väggvyer i {{name}}…', { name: fileName ?? '' })}
        </div>
      ) : !matches ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            {t('elevationImport.intro', 'Ur arkitektens väggvyer läggs vyn som visar den här väggen ({{mm}} mm) på väggen, med kakel och skåp i ritad storlek.', { mm: mmText(wallLengthMm) })}
          </p>
          <Button variant="outline" size="sm" onClick={() => input.current?.click()} data-testid="elevation-import-pick">
            {t('elevationImport.pick', 'Välj PDF')}
          </Button>
        </div>
      ) : !matches.length ? (
        <p className="text-sm text-muted-foreground">
          {t('elevationImport.none', 'Hittade ingen väggvy i {{name}}. En väggvy är ritad med golv, tak och väggarna i ändarna.', { name: fileName ?? '' })}
        </p>
      ) : (
        <div className="space-y-4">
          {question && (
            <LengthChoice question={question} answer={answer} onAnswer={setLengthAnswer} typed={typedValue} onTyped={setTypedLength} />
          )}

          {match && n && (
            <div className={`space-y-2 text-sm ${question ? 'border-t pt-4' : ''}`} data-testid="elevation-import-lay">
              {question && <p className="font-medium text-gray-900">{t('elevationImport.layTitle', 'Det här läggs på väggen ({{mm}} mm)', { mm: mmText(newLength ?? wallLengthMm) })}</p>}
              {tileMm ? (
                <label className="flex items-center gap-2">
                  <Checkbox checked={tiles} onCheckedChange={(v) => setTiles(v === true)} data-testid="elevation-import-tiles" />
                  {t('elevationImport.tiles', 'Kakel från golvet till {{mm}} mm, på den här sidan av väggen', { mm: mmText(tileMm) })}
                </label>
              ) : null}
              {partialTiles !== null && (
                <p className="text-xs text-muted-foreground">
                  {t('elevationImport.partialTiles', 'Kaklet som bara täcker en del av väggen ({{share}} %) läggs inte in, eftersom kakel här alltid går längs hela väggen. Lägg det för hand om det behövs.', { share: partialTiles })}
                </p>
              )}
              {n.wall > 0 && (
                <label className="flex items-center gap-2">
                  <Checkbox checked={upper} onCheckedChange={(v) => setUpper(v === true)} />
                  {isWet(match.view)
                    ? t('elevationImport.mirror', '{{n}} spegel i ritad storlek och höjd', { n: n.wall })
                    : t('elevationImport.upper', '{{n}} överskåp i ritad storlek och höjd', { n: n.wall })}
                </label>
              )}
              {n.base + n.tall > 0 && (
                <label className="flex items-start gap-2">
                  <Checkbox checked={lower} onCheckedChange={(v) => setLower(v === true)} className="mt-0.5" />
                  <span className="flex min-w-0 flex-col">
                    <span>
                      {isWet(match.view) && !n.tall
                        ? t('elevationImport.vanityRow', '{{n}} kommod i ritad storlek', { n: n.base })
                        : t('elevationImport.lower', '{{base}} underskåp och {{tall}} högskåp i ritad storlek', { base: n.base, tall: n.tall })}
                    </span>
                    {standingOnWall > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {t('elevationImport.lowerHint', 'Längs väggen står redan {{n}} saker. Där ritningen har ett skåp får det som står där ritningens mått och sort, inget läggs dubbelt.', { n: standingOnWall })}
                      </span>
                    )}
                  </span>
                </label>
              )}
              {ownChanges > 0 && (
                <p className="text-xs text-muted-foreground" data-testid="elevation-import-own-changes">
                  {t('elevationImport.ownChanges', 'Du har själv flyttat eller ändrat {{n}} skåp som en tidigare vy lade här. De står kvar som du gjorde dem.', { n: ownChanges })}
                </p>
              )}
              {!tileMm && n.wall + n.base + n.tall === 0 && (
                <p className="text-muted-foreground">{t('elevationImport.empty', 'Vyn har inget kakel och inga skåp som går att läsa.')}</p>
              )}
            </div>
          )}

          {/* Which view of the sheet: settled when the import's dock chose it, else picked here. */}
          {matches.length > 1 && (
            <details className="border-t pt-3 text-sm" open={!inRun} data-testid="elevation-import-views">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
                {match ? viewRow(match) : <span />}
                <span className="shrink-0 text-xs text-gray-600 underline decoration-gray-300 underline-offset-2">{t('elevationImport.otherView', 'Byt vy')}</span>
              </summary>
              <RadioGroup value={String(chosen)} onValueChange={(v) => setChosen(Number(v))} className="mt-2 gap-2" data-testid="elevation-import-views-list">
                {matches.map((m, i) => (
                  <label key={i} className="flex items-start gap-2 text-sm">
                    <RadioGroupItem value={String(i)} className="mt-0.5" />
                    {viewRow(m)}
                  </label>
                ))}
              </RadioGroup>
            </details>
          )}
          {matches.length === 1 && (
            <div className="border-t pt-3 text-sm" data-testid="elevation-import-views">
              {viewRow(matches[0])}
            </div>
          )}
        </div>
      )}
    </ImportDock>
  );
}
