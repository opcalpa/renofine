/**
 * Teckenförklaring for the floor plan (golvlegenden, skiva E2): lists only
 * what this plan's rooms actually use — "Parkett, slipas och lackas",
 * "Nytt, matchar befintligt", "Golvvärme" — with the swatch the plan draws
 * and the rooms it covers. Hidden with Teckenförklaring under Golv in Visning. Shown in LegendDock.
 */

import { washRoomColor } from './render/roomTone';
import i18n from '@/i18n/config';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { floorLegendRows, HEATING_STROKE, type FloorLegendRow } from '../utils/floorLegend';
import { floorPatternFor, floorSwatchUrl } from '../canvas/utils/floorPattern';
import { zoneAsFloor, zoneRoomAreas } from '../utils/floorZones';
import type { FloorMapShape, FloorZone } from '../types';
import { planAreas } from '../utils/planAreas';
import { planTakeoff } from './takeoff/planTakeoff';
import { getAdminDefaults } from '../canvas/constants';
import { HIDE_KEYS } from './planLayers';
import { planReview } from './review/planReview';
import { showFinding } from './review/reviewActions';
import { useMeasuresGuessed } from './measuresGuessed';
import { REACH_CLASS, reachProps } from './legendReach';

const RowSwatch = ({ row }: { row: FloorLegendRow }) => {
  const piece = floorPatternFor(row.look.pattern, row.material);
  const url = piece ? floorSwatchUrl(piece, null) : null;
  return (
    <span className="relative mt-px inline-block h-5 w-8 shrink-0 overflow-hidden rounded-[3px] border border-black/20" style={{ backgroundColor: row.look.fill ?? washRoomColor(row.tint) ?? '#f3f4f6' }}>
      {url && (
        <span
          className="absolute inset-0"
          style={{ backgroundImage: `url("${url}")`, backgroundSize: 'cover', opacity: row.look.patternOpacity }}
        />
      )}
    </span>
  );
};

