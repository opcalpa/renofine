/**
 * Golvdetaljer: double-click a room and one panel beside the canvas says what
 * happens to its floor — material, how it is laid, whether the existing floor
 * is kept, refinished or replaced, and underfloor heating — plus the room's
 * wall colour. Same panel shape as Väggdetaljer and Objektdetaljer.
 *
 * Every change is one executor step on the room shape (Cmd+Z reverts it) and,
 * for rooms linked to a rooms row, is mirrored into floor_spec / wall_spec.
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ListChecks, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { Json } from '@/integrations/supabase/types';
import { Switch } from '@/components/ui/switch';
import { useSidePanel } from '@/lib/sidePanel';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, FloorState } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { FLOOR_FINISH_CHOICES, floorFinishUpdates, saveRoomFinishToDb } from '../utils/roomFinish';
import { FLOOR_STATES, HEATING_STROKE, MATCHING_FILL } from '../utils/floorLegend';
import { getPatternImage, type FloorPatternId } from '../canvas/utils/surfacePatterns';
import { Chips, Section } from './panelParts';

/** How a wooden floor is laid; stored as the floor_spec specification. */
const LAYINGS: { pattern: FloorPatternId; spec: string; labelKey: string; fallback: string }[] = [
  { pattern: 'plank', spec: 'rak stav', labelKey: 'floorDetails.laying.plank', fallback: 'Rak stav' },
  { pattern: 'herringbone', spec: 'fiskben', labelKey: 'floorDetails.laying.herringbone', fallback: 'Fiskben' },
];
const WOOD = new Set(['parkett', 'laminat']);

const Swatch = ({ tint, pattern, fill }: { tint: string | null; pattern: FloorPatternId | null; fill?: string }) => {
  const img = pattern ? getPatternImage(pattern) : null;
  return (
    <span
      className="inline-block h-4 w-4 shrink-0 rounded-sm border border-black/15"
      style={{
        backgroundColor: fill ?? tint ?? '#f3f4f6',
        backgroundImage: img ? `url(${img.src})` : undefined,
        backgroundSize: '16px 16px',
      }}
    />
  );
};

interface RoomFloorPanelProps {
  isReadOnly?: boolean;
}

