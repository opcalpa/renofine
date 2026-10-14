/**
 * Teckenförklaring for the floor plan (golvlegenden, skiva E2): lists only
 * what this plan's rooms actually use — "Parkett, slipas och lackas",
 * "Nytt, matchar befintligt", "Golvvärme" — with the swatch the plan draws
 * and the rooms it covers. Folds to one pill; hidden with "Ytor & färg".
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { floorLegendRows, HEATING_STROKE, type FloorLegendRow } from '../utils/floorLegend';
import { floorPatternFor, floorSwatchUrl } from '../canvas/utils/floorPattern';
import { zoneAsFloor, zoneRoomAreas } from '../utils/floorZones';
import type { FloorMapShape, FloorZone } from '../types';
import { planAreas } from '../utils/planAreas';

const startsOpen = () => typeof window === 'undefined' || window.matchMedia('(min-width: 768px)').matches;

const RowSwatch = ({ row }: { row: FloorLegendRow }) => {
  const piece = floorPatternFor(row.look.pattern, row.material);
  const url = piece ? floorSwatchUrl(piece, null) : null;
  return (
    <span className="relative mt-px inline-block h-5 w-8 shrink-0 overflow-hidden rounded-[3px] border border-black/20" style={{ backgroundColor: row.look.fill ?? row.tint ?? '#f3f4f6' }}>
      {url && (
        <span
          className="absolute inset-0"
          style={{ backgroundImage: `url("${url}")`, backgroundSize: 'cover', opacity: row.look.patternOpacity }}
        />
      )}
    </span>
  );
};

const dec = (v: number) => v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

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

export function FloorLegend() {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const surfacesHidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories.includes('surface'));
  const [open, setOpen] = useState(startsOpen);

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
  const heated = useMemo(() => floors.filter((r) => r.floorHeating), [floors]);
  const areas = useMemo(() => planAreas(shapes, planId), [shapes, planId]);
  const m2 = (v: number) => `${v.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`;

  if (surfacesHidden || (rows.length === 0 && heated.length === 0 && areas.rooms === 0 && areas.outdoorRooms === 0)) return null;

  // "Parkett · befintligt, slipas och lackas" — the state reads as a qualifier.
  const label = (row: FloorLegendRow) => {
    const material = row.materialLabel ? t(row.materialLabel.key, row.materialLabel.fallback) : row.material;
    const state = row.stateLabel ? t(row.stateLabel.key, row.stateLabel.fallback) : null;
    if (!material) return state ?? '';
    return state ? `${material} · ${state.charAt(0).toLocaleLowerCase()}${state.slice(1)}` : material;
  };

  return (
    <div
      className="absolute bottom-4 left-20 z-30 max-w-[min(20rem,calc(100%-6rem))] rounded-lg border bg-white/95 text-xs shadow-lg backdrop-blur max-md:bottom-20 max-md:left-4"
      data-testid="floor-legend"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        data-testid="floor-legend-toggle"
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500"
      >
        {t('floorLegend.title', 'Teckenförklaring')}
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <ul className="space-y-1.5 border-t px-3 py-2.5">
          {(areas.rooms > 0 || areas.outdoorRooms > 0) && (
            <li className="space-y-0.5 border-b pb-2 tabular-nums" data-testid="plan-areas">
              <span className="flex justify-between gap-4" title={t('planAreas.floorHint', 'Rummen, mätta till väggarnas insida. Det golvläggaren köper efter.')}>
                <span className="text-gray-500">{t('planAreas.floor', 'Golvyta')}</span>
                <span className="text-gray-900" data-testid="plan-areas-floor">{m2(areas.floorM2)}</span>
              </span>
              <span className="flex justify-between gap-4" title={t('planAreas.boaHint', 'Innanför ytterväggarna, innerväggar inräknade (SS 21054). Uppskattad: takhöjd under 1,90 m räknas som biarea, kontrollmät.')}>
                <span className="text-gray-500">{t('planAreas.boa', 'Boarea, uppskattad')}</span>
                <span className="text-gray-900" data-testid="plan-areas-boa">≈ {m2(areas.boaM2)}</span>
              </span>
              {areas.outdoorRooms > 0 && (
                <span className="flex justify-between gap-4" title={t('planAreas.outdoorHint', 'Balkong, altan och uteplats. Räknas aldrig in i golvytan eller boarean.')}>
                  <span className="text-gray-500">{t('planAreas.outdoor', 'Balkong/uteplats')}</span>
                  <span className="text-gray-900" data-testid="plan-areas-outdoor">{m2(areas.outdoorM2)}</span>
                </span>
              )}
            </li>
          )}
          {rows.map((row) => (
            <li key={row.key} className="flex items-start gap-2" data-testid={`floor-legend-row-${row.key}`}>
              <RowSwatch row={row} />
              <span className="min-w-0">
                <span className="block text-gray-900">{label(row)}</span>
                {row.rooms.length > 0 && <span className="block text-[11px] text-gray-500">{[...new Set(row.rooms)].join(', ')}</span>}
              </span>
            </li>
          ))}
          {heated.length > 0 && (
            <li className="flex items-start gap-2" data-testid="floor-legend-heating">
              <span className="mt-px inline-block h-5 w-8 shrink-0 rounded-[3px] border-2 border-dashed" style={{ borderColor: HEATING_STROKE }} />
              <span className="min-w-0">
                <span className="block text-gray-900">{t('floorDetails.heating', 'Golvvärme')}</span>
                <span className="block truncate text-[11px] text-gray-500">{[...new Set(heated.map((r) => r.name).filter(Boolean))].join(', ')}</span>
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
