/**
 * Väggdetaljer: double-click a wall (plan, wall view or 3D) and one panel
 * shows its size and, for EACH face, the paint colour and an optional lower
 * band — tiles to 2 050 mm in the kitchen, panel to 1 200 in the hall. The
 * face is named after the room it faces, read from the plan.
 *
 * Every change is one executor step on the wall shape; the wall view and 3D
 * repaint from the same fields.
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, WallSideFinish } from '../types';
import { execute } from '../editor/core/commands';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useSidePanel } from '@/lib/sidePanel';
import { WALL_BAND_MATERIALS, WALL_SIDE_KEYS, type WallSideKey, bandMaterial, roomsBesideWall } from '../editor/geometry/wallSides';
import { WALL_PAINT_CHIPS, wallPaintChip } from '../utils/roomFinish';
import { worldToMm } from '../editor/core/units';
import { MmField } from './ObjectDetailsPanel';

interface WallDetailsPanelProps {
  isReadOnly?: boolean;
  /** Inside the wall view already: no "Visa väggvy" button. */
  inElevation?: boolean;
}

const Section = ({ title, children, testId }: { title: React.ReactNode; children: React.ReactNode; testId?: string }) => (
  <section className="border-b px-4 py-3.5" data-testid={testId}>
    <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
    {children}
  </section>
);

const Chips = ({
  value,
  onPick,
  disabled,
  testPrefix,
}: {
  value: string | null | undefined;
  onPick: (hex: string | null) => void;
  disabled?: boolean;
  testPrefix: string;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {WALL_PAINT_CHIPS.map((c) => {
        const active = value?.toLowerCase() === c.hex;
        return (
          <button
            key={c.hex}
            type="button"
            disabled={disabled}
            onClick={() => onPick(active ? null : c.hex)}
            title={t(c.labelKey, c.fallback)}
            aria-label={t(c.labelKey, c.fallback)}
            aria-pressed={active}
            data-testid={`${testPrefix}-${c.fallback.toLowerCase()}`}
            className={cn(
              'h-6 w-6 rounded-full border border-black/15 transition-transform hover:scale-110',
              active && 'ring-2 ring-primary ring-offset-2'
            )}
            style={{ backgroundColor: c.hex }}
          />
        );
      })}
    </div>
  );
};

const TextField = ({
  label,
  value,
  placeholder,
  onCommit,
  disabled,
}: {
  label: string;
  value: string;
  placeholder: string;
  onCommit: (v: string) => void;
  disabled?: boolean;
}) => (
  <label className="block text-[11px] font-medium text-gray-500">
    {label}
    <input
      type="text"
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      disabled={disabled}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.currentTarget.value = value;
          e.currentTarget.blur();
        }
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v !== value) onCommit(v);
      }}
      className="mt-0.5 h-9 w-full rounded-md border bg-white px-2.5 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50"
    />
  </label>
);

