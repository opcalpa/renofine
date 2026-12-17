/**
 * Mängder för hela planen (takeoff-from-the-drawing, våg 4): what the whole
 * flat needs, summed per sort over every room on the plan — floor per
 * material, wall to paint, skirting, worktop, and a count per object sort —
 * with one button that copies it as tab-separated rows (sort, antal, enhet) to
 * paste into a quote or a spreadsheet. Same counter as each room's Mängder.
 */
import type { RoomSkirting } from './geometry/roomSurfaces';
import { TRIM_KINDS, type TrimSort } from './geometry/openingTrim';
import { useSkirtingWords } from '../details/SkirtingRow';
import { wallPaintChip } from '../utils/roomFinish';
import { paintLabel } from '@/lib/paintColour';
import { REACH_CLASS, reachProps, showShapes } from './legendReach';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useFloorMapStore } from '../store';
import { allCircuits, circuitLine, fedBy, unassigned } from './objects/circuits';
import { getAdminDefaults } from '../canvas/constants';
import { floorMaterialLabel } from '../utils/roomFinish';
import { useEditorUiStore } from './state/uiStore';
import { planTakeoff } from './takeoff/planTakeoff';
import { tradePoints } from '@/lib/pointEstimate';
import { PlanPriceSum } from '../details/PlanPriceSum';

const OPENING_KEYS = {
  door: ['floormap.opening.door', 'Dörr'],
  window: ['floormap.opening.window', 'Fönster'],
  inner_window: ['floormap.opening.innerWindow', 'Innerfönster'],
  balcony_door: ['floormap.opening.balconyDoor', 'Balkongdörr'],
  sliding: ['floormap.opening.sliding', 'Skjutdörr'],
  passage: ['floormap.opening.passage', 'Öppning'],
  niche: ['floormap.opening.niche', 'Nisch'],
} as const;

type Unit = 'm²' | 'm' | 'st';

interface Line {
  label: string;
  qty: number;
  unit: Unit;
  sub?: boolean;
  /** Said after the quantity on screen (bänkskivans bitar), left out of the copied row. */
  extra?: string;
  /** The rooms the row is about: a click marks them on the plan (domen 8 dec § 1, the legend's grammar). */
  roomIds?: string[];
  testId?: string;
}

const fmt = (v: number, unit: Unit) =>
  unit === 'st' ? String(v) : v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** isDemo: the example project or her own sheet, where prices live in this browser only. */