export function RoomFloorPanel({ isReadOnly }: RoomFloorPanelProps) {
  const { t } = useTranslation();
  const id = useEditorUiStore((s) => s.roomPanelId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const room = id ? shapes.find((s) => s.id === id && s.type === 'room') ?? null : null;
  const close = () => useEditorUiStore.getState().setRoomPanelId(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (id && !room) close();
  }, [id, room]);

  // Follows the selection: another room retargets, anything else closes.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    if (!id || !changed || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next = selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setRoomPanelId(next?.type === 'room' ? next.id : null);
  }, [id, selectedIds]);

  useSidePanel(!!room);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current?.contains(target) && ['INPUT', 'SELECT'].includes(target.tagName)) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id]);

  if (!room) return null;

  const disabled = !!isReadOnly;
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: room.id, updates });
  const dbErrorMsg = t('floormap.finish.roomSaveError', 'Ytan sparades på ritningen men inte i rummets detaljer');
  const mirror = (finish: Parameters<typeof saveRoomFinishToDb>[1]) => {
    if (!room.roomId) return;
    void saveRoomFinishToDb(room.roomId, finish).then((ok) => {
      if (!ok) toast.error(dbErrorMsg);
    });
  };
  const mirrorFloor = (floor: Record<string, Json | undefined>) => mirror({ floor });

  // A pick must be visible on the plan, so a hidden "Ytor & färg" turns on.
  const revealSurfaces = () => {
    const store = useFloorMapStore.getState();
    if (!store.projectSettings.hiddenObjectCategories.includes('surface')) return;
    store.toggleObjectCategory('surface');
    toast.info(t('floormap.finish.surfacesShown', '"Ytor & färg" är nu påslaget i Visa, så du ser golv och väggfärg på planen'));
  };

  const material = room.surfaceLabel ?? null;
  const pickMaterial = (value: string | null) => {
    if (value === material) return;
    update(floorFinishUpdates(value));
    if (value) revealSurfaces();
    mirrorFloor({ material: value ?? undefined, specification: undefined });
  };
  const pickLaying = (laying: (typeof LAYINGS)[number]) => {
    if (room.surfacePattern === laying.pattern) return;
    update({ surfacePattern: laying.pattern });
    mirrorFloor({ specification: laying.spec });
  };
  const pickState = (state: FloorState) => {
    const next = room.floorState === state ? null : state;
    update({ floorState: next });
    if (next) revealSurfaces();
    mirrorFloor({ state: next ?? undefined });
  };
  const setHeating = (on: boolean) => {
    update({ floorHeating: on || undefined });
    if (on) revealSurfaces();
    mirrorFloor({ floor_heating: on || undefined });
  };
  const setWallColor = (hex: string | null) => {
    if ((room.wallSurfaceColor ?? null) === hex) return;
    update({ wallSurfaceColor: hex });
    if (hex) revealSurfaces();
    mirror({ wallColor: hex });
  };

  const name = room.name?.trim() || null;
  const subtitle = [
    room.area ? `${room.metadata?.scaleGuessed ? '≈ ' : ''}${room.area.toFixed(1)} m²` : null,
    room.floorHeating ? t('floorDetails.heating', 'Golvvärme') : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-0 max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="room-floor-panel"
      aria-label={t('floorDetails.title', 'Golvdetaljer')}
    >
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50">
          <Swatch tint={room.surfaceTint ?? null} pattern={(room.surfacePattern as FloorPatternId) ?? null} fill={room.floorState === 'newMatching' ? MATCHING_FILL : undefined} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className={cn('truncate text-base font-semibold', name ? 'text-gray-900' : 'text-gray-400')}>
            {name ?? t('floorDetails.unnamed', 'Rum utan namn')}
          </h3>
          {subtitle && <p className="truncate text-xs text-gray-500">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="room-floor-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title={t('floorDetails.material', 'Golv')}>
          <div className="grid grid-cols-2 gap-1.5">
            {FLOOR_FINISH_CHOICES.map((choice) => {
              const look = floorFinishUpdates(choice.value);
              const active = material === choice.value;
              return (
                <button
                  key={choice.value ?? 'none'}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  data-testid={`room-floor-material-${choice.value ?? 'none'}`}
                  onClick={() => pickMaterial(choice.value)}
                  className={cn(
                    'flex h-9 min-w-0 items-center gap-2 rounded-md border px-2 text-left text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-60',
                    active && 'border-primary bg-primary/5 ring-1 ring-primary'
                  )}
                >
                  <Swatch tint={look.surfaceTint ?? null} pattern={(look.surfacePattern as FloorPatternId) ?? null} />
                  <span className="truncate">{t(choice.labelKey, choice.fallback)}</span>
                </button>
              );
            })}
          </div>
          {material && WOOD.has(material) && (
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] text-gray-500">{t('floorDetails.laying.title', 'Läggning')}</p>
              <div className="flex gap-1.5">
                {LAYINGS.map((l) => {
                  const active = room.surfacePattern === l.pattern;
                  return (
                    <button
                      key={l.pattern}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      data-testid={`room-floor-laying-${l.pattern}`}
                      onClick={() => pickLaying(l)}
                      className={cn(
                        'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border text-sm text-gray-800 hover:bg-gray-50',
                        active && 'border-primary bg-primary/5 ring-1 ring-primary'
                      )}
                    >
                      <Swatch tint={room.surfaceTint ?? null} pattern={l.pattern} />
                      {t(l.labelKey, l.fallback)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Section>

        <Section title={t('floorDetails.stateTitle', 'Vad händer med golvet')} testId="room-floor-state">
          <div className="space-y-1">
            {FLOOR_STATES.map((s) => {
              const active = room.floorState === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  data-testid={`room-floor-state-${s.value}`}
                  onClick={() => pickState(s.value)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left hover:bg-gray-50 disabled:opacity-60',
                    active && 'border-primary bg-primary/5 ring-1 ring-primary'
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-gray-900">{t(s.labelKey, s.fallback)}</span>
                    <span className="block text-[11px] text-gray-500">{t(s.hintKey, s.hintFallback)}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t('floorDetails.heating', 'Golvvärme')}>
          <label className="flex items-center justify-between gap-3 text-sm text-gray-800">
            <span className="flex items-center gap-2">
              <span className="inline-block h-3 w-5 rounded-sm border-2 border-dashed" style={{ borderColor: HEATING_STROKE }} />
              {t('floorDetails.heatingLabel', 'Golvvärme i rummet')}
            </span>
            <Switch
              checked={!!room.floorHeating}
              disabled={disabled}
              onCheckedChange={setHeating}
              data-testid="room-floor-heating"
            />
          </label>
        </Section>

        <Section title={t('floorDetails.wallColor', 'Väggfärg i rummet')}>
          <Chips value={room.wallSurfaceColor} onPick={setWallColor} disabled={disabled} testPrefix="room-wall-paint" />
        </Section>
      </div>

      <footer className="flex gap-2 border-t px-4 py-3">
        {!disabled && (
          <button
            type="button"
            data-testid="room-floor-rename"
            onClick={() => useEditorUiStore.getState().setNamingShapeId(room.id)}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
          >
            <Pencil className="h-4 w-4" />
            {name ? t('floorDetails.rename', 'Byt namn') : t('floorDetails.name', 'Namnge')}
          </button>
        )}
        {room.roomId && (
          <button
            type="button"
            data-testid="room-floor-all-details"
            onClick={() => useEditorUiStore.getState().setRoomDetailsRoomId(room.roomId!)}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
          >
            <ListChecks className="h-4 w-4" />
            {t('floorDetails.allDetails', 'Alla rumsdetaljer')}
          </button>
        )}
      </footer>
    </aside>
  );
}