const dec = (v: number) => v.toLocaleString(i18n.resolvedLanguage ?? i18n.language ?? 'sv', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "Kök · Klinker", or for a zone across rooms "Kök 12,4 + Vardagsrum 3,1 = 15,5 m²". */
function zoneName(zone: FloorZone, room: FloorMapShape, rooms: FloorMapShape[]): string | undefined {
  const label = zone.label?.trim();
  const parts = zoneRoomAreas(zone, rooms).filter((p) => p.name);
  if (parts.length > 1) {
    const sum = `${parts.map((p) => `${p.name} ${dec(p.m2)}`).join(' + ')} = ${dec(parts.reduce((n, p) => n + p.m2, 0))} m²`;
    return label ? `${label}: ${sum}` : sum;
  }
  return label && room.name ? `${room.name} · ${label}` : label || room.name;
}

/** The legend folded to one line (dom 3 dec § 6.1): the plan's floor area and how many kinds of floor it has. */
export function useFloorSummary(): { m2: number; kinds: number } | null {
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  return useMemo(() => {
    const areas = planAreas(shapes, planId);
    if (!areas.rooms) return null;
    const rooms = shapes.filter((s) => s.type === 'room' && (s.planId === planId || !s.planId));
    const floors = rooms.flatMap((r) => [r, ...(r.floorZones ?? []).map((z) => ({ ...r, ...zoneAsFloor(z), id: z.id }) as FloorMapShape)]);
    return { m2: areas.floorM2, kinds: floorLegendRows(floors).length };
  }, [shapes, planId]);
}

/** The floor legend's rows, or null when the plan has nothing to list. */
export function useFloorLegend(): ReactNode {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const legendHidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories.includes(HIDE_KEYS.floorLegend));

  const rooms = useMemo(
    () => shapes.filter((s) => s.type === 'room' && (s.planId === planId || !s.planId)),
    [shapes, planId]
  );
  // Each floor zone counts as a floor of its own, listed under its room's name —
  // or, when it runs on into the next room, as the m² it covers in each.
  const floors = useMemo(
    () =>
      rooms.flatMap((r) => [
        r,
        ...(r.floorZones ?? []).map((z) => ({ ...r, ...zoneAsFloor(z), id: z.id, name: zoneName(z, r, rooms) }) as FloorMapShape),
      ]),
    [rooms]
  );
  const rows = useMemo(() => floorLegendRows(floors), [floors]);
  // A zone is a floor of its own, but what a click selects is the room it lies in.
  const roomOfFloor = useMemo(() => new Map(rooms.flatMap((r) => [[r.id, r.id] as const, ...(r.floorZones ?? []).map((z) => [z.id, r.id] as const)])), [rooms]);
  const roomIds = (ids: string[]) => [...new Set(ids.map((id) => roomOfFloor.get(id)).filter((id): id is string => !!id))];
  const heated = useMemo(() => floors.filter((r) => r.floorHeating), [floors]);
  const areas = useMemo(() => planAreas(shapes, planId), [shapes, planId]);
  // The plan's quantities beside its area (beslut 4 nov § 2): what the drawing adds up to, without opening a room.
  const takeoff = useMemo(() => planTakeoff(shapes, planId, getAdminDefaults().wallHeightMM), [shapes, planId]);
  // A picture laid in at a guessed scale: every size is about, until the person gives one (beslut 5 nov).
  const guessed = useMeasuresGuessed();
  const about = guessed ? '≈ ' : '';
  const metres = (mm: number) => `${about}${dec(mm / 1000)} m`;
  const m2 = (v: number) => `${about}${dec(v)} m²`;
  const setScale = () => {
    const store = useFloorMapStore.getState();
    const picture = [...store.shapes].reverse().find((sh) => sh.type === 'image' && (!sh.planId || sh.planId === planId) && !sh.hidden);
    store.setSelectedShapeIds(picture ? [picture.id] : []);
    store.setActiveTool('calibrate');
  };
  const showOverlap = () => {
    const f = planReview(useFloorMapStore.getState().shapes, planId).find((x) => x.kind === 'overlap');
    if (f) showFinding(f);
  };

  if (legendHidden || (rows.length === 0 && heated.length === 0 && areas.rooms === 0 && areas.outdoorRooms === 0)) return null;

  // "Parkett · befintligt, slipas och lackas" — the state reads as a qualifier.
  const label = (row: FloorLegendRow) => {
    const material = row.materialLabel ? t(row.materialLabel.key, row.materialLabel.fallback) : row.material;
    const state = row.stateLabel ? t(row.stateLabel.key, row.stateLabel.fallback) : null;
    if (!material) return state ?? '';
    return state ? `${material} · ${state.charAt(0).toLocaleLowerCase()}${state.slice(1)}` : material;
  };

  return (
    <ul className="space-y-1.5 px-3 py-2.5" data-testid="floor-legend">
      {(areas.rooms > 0 || areas.outdoorRooms > 0) && (
        <li className="space-y-0.5 border-b pb-2 tabular-nums" data-testid="plan-areas">
          {areas.rooms > 0 && (
            <>
              {guessed && (
                <button
                  type="button"
                  onClick={setScale}
                  className="block w-full pb-1 text-left text-[11px] leading-snug text-amber-700 hover:underline"
                  data-testid="plan-areas-guessed"
                >
                  {t('planAreas.guessed', 'Måtten är gissade ur bilden. Klicka och mät något du vet längden på, så stämmer allt.')}
                </button>
              )}
              <span className="flex justify-between gap-4" title={t('planAreas.floorHint', 'Rummen, mätta till väggarnas insida. Det golvläggaren köper efter.')}>
                <span className="text-gray-500">{t('planAreas.floor', 'Golvyta')}</span>
                <span className="text-gray-900" data-testid="plan-areas-floor">{m2(areas.floorM2)}</span>
              </span>
              {areas.floorBySource.map((src) => (
                <span
                  key={src.importId ?? 'drawn'}
                  className="flex justify-between gap-4 pl-2 text-[11px]"
                  title={t('planAreas.sourceHint', 'Planen har rum från flera ritningar. Golvytan ovan räknar alla; här står varje ritnings egen del.')}
                  data-testid={`plan-areas-source-${src.importId ?? 'drawn'}`}
                >
                  <span className="min-w-0 truncate text-gray-500">
                    {src.importId === null
                      ? t('planAreas.sourceDrawn', 'ritat i planen')
                      : src.name?.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '') ?? t('floormap.imports.unnamed', 'ritningen')}
                  </span>
                  <span className="text-gray-700">{m2(src.floorM2)}</span>
                </span>
              ))}
              {areas.overlapM2 > 0 && (
                <button
                  type="button"
                  onClick={showOverlap}
                  className="flex w-full justify-between gap-4 text-left text-[11px] text-amber-700 hover:underline"
                  title={t('planAreas.overlapHint', 'Två rum täcker samma golv. Golvytan räknar det en gång. Klicka = visa var. Se över ritningen rättar det.')}
                  data-testid="plan-areas-overlap"
                >
                  <span>{t('planAreas.overlap', 'Rum ligger på varandra, räknat en gång')}</span>
                  <span>{m2(areas.overlapM2)}</span>
                </button>
              )}
              {takeoff.wallNetSqm > 0 && (
                // One line, so the dock does not grow over the drawing (golden: the typed wall length).
                <span
                  className="flex justify-between gap-4 text-[11px]"
                  title={`${t('planAreas.wallHint', 'Väggarna i alla rum, dörrar och fönster avdragna. Det målaren och plattsättaren räknar på.')} ${t('planAreas.skirtingHint', 'Golvlist runt alla rum, dörröppningar avdragna.')}`}
                  data-testid="plan-areas-wall"
                >
                  <span className="text-gray-500">{t('planAreas.wall', 'Vägg')} · {t('planAreas.skirting', 'Golvlist').toLocaleLowerCase()}</span>
                  <span className="text-gray-900">
                    {m2(takeoff.wallNetSqm)} · <span data-testid="plan-areas-skirting">{metres(takeoff.skirtingMm)}</span>
                  </span>
                </span>
              )}
              <span className="flex justify-between gap-4" title={t('planAreas.boaHint', 'Innanför ytterväggarna, innerväggar inräknade (SS 21054). Uppskattad: takhöjd under 1,90 m räknas som biarea, kontrollmät.')}>
                <span className="text-gray-500">{t('planAreas.boa', 'Boarea, uppskattad')}</span>
                <span className="text-gray-900" data-testid="plan-areas-boa">{guessed ? '' : '≈ '}{m2(areas.boaM2)}</span>
              </span>
            </>
          )}
          {areas.biaRooms > 0 && (
            <span className="flex justify-between gap-4" title={t('planAreas.biaHint', 'Förråd utanför bostaden, till exempel i källaren. Ingår i golvytan men inte i boarean (SS 21054).')}>
              <span className="text-gray-500">{t('planAreas.bia', 'Biarea')}</span>
              <span className="text-gray-900" data-testid="plan-areas-bia">{m2(areas.biaM2)}</span>
            </span>
          )}
          {areas.outdoorRooms > 0 && (
            <span className="flex justify-between gap-4" title={t('planAreas.outdoorHint', 'Balkong, altan och uteplats. Räknas aldrig in i golvytan eller boarean.')}>
              <span className="text-gray-500">{t('planAreas.outdoor', 'Balkong/uteplats')}</span>
              <span className="text-gray-900" data-testid="plan-areas-outdoor">{m2(areas.outdoorM2)}</span>
            </span>
          )}
        </li>
      )}
      {rows.map((row) => (
        <li key={row.key} className={`flex items-start gap-2 ${REACH_CLASS}`} {...reachProps(() => roomIds(row.ids), `floor-legend-row-${row.key}`)}>
          <RowSwatch row={row} />
          <span className="min-w-0">
            <span className="block text-gray-900">{label(row)}</span>
            {row.rooms.length > 0 && <span className="block text-[11px] text-gray-500">{[...new Set(row.rooms)].join(', ')}</span>}
          </span>
        </li>
      ))}
      {heated.length > 0 && (
        <li className={`flex items-start gap-2 ${REACH_CLASS}`} {...reachProps(() => roomIds(heated.map((r) => r.id)), 'floor-legend-heating')}>
          <span className="mt-px inline-block h-5 w-8 shrink-0 rounded-[3px] border-2 border-dashed" style={{ borderColor: HEATING_STROKE }} />
          <span className="min-w-0">
            <span className="block text-gray-900">{t('floorDetails.heating', 'Golvvärme')}</span>
            <span className="block truncate text-[11px] text-gray-500">{[...new Set(heated.map((r) => r.name).filter(Boolean))].join(', ')}</span>
          </span>
        </li>
      )}
    </ul>
  );
}