export function PlanTakeoffDialog({ isDemo = false }: { isDemo?: boolean }) {
  const { t } = useTranslation();
  const open = useEditorUiStore((s) => s.planTakeoffOpen);
  const setOpen = useEditorUiStore((s) => s.setPlanTakeoffOpen);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const projectId = useFloorMapStore((s) => s.currentProjectId);
  const takeoff = useMemo(() => (open ? planTakeoff(shapes, planId, getAdminDefaults().wallHeightMM) : null), [open, shapes, planId]);

  // The planner listens to Esc on the window too; the dialog closes on it whichever handler runs first.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, setOpen]);

  const words = useSkirtingWords();
  const skirtingName = (sk: RoomSkirting) => {
    const chip = wallPaintChip(sk.color ?? null);
    const colour = paintLabel(sk.paint) ?? (chip ? t(chip.labelKey, chip.fallback).toLowerCase() : t('skirtingDetails.whiteShort', 'vit'));
    return `${words(sk)} ${colour}`;
  };
  const trimName = (sort: TrimSort) => {
    const kind = TRIM_KINDS.find((k) => k.value === sort.kind);
    const chip = wallPaintChip(sort.color ?? null);
    const colour = paintLabel(sort.paint) ?? (chip ? t(chip.labelKey, chip.fallback).toLowerCase() : t('skirtingDetails.whiteShort', 'vit'));
    return `${sort.widthMM} mm ${kind ? t(kind.labelKey, kind.fallback) : ''} ${colour}`.replace(/\s+/g, ' ');
  };
  const roomsWord = (n: number) => t('planTakeoff.rooms', { count: n, defaultValue: '{{count}} rum' });
  const lines: Line[] = [];
  if (takeoff) {
    lines.push({ label: t('takeoff.floor', 'Golv'), qty: takeoff.floorSqm, unit: 'm²' });
    if (takeoff.overlapSqm > 0) lines.push({ label: t('planTakeoff.overlap', 'rum som ligger på varandra, dragna av så golvet räknas en gång'), qty: takeoff.overlapSqm, unit: 'm²', sub: true });
    if (takeoff.floors.length > 1 || takeoff.floors[0]?.material) {
      for (const f of takeoff.floors) {
        const material = floorMaterialLabel(f.material);
        lines.push({ label: material ? t(material.key, material.fallback) : t('planTakeoff.floorUnchosen', 'golv inte valt'), qty: f.sqm, unit: 'm²', sub: true });
      }
    }
    if (takeoff.wallGrossSqm > 0) {
      lines.push({ label: t('takeoff.wallNet', 'Vägg netto'), qty: takeoff.wallNetSqm, unit: 'm²' });
      if (takeoff.wallGrossSqm !== takeoff.wallNetSqm) lines.push({ label: t('takeoff.wallGross', 'brutto'), qty: takeoff.wallGrossSqm, unit: 'm²', sub: true });
      lines.push({ label: t('takeoff.skirting', 'Golvlist'), qty: takeoff.skirtingMm / 1000, unit: 'm' });
      // One row per sort when there is more than one, or a choice to name: "70 mm slät · 6 rum".
      const sorts = takeoff.skirtings;
      if (sorts.length > 1 || sorts[0]?.skirting) {
        sorts.forEach((g, i) =>
          lines.push(
            g.skirting
              ? { label: skirtingName(g.skirting), qty: g.mm / 1000, unit: 'm', sub: true, extra: roomsWord(g.roomIds.length), roomIds: g.roomIds, testId: `plan-takeoff-skirting-${i}` }
              : { label: t('planTakeoff.skirtingUnchosen', 'rum där golvlist inte är vald'), qty: g.mm / 1000, unit: 'm', sub: true, extra: roomsWord(g.roomIds.length), roomIds: g.roomIds, testId: 'plan-takeoff-skirting-unchosen' },
          ),
        );
      }
      lines.push({ label: t('takeoff.cornice', 'Taklist'), qty: takeoff.corniceMm / 1000, unit: 'm' });
    }
    // Foder per sort, both sides of a door counted (domen 8 dec § 3); a row marks its openings.
    if (takeoff.trims.length > 0) {
      lines.push({ label: t('takeoff.trim', 'Foder'), qty: takeoff.trims.reduce((n, g) => n + g.mm, 0) / 1000, unit: 'm' });
      takeoff.trims.forEach((g, i) =>
        lines.push({
          label: trimName(g.sort),
          qty: g.mm / 1000,
          unit: 'm',
          sub: true,
          extra: t('planTakeoff.openings', { count: g.openingIds.length, defaultValue: '{{count}} öppningar' }),
          roomIds: g.openingIds,
          testId: `plan-takeoff-trim-${i}`,
        }),
      );
    }
    if (takeoff.railingMm > 0) lines.push({ label: t('takeoff.railing', 'Räcke'), qty: takeoff.railingMm / 1000, unit: 'm' });
    if (takeoff.worktopMm > 0) {
      lines.push({
        label: t('takeoffKitchen.worktop', 'Bänkskiva'),
        qty: takeoff.worktopMm / 1000,
        unit: 'm',
        extra: t('takeoffKitchen.pieces', { count: takeoff.worktopPieces, defaultValue: takeoff.worktopPieces === 1 ? '{{count}} bit' : '{{count}} bitar' }),
      });
    }
    if (takeoff.splashbackMm > 0) lines.push({ label: t('planTakeoff.splashback', 'Stänkskiva'), qty: takeoff.splashbackMm / 1000, unit: 'm' });
    if (takeoff.plinthMm > 0) lines.push({ label: t('takeoffKitchen.plinth', 'Sockel under skåpen'), qty: takeoff.plinthMm / 1000, unit: 'm' });
    if (takeoff.underLightMm > 0) lines.push({ label: t('takeoffKitchen.underLight', 'Belysning under överskåpen'), qty: takeoff.underLightMm / 1000, unit: 'm' });
    for (const [kind, n] of Object.entries(takeoff.openings)) {
      const [key, fallback] = OPENING_KEYS[kind as keyof typeof OPENING_KEYS];
      lines.push({ label: t(key, fallback), qty: n, unit: 'st' });
    }
    for (const o of takeoff.objects) lines.push({ label: t(o.nameKey, o.name), qty: o.count, unit: 'st' });
    // Elcentralens grupper: the points each feeds, a row marks them (BACKLOG electrical-panel-circuits).
    const onPlan = shapes.filter((x) => !planId || !x.planId || x.planId === planId);
    const groups = allCircuits(onPlan);
    if (groups.length) {
      const loose = unassigned(onPlan);
      const fedIds = groups.map(({ circuit }) => fedBy(circuit, onPlan).map((x) => x.id));
      lines.push({ label: t('circuits.takeoff', 'El per grupp'), qty: fedIds.reduce((n, ids) => n + ids.length, 0), unit: 'st' });
      groups.forEach(({ circuit }, i) =>
        lines.push({ label: `${t('circuits.group', 'Grupp')} ${circuitLine(circuit)}`, qty: fedIds[i].length, unit: 'st', sub: true, roomIds: fedIds[i], testId: `plan-takeoff-circuit-${circuit.nr}` }),
      );
      if (loose.length) lines.push({ label: t('circuits.legendLoose', 'Utan grupp'), qty: loose.length, unit: 'st', sub: true, roomIds: loose.map((x) => x.id), testId: 'plan-takeoff-circuit-loose' });
    }
    if (takeoff.spots > 0) lines.push({ label: t('takeoff.spots', 'Spottar på skenor'), qty: takeoff.spots, unit: 'st' });
    if (takeoff.drawers > 0) lines.push({ label: t('takeoff.drawers', 'Lådor i skåpen'), qty: takeoff.drawers, unit: 'st' });
    if (takeoff.hearthSqm > 0) lines.push({ label: t('takeoff.hearth', 'Golvskydd framför spisen'), qty: takeoff.hearthSqm, unit: 'm²' });
    const gone = takeoff.demolition;
    if (gone.wallSqm > 0) lines.push({ label: `${t('takeoff.demolition', 'Rivs')}: ${t('takeoff.demolitionWall', 'vägg')}`, qty: gone.wallSqm, unit: 'm²' });
    if (gone.openings > 0) lines.push({ label: `${t('takeoff.demolition', 'Rivs')}: ${t('takeoff.demolitionOpenings', 'dörrar och fönster')}`, qty: gone.openings, unit: 'st' });
    if (gone.objects > 0) lines.push({ label: `${t('takeoff.demolition', 'Rivs')}: ${t('takeoff.demolitionObjects', 'skåp, vitvaror och annat')}`, qty: gone.objects, unit: 'st' });
  }

  // El and VVS as the trades count them: points, which the task's estimate prices per point.
  const counts = (takeoff?.objects ?? []).map((o) => ({ def: o.defId, count: o.count }));
  const elPoints = tradePoints(counts, 'electrical').points;
  const vvsPoints = tradePoints(counts, 'plumbing').points;

  const unitLabel = (u: Unit) => (u === 'st' ? t('takeoff.pcs', 'st') : u);

  const copy = () => {
    // Column names first (blind review 22 okt: the plan's name sat where "Sort" belongs).
    const head = [t('planTakeoff.kind', 'Sort'), t('planTakeoff.qty', 'Antal'), t('planTakeoff.unit', 'Enhet')].join('\t');
    const rows = lines.map((l) => `${l.sub ? '  ' : ''}${l.label}\t${fmt(l.qty, l.unit)}\t${unitLabel(l.unit)}`);
    navigator.clipboard.writeText([head, ...rows].join('\n')).then(
      () => toast.success(t('planTakeoff.copied', 'Mängderna är kopierade. Klistra in dem i offerten eller ett kalkylark.')),
      () => toast.error(t('takeoff.copyFailed', 'Kunde inte kopiera')),
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="md" className="max-h-[85dvh] overflow-y-auto md:max-h-[calc(100vh-14rem)]" data-testid="plan-takeoff-dialog">
        <DialogHeader>
          <DialogTitle>{t('planTakeoff.title', 'Mängder för hela planen')}</DialogTitle>
          <DialogDescription>
            {takeoff && takeoff.rooms > 0
              ? t('planTakeoff.summary', { count: takeoff.rooms, defaultValue: 'Alla {{count}} rum på planen tillsammans, räknat ur ritningen.' })
              : t('planTakeoff.noRooms', 'Det finns inga rum på planen än. Rita väggar runt ett rum så räknas golv, vägg och list.')}
          </DialogDescription>
        </DialogHeader>
        {lines.length > 0 && (
          <>
            <dl className="space-y-1 text-[13px]" data-testid="plan-takeoff-lines">
              {lines.map((l, i) => (
                <div
                  key={i}
                  className={`flex items-baseline justify-between gap-3 border-b border-gray-100 py-1 last:border-0 ${l.roomIds ? REACH_CLASS : ''}`}
                  {...(l.roomIds ? { ...reachProps(() => l.roomIds ?? [], l.testId ?? `plan-takeoff-line-${i}`), onClick: () => { setOpen(false); showShapes(l.roomIds ?? []); } } : {})}
                >
                  <dt className={l.sub ? 'pl-3 text-gray-500' : 'text-gray-700'}>{l.label}</dt>
                  <dd className={l.sub ? 'tabular-nums text-gray-500' : 'tabular-nums text-gray-900'}>
                    {fmt(l.qty, l.unit)} {unitLabel(l.unit)}
                    {l.extra ? ` · ${l.extra}` : ''}
                  </dd>
                </div>
              ))}
            </dl>
            <PlanPriceSum shapes={shapes} planId={planId} projectId={isDemo ? null : projectId ?? null} />
            {(elPoints > 0 || vvsPoints > 0) && (
              <p className="rounded-md bg-gray-50 px-2.5 py-2 text-[12px] leading-snug text-gray-700" data-testid="plan-takeoff-points">
                {t('planTakeoff.points', {
                  el: elPoints,
                  vvs: vvsPoints,
                  defaultValue: 'El: {{el}} punkter · VVS: {{vvs}} punkter. Vad de kostar räknas i projektets el- och VVS-arbete under Budget, timmar per punkt, när ritningen är sparad i ett projekt.',
                })}
              </p>
            )}
            <button
              type="button"
              onClick={copy}
              data-testid="plan-takeoff-copy"
              className="mt-1 flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-[13px] text-gray-700 hover:bg-gray-50"
            >
              <Copy className="h-3.5 w-3.5" />
              {t('planTakeoff.copy', 'Kopiera alla mängder (sort, antal, enhet)')}
            </button>
            <p className="text-[11px] text-gray-500">
              {t('planTakeoff.help', 'En rad per sort med tabb emellan, så det hamnar i rätt kolumner när du klistrar in. Ändrar du ritningen räknas det om.')}
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
