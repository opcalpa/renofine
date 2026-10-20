/**
 * "Läs väggen ur en ritning": pick the architect's PDF, and the elevation that
 * shows this wall is found by its width, read, and laid on the wall — the tiled
 * band on this face, the cabinets at their drawn size. One undo step.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { readVectorPage } from '@/lib/vectorPlan/readPdfPage';
import type { FloorMapShape } from '../types';
import type { WallSideKey } from '../editor/geometry/wallSides';
import { execute } from '../editor/core/commands';
import { commit, transaction } from '../editor/core/executor';
import { cabinetShapes, countBoxes, FIT_SHARE, isWet, matchViews, type HostAt, type ViewMatch } from './elevationImport';
import { handEdited, landOnWall } from '../editor/importMerge';
import { useFloorMapStore } from '../store';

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
  preloaded?: { bytes: Uint8Array; name: string } | null;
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

  useEffect(() => {
    if (!open) return;
    setMatches(null);
    setFileName(null);
    setChosen(0);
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
    setChosen(0);
  };

  const match = matches?.[chosen] ?? null;
  const ownChanges = useFloorMapStore((st) => st.shapes.filter((x) => x.wallRelative?.wallId === wall.id && handEdited(x)).length);
  const n = match ? countBoxes(match.view) : null;
  // The wall's lower band runs its whole length: only tiles over most of it make one.
  const tileMm = match && match.view.tileShare >= BAND_SHARE ? match.view.tileTopMm : null;
  const partialTiles = match && match.view.tileTopMm !== null && !tileMm ? Math.round(match.view.tileShare * 100) : null;

  const apply = () => {
    if (!match) return;
    const label = t('elevationImport.undo', 'Vägg ur ritning');
    const kinds = new Set<'base' | 'wall' | 'tall'>([...(upper ? (['wall'] as const) : []), ...(lower ? (['base', 'tall'] as const) : [])]);
    const importId = `elevation-import-${Date.now()}`;
    const cabinets = cabinetShapes(match.view, kinds, { hostAt, planId, roomId, zIndex: 100, vanityName: t('elevationImport.vanity', 'Kommod') }).map((c) => ({
      ...c,
      metadata: { ...c.metadata, importId, importName: fileName ?? undefined },
    }));
    // Koppla före skapa: the plan's module where the view draws a tall cabinet becomes that cabinet.
    const landing = landOnWall(cabinets, useFloorMapStore.getState().shapes);
    transaction(label, () => {
      if (tiles && tileMm) {
        const current = wall.sides?.[side] ?? {};
        const sides = { ...wall.sides, [side]: { ...current, lower: { material: 'tile' as const, heightMM: tileMm, color: current.lower?.color ?? null } } };
        execute('shape.update', { id: wall.id, updates: { sides } });
      }
      if (landing.add.length) commit(label, landing.add.map((shape) => ({ op: 'add' as const, shape })));
      for (const u of landing.update) execute('shape.update', u);
      if (landing.remove?.length) execute('shape.delete', { ids: landing.remove, confirmed: true });
    });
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
    toast.success(
      what.length
        ? t('elevationImport.done', 'Väggen har fått {{what}} ur ritningen', { what: what.join(t('elevationImport.and', ' och ')) })
        : t('elevationImport.doneNothing', 'Väggen stämmer redan med ritningen'),
      outcome.length && (landing.update.length || landing.remove?.length || landing.kept?.length) ? { description: outcome.join(', ') } : undefined,
    );
    onClose();
  };

  const nothing = !!match && !(tiles && tileMm) && !(upper && n!.wall) && !(lower && n!.base + n!.tall);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {/* The wall view is a full-screen layer at z-[200]; the base z-50 opens behind it. */}
      <DialogContent size="md" className="z-[300]" overlayClassName="z-[300]" data-testid="elevation-import-dialog">
        <DialogHeader>
          <DialogTitle>{t('elevationImport.title', 'Läs väggen ur en ritning')}</DialogTitle>
          <DialogDescription>
            {t('elevationImport.intro', 'Ur arkitektens väggvyer läggs vyn som är lika bred som väggen ({{mm}} mm) på väggen, med kakel och skåp i ritad storlek.', { mm: mmText(wallLengthMm) })}
          </DialogDescription>
        </DialogHeader>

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
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('elevationImport.reading', 'Letar väggvyer i {{name}}…', { name: fileName ?? '' })}
          </div>
        ) : !matches ? (
          <Button variant="outline" onClick={() => input.current?.click()} data-testid="elevation-import-pick">
            {t('elevationImport.pick', 'Välj PDF')}
          </Button>
        ) : !matches.length ? (
          <p className="text-sm text-muted-foreground">
            {t('elevationImport.none', 'Hittade ingen väggvy i {{name}}. En väggvy är ritad med golv, tak och väggarna i ändarna.', { name: fileName ?? '' })}
          </p>
        ) : (
          <div className="space-y-4">
            <RadioGroup value={String(chosen)} onValueChange={(v) => setChosen(Number(v))} className="gap-2" data-testid="elevation-import-views">
              {matches.map((m, i) => (
                <label key={i} className="flex items-start gap-2 text-sm">
                  <RadioGroupItem value={String(i)} className="mt-0.5" />
                  <span className="flex min-w-0 flex-col">
                    <span>
                      {t('elevationImport.view', 'Vy {{w}} × {{h}} mm (1:{{scale}})', { w: mmText(m.view.widthMm), h: mmText(m.view.heightMm), scale: m.scale })}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {m.off <= FIT_SHARE
                        ? t('elevationImport.fits', 'Lika bred som väggen')
                        : t('elevationImport.differs', '{{mm}} mm från väggens längd', { mm: mmText(Math.abs(m.view.widthMm - wallLengthMm)) })}
                    </span>
                  </span>
                </label>
              ))}
            </RadioGroup>

            {match && n && (
              <div className="space-y-2 border-t pt-3 text-sm">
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
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel', 'Avbryt')}
          </Button>
          {matches?.length ? (
            <Button onClick={apply} disabled={!match || nothing} data-testid="elevation-import-apply">
              {t('elevationImport.apply', 'Lägg på väggen')}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
