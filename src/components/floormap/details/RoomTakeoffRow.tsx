/**
 * Mängder (BACKLOG takeoff-from-the-drawing, step 2): the room's quantities
 * read off the drawing, in one row of the room panel. Closed it says the two
 * numbers a builder asks for first; open it lists wall per face, skirting,
 * floor per zone and a count per object, with a button that copies it all as
 * plain lines for the quote or a supplier mail.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { roomTakeoff, type RoomTakeoff } from '../editor/takeoff/roomTakeoff';
import { worktopTakeoff } from '../editor/takeoff/worktopTakeoff';
import { getAdminDefaults } from '../canvas/constants';
import { floorMaterialLabel } from '../utils/roomFinish';
import { Row } from './panelParts';
import { RoomArticles } from './RoomArticles';
import { skirtingOf } from '../editor/geometry/roomSurfaces';
import { useSkirtingWords } from './SkirtingRow';
import { useEditorUiStore } from '../editor/state/uiStore';

// One decimal on every row, so the lines add up when read side by side (user test F20).
const num = (v: number) => v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sqm = (v: number) => `${num(v)} m²`;
const m = (mm: number) => `${num(mm / 1000)} m`;

const OPENING_KEYS = {
  door: ['floormap.opening.door', 'Dörr'],
  window: ['floormap.opening.window', 'Fönster'],
  inner_window: ['floormap.opening.innerWindow', 'Innerfönster'],
  balcony_door: ['floormap.opening.balconyDoor', 'Balkongdörr'],
  sliding: ['floormap.opening.sliding', 'Skjutdörr'],
  passage: ['floormap.opening.passage', 'Öppning'],
  niche: ['floormap.opening.niche', 'Nisch'],
} as const;

interface Line {
  label: string;
  value: string;
  sub?: boolean;
}

export function RoomTakeoffRow({
  room,
  shapes,
  projectId,
  open,
  onToggle,
}: {
  room: FloorMapShape;
  shapes: FloorMapShape[];
  projectId: string | null;
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const takeoff: RoomTakeoff = useMemo(() => roomTakeoff(room, shapes, getAdminDefaults().wallHeightMM), [room, shapes]);
  const kitchen = useMemo(() => worktopTakeoff(room, shapes), [room, shapes]);
  // The last row of the panel opens downwards: once open, bring its lines into view (CW-F19).
  const linesRef = useRef<HTMLDListElement>(null);
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => linesRef.current?.scrollIntoView({ block: 'nearest' }), 250);
    return () => window.clearTimeout(timer);
  }, [open]);
  const skirtingWords = useSkirtingWords();
  const skirting = skirtingOf(room);

  const lines: Line[] = [];
  lines.push({ label: t('takeoff.floor', 'Golv'), value: sqm(takeoff.floorSqm) });
  if (takeoff.zones.length) {
    for (const z of takeoff.zones) {
      const material = floorMaterialLabel(z.material);
      const name = z.label?.trim() || (material ? t(material.key, material.fallback) : t('floorDetails.zone.untitled', 'Zon'));
      lines.push({ label: name, value: sqm(z.sqm), sub: true });
    }
    lines.push({ label: t('takeoff.floorRest', 'Resten av golvet'), value: sqm(takeoff.floorOwnSqm), sub: true });
  }
  if (takeoff.faces.length) {
    lines.push({ label: t('takeoff.wallNet', 'Vägg netto'), value: sqm(takeoff.wallNetSqm) });
    if (takeoff.wallGrossSqm !== takeoff.wallNetSqm) lines.push({ label: t('takeoff.wallGross', 'brutto'), value: sqm(takeoff.wallGrossSqm), sub: true });
    if (takeoff.wallOpeningsSqm > 0) lines.push({ label: t('takeoff.wallOpenings', 'minus dörrar och fönster'), value: sqm(takeoff.wallOpeningsSqm), sub: true });
    if (takeoff.wallBehindObjectsSqm > 0) lines.push({ label: t('takeoff.wallBehind', 'minus bakom skåp och vitvaror'), value: sqm(takeoff.wallBehindObjectsSqm), sub: true });
    // Chosen in Golvdetaljer: what is bought ("Golvlist 12,6 m · 70 mm slät"); never chosen: an estimate.
    if (takeoff.skirtingOff) lines.push({ label: t('skirtingDetails.row', 'Golvlist'), value: t('skirtingDetails.none', 'ingen') });
    else if (skirting) lines.push({ label: `${t('skirtingDetails.row', 'Golvlist')} · ${skirtingWords(skirting)}`, value: m(takeoff.skirtingMm) });
    else lines.push({ label: t('takeoff.skirting', 'Golvlist'), value: m(takeoff.skirtingMm) });
    if (takeoff.skirtingBehindObjectsMm > 0 && !takeoff.skirtingOff) {
      lines.push({ label: t('takeoff.skirtingBehind', 'ingen bakom skåp och vitvaror'), value: m(takeoff.skirtingBehindObjectsMm), sub: true });
    }
    if (takeoff.skirtingExceptMm > 0 && !takeoff.skirtingOff) {
      lines.push({ label: t('skirtingDetails.except', 'avdraget: där du valt bort den'), value: m(takeoff.skirtingExceptMm), sub: true });
    }
    lines.push({ label: t('takeoff.cornice', 'Taklist'), value: m(takeoff.corniceMm) });
  }
  if (takeoff.railingMm > 0) lines.push({ label: t('takeoff.railing', 'Räcke'), value: m(takeoff.railingMm) });
  // The kitchen: what is ordered from the stone or joinery supplier (C-F19).
  if (kitchen && kitchen.worktopMm > 0) {
    lines.push({
      label: t('takeoffKitchen.worktop', 'Bänkskiva'),
      value: `${m(kitchen.worktopMm)} · ${t('takeoffKitchen.pieces', { count: kitchen.pieces, defaultValue: kitchen.pieces === 1 ? '{{count}} bit' : '{{count}} bitar' })}`,
    });
    if (kitchen.splashbackMm > 0) {
      lines.push({
        label: t('takeoffKitchen.splashback', 'Stänkskiva {{h}} mm hög', { h: Math.round(kitchen.splashbackHeightMm).toLocaleString('sv-SE') }),
        value: m(kitchen.splashbackMm),
        sub: true,
      });
    } else {
      lines.push({ label: t('takeoffKitchen.noSplashback', 'Stänkskiva'), value: t('takeoffKitchen.noneChosen', 'ingen vald'), sub: true });
    }
  }
  if (kitchen && kitchen.plinthMm > 0) lines.push({ label: t('takeoffKitchen.plinth', 'Sockel under skåpen'), value: m(kitchen.plinthMm) });
  if (kitchen && kitchen.underLightMm > 0) lines.push({ label: t('takeoffKitchen.underLight', 'Belysning under överskåpen'), value: m(kitchen.underLightMm) });
  for (const [kind, n] of Object.entries(takeoff.openings)) {
    const [key, fallback] = OPENING_KEYS[kind as keyof typeof OPENING_KEYS];
    lines.push({ label: t(key, fallback), value: `${n} ${t('takeoff.pcs', 'st')}` });
  }
  for (const o of takeoff.objects) {
    lines.push({ label: t(o.nameKey, o.name), value: `${o.count} ${t('takeoff.pcs', 'st')}` });
  }
  if (takeoff.spots > 0) lines.push({ label: t('takeoff.spots', 'Spottar på skenor'), value: `${takeoff.spots} ${t('takeoff.pcs', 'st')}` });
  if (takeoff.drawers > 0) lines.push({ label: t('takeoff.drawers', 'Lådor i skåpen'), value: `${takeoff.drawers} ${t('takeoff.pcs', 'st')}` });
  if (takeoff.hearthSqm > 0) lines.push({ label: t('takeoff.hearth', 'Golvskydd framför spisen'), value: `${takeoff.hearthSqm.toLocaleString('sv-SE')} m²` });
  // Fasning: what is torn out, apart from the finished room above.
  const gone = takeoff.demolition;
  if (gone.wallSqm > 0 || gone.openings > 0 || gone.objects > 0) {
    lines.push({ label: t('takeoff.demolition', 'Rivs'), value: '' });
    if (gone.wallSqm > 0) lines.push({ label: t('takeoff.demolitionWall', 'vägg'), value: sqm(gone.wallSqm), sub: true });
    if (gone.openings > 0) lines.push({ label: t('takeoff.demolitionOpenings', 'dörrar och fönster'), value: `${gone.openings} ${t('takeoff.pcs', 'st')}`, sub: true });
    if (gone.objects > 0) lines.push({ label: t('takeoff.demolitionObjects', 'skåp, vitvaror och annat'), value: `${gone.objects} ${t('takeoff.pcs', 'st')}`, sub: true });
  }

  const summary = takeoff.faces.length
    ? `${sqm(takeoff.wallNetSqm)} ${t('takeoff.wallShort', 'vägg')} · ${m(takeoff.skirtingMm)} ${t('takeoff.skirtingShort', 'list')}`
    : takeoff.railingMm > 0
      ? `${sqm(takeoff.floorSqm)} · ${m(takeoff.railingMm)} ${t('takeoff.railingShort', 'räcke')}`
      : sqm(takeoff.floorSqm);

  const copy = () => {
    const name = room.name?.trim() || t('floorDetails.unnamed', 'Rum utan namn');
    // Sort, Antal and Enhet in their own columns, as the whole plan's copy (Cowork varv 5, F513):
    // "2,4 m · 2 bitar" gives 2,4 · m · 2 bitar; a value without a number ("ingen") stays whole.
    const cells = (value: string) => {
      const hit = /^([\d\s\u00a0.,−-]+)\s+(\S+)(.*)$/.exec(value);
      return hit ? [hit[1].trim(), `${hit[2]}${hit[3]}`] : [value, ''];
    };
    const head = [t('planTakeoff.kind', 'Sort'), t('planTakeoff.qty', 'Antal'), t('planTakeoff.unit', 'Enhet')].join('\t');
    const text = [name, head, ...lines.map((l) => [`${l.sub ? '  ' : ''}${l.label}`, ...cells(l.value)].join('\t'))].join('\n');
    navigator.clipboard.writeText(text).then(
      () => toast.success(t('takeoff.copied', 'Mängderna är kopierade')),
      () => toast.error(t('takeoff.copyFailed', 'Kunde inte kopiera'))
    );
  };

  return (
    <Row info id="room-takeoff" label={t('takeoff.row', 'Mängder')} value={summary} open={open} onToggle={onToggle}>
      <dl ref={linesRef} className="space-y-1 text-[12px]" data-testid="room-takeoff-lines">
        {lines.map((l, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3">
            <dt className={l.sub ? 'pl-3 text-gray-500' : 'text-gray-700'}>{l.label}</dt>
            <dd className={l.sub ? 'tabular-nums text-gray-500' : 'tabular-nums text-gray-900'}>{l.value}</dd>
          </div>
        ))}
      </dl>
      {!takeoff.faces.length && !takeoff.railingMm && (
        <p className="mt-2 text-[11px] text-gray-500">{t('takeoff.noWalls', 'Rita väggar runt rummet så räknas väggyta och list.')}</p>
      )}
      <button
        type="button"
        onClick={copy}
        data-testid="room-takeoff-copy"
        className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border text-[12px] text-gray-700 hover:bg-gray-50"
      >
        <Copy className="h-3.5 w-3.5" />
        {t('takeoff.copy', 'Kopiera mängderna')}
      </button>
      <p className="mt-1.5 text-[11px] text-gray-500">{t('takeoff.help', 'Räknat ur ritningen. Ändrar du väggar, öppningar eller skåp räknas det om.')}</p>
      <button
        type="button"
        onClick={() => useEditorUiStore.getState().setPlanTakeoffOpen(true)}
        data-testid="room-takeoff-whole-plan"
        className="mt-1 text-[11px] text-gray-600 underline decoration-dotted underline-offset-2 hover:text-gray-900"
      >
        {t('planTakeoff.fromRoom', 'Se mängderna för hela planen')}
      </button>
      <RoomArticles takeoff={takeoff} kitchen={kitchen} shapes={shapes} projectId={projectId} />
    </Row>
  );
}