export function WallDetailsPanel({ isReadOnly, inElevation }: WallDetailsPanelProps) {
  const { t } = useTranslation();
  const id = useEditorUiStore((s) => s.wallDetailsId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const wall = id ? shapes.find((s) => s.id === id && s.type === 'wall') ?? null : null;
  const close = () => useEditorUiStore.getState().setWallDetailsId(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (id && !wall) close();
  }, [id, wall]);

  // Follows the selection: another wall retargets, anything else closes —
  // on a change of selection only, never on the state it opened in.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    if (!id || !changed || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next = selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setWallDetailsId(next?.type === 'wall' ? next.id : null);
  }, [id, selectedIds]);

  useSidePanel(!!wall);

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

  if (!wall) return null;

  const disabled = !!isReadOnly;
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const lengthMM = Math.round(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
  const rooms = roomsBesideWall(wall, shapes, planId);
  const roomName = (side: WallSideKey) => rooms[side]?.name?.trim() || null;
  const sideTitle = (side: WallSideKey) => {
    const name = roomName(side);
    if (name) return t('wallDetails.towards', 'Mot {{room}}', { room: name });
    return rooms[side] ? t('wallDetails.towardsUnnamed', 'Mot rum utan namn') : t('wallDetails.outside', 'Utsida');
  };
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: wall.id, updates });
  const setSide = (side: WallSideKey, patch: Partial<WallSideFinish>) => {
    const current = wall.sides?.[side] ?? {};
    const next = { ...current, ...patch };
    const empty = !next.color && !next.lower;
    update({ sides: { ...wall.sides, [side]: empty ? undefined : next } });
  };

  const between = [roomName('front'), roomName('back')].filter(Boolean) as string[];
  const subtitle =
    between.length === 2
      ? t('wallDetails.between', 'mellan {{a}} och {{b}}', { a: between[0], b: between[1] })
      : between.length === 1
        ? t('wallDetails.towards', 'Mot {{room}}', { room: between[0] })
        : '';

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-0 max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="wall-details-panel"
      aria-label={t('wallDetails.title', 'Väggdetaljer')}
    >
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50">
          <span className="block h-7 w-2 rounded-sm bg-gray-700" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900">{t('wallDetails.wall', 'Vägg')}</h3>
          <p className="truncate text-xs text-gray-500">
            {lengthMM.toLocaleString('sv-SE')} mm
            {subtitle && ` · ${subtitle}`}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="wall-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title={t('objectDetails.size', 'Mått')}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <MmField
              label={t('wallDetails.thickness', 'Tjocklek')}
              value={wall.thicknessMM ?? 150}
              min={30}
              disabled={disabled}
              testId="wall-details-thickness"
              onCommit={(mm) => execute('wall.setThickness', { ids: [wall.id], thicknessMM: mm })}
            />
            <MmField
              label={t('objectDetails.height', 'Höjd')}
              value={wall.heightMM ?? 2400}
              min={300}
              disabled={disabled}
              testId="wall-details-height"
              onCommit={(mm) => execute('wall.setHeight', { ids: [wall.id], heightMM: mm })}
            />
          </div>
        </Section>

        {WALL_SIDE_KEYS.map((side) => {
          const finish = wall.sides?.[side];
          const inherited = !finish?.color ? rooms[side]?.wallSurfaceColor ?? null : null;
          const inheritedChip = wallPaintChip(inherited);
          const lower = finish?.lower ?? null;
          const preset = lower ? bandMaterial(lower.material) : null;
          return (
            <Section key={side} title={sideTitle(side)} testId={`wall-side-${side}`}>
              <p className="mb-1.5 text-[11px] text-gray-500">
                {lower ? t('wallDetails.paintAbove', 'Färg ovanför') : t('wallDetails.paint', 'Färg')}
                {inherited && (
                  <span className="ml-1 text-gray-400">
                    · {t('wallDetails.inherited', 'rummets: {{color}}', { color: inheritedChip ? t(inheritedChip.labelKey, inheritedChip.fallback) : inherited })}
                  </span>
                )}
              </p>
              <Chips value={finish?.color ?? inherited} onPick={(hex) => setSide(side, { color: hex })} disabled={disabled} testPrefix={`wall-${side}-paint`} />

              <p className="mb-1.5 mt-3 text-[11px] text-gray-500">{t('wallDetails.lowerBand', 'Nedre del')}</p>
              <div className="flex gap-2">
                <select
                  value={lower?.material ?? ''}
                  disabled={disabled}
                  data-testid={`wall-${side}-band`}
                  onKeyDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const m = bandMaterial(e.target.value);
                    setSide(side, { lower: m ? { material: m.value, heightMM: lower?.heightMM ?? m.heightMM, color: lower?.color ?? null } : null });
                  }}
                  className="h-9 min-w-0 flex-1 rounded-md border bg-white px-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-gray-50"
                >
                  <option value="">{t('wallDetails.band.none', 'Ingen · målat hela vägen')}</option>
                  {WALL_BAND_MATERIALS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {t(m.labelKey, m.fallback)}
                    </option>
                  ))}
                </select>
                {lower && (
                  <div className="w-28 shrink-0">
                    <MmField
                      label=""
                      value={lower.heightMM}
                      min={100}
                      disabled={disabled}
                      testId={`wall-${side}-band-height`}
                      onCommit={(mm) => setSide(side, { lower: { ...lower, heightMM: mm } })}
                    />
                  </div>
                )}
              </div>
              {lower && preset && (
                <div className="mt-2">
                  <p className="mb-1.5 text-[11px] text-gray-500">
                    {t('wallDetails.bandColor', '{{material}}, kulör', { material: t(preset.labelKey, preset.fallback) })}
                  </p>
                  <Chips value={lower.color ?? preset.color} onPick={(hex) => setSide(side, { lower: { ...lower, color: hex } })} disabled={disabled} testPrefix={`wall-${side}-band-color`} />
                </div>
              )}
            </Section>
          );
        })}

        <Section title={t('wallDetails.construction', 'Konstruktion och arbetsinstruktion')}>
          <div className="space-y-2">
            <TextField label={t('elevation.wallMaterial', 'Material')} value={wall.material ?? ''} placeholder="Gips, betong…" disabled={disabled} onCommit={(v) => update({ material: v || undefined })} />
            <TextField label={t('elevation.wallTreatment', 'Behandling')} value={wall.treatment ?? ''} placeholder="Målad, tapetserad…" disabled={disabled} onCommit={(v) => update({ treatment: v || undefined })} />
            <TextField label={t('elevation.wallColorCode', 'Färgkod')} value={wall.treatmentColor ?? ''} placeholder="NCS S 0300-N…" disabled={disabled} onCommit={(v) => update({ treatmentColor: v || undefined })} />
          </div>
        </Section>
      </div>

      {!inElevation && (rooms.front || rooms.back) && (
        <footer className="border-t px-4 py-3">
          <button
            type="button"
            data-testid="wall-details-show-elevation"
            onClick={() => {
              const room = rooms.front ?? rooms.back!;
              useEditorUiStore.getState().setElevationRequest({ roomShapeId: room.id, wallId: wall.id });
            }}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-sm text-gray-700 hover:bg-gray-50"
          >
            <Eye className="h-4 w-4" />
            {t('floormap.showWallView', 'Visa väggvy')}
          </button>
        </footer>
      )}
    </aside>
  );
}
