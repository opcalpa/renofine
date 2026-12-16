/**
 * Öppningsdetaljer: double-click a door or window (plan or wall view) and one
 * panel beside the canvas holds what it is and how big — kind, width, height,
 * the sill of a window, which way a door opens. Same panel shape as
 * Väggdetaljer and Objektdetaljer; every change is one undo step.
 */

import { useEffect, useRef, useState } from 'react';
import { BelongsToRow } from './BelongsToRow';
import { EarlierRow } from './EarlierRow';
import { useTranslation } from 'react-i18next';
import { AppWindow, DoorOpen, SquareDashed, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSidePanel } from '@/lib/sidePanel';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { deleteWithUndo } from '../editor/core/deleteWithUndo';
import { useEditorUiStore } from '../editor/state/uiStore';
import { ABOVE_DOOR, OPENING_DEFAULT_WIDTH_MM, OPENING_KINDS, WINDOW_GLASSES, aboveDoorOf, goesToCeiling, hasAboveDoorChoice, type AboveDoor, hasSill, nicheOf, openingHeights, openingMaxWidthMM, windowGlassOf, type WindowGlass } from '../editor/geometry/openingGeometry';
import { innerWindowLabel, isInnerWindow } from '../editor/geometry/openingName';
import { roomsBesideOpening } from '../editor/geometry/wallSides';
import { MmField } from './ObjectDetailsPanel';
import { Choice, Row, useOpenRow } from './panelParts';
import { InstructionRow } from './InstructionRow';
import { OpeningTrimRow } from './OpeningTrimRow';
import { PhaseRow } from './PhaseRow';
import { phaseOf } from '../editor/phase';
import { PhoneSheetHandle } from './PhoneSheetHandle';

/** Common sizes as one-tap chips (mm). */
const WIDTHS: Record<string, number[]> = {
  door: [790, 890, 990],
  window: [600, 900, 1200, 1500],
  balcony_door: [790, 890],
  sliding: [1190, 1590, 1990],
  passage: [800, 900, 1200],
  niche: [300, 600, 900],
};
const HEIGHTS: Record<string, number[]> = {
  door: [2040, 2100],
  window: [600, 1200, 1400],
  balcony_door: [2040, 2100],
  sliding: [2040, 2100],
  passage: [2040, 2100],
  niche: [300, 600],
};
const SILLS = [600, 900, 1100];
const NICHE_DEPTHS = [60, 100, 150];

/** Quick sizes to pick; someone only looking has nothing to pick, so they are left out. */
const Chips = ({ values, current, onPick, disabled, testPrefix }: { values: number[]; current: number; onPick: (v: number) => void; disabled: boolean; testPrefix: string }) =>
  disabled ? null : (
  <div className="mt-1.5 flex flex-wrap gap-1">
    {values.map((v) => (
      <button
        key={v}
        type="button"
        disabled={disabled}
        onClick={() => onPick(v)}
        aria-pressed={current === v}
        data-testid={`${testPrefix}-${v}`}
        className={cn(
          'h-7 rounded-full border px-2.5 text-xs tabular-nums transition-colors hover:bg-gray-50',
          current === v && 'border-primary bg-primary/5 text-primary'
        )}
      >
        {v.toLocaleString('sv-SE')}
      </button>
    ))}
  </div>
);

export function OpeningDetailsPanel({ isReadOnly }: { isReadOnly?: boolean }) {
  const { t } = useTranslation();
  const id = useEditorUiStore((s) => s.openingDetailsId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const opening = id ? shapes.find((s) => s.id === id && s.type === 'opening') ?? null : null;
  const close = () => useEditorUiStore.getState().setOpeningDetailsId(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (id && !opening) close();
  }, [id, opening]);

  // Follows the plan's selection: another opening retargets, anything else closes.
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const prevSelection = useRef(selectedIds);
  useEffect(() => {
    const changed = prevSelection.current !== selectedIds;
    prevSelection.current = selectedIds;
    if (!id || !changed || (selectedIds.length === 1 && selectedIds[0] === id)) return;
    const next = selectedIds.length === 1 ? useFloorMapStore.getState().shapes.find((s) => s.id === selectedIds[0]) : null;
    useEditorUiStore.getState().setOpeningDetailsId(next?.type === 'opening' ? next.id : null);
  }, [id, selectedIds]);

  useSidePanel(!!opening);
  // Height and sill are what this panel was made for (Carl 2026-10-11): sizes open first.
  const { openId, toggle } = useOpenRow(id);
  /** The wall's length when a typed width was cut to it, so the panel can say why. */
  const [capped, setCapped] = useState<number | null>(null);
  useEffect(() => setCapped(null), [id]);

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

  if (!opening) return null;

  const disabled = !!isReadOnly;
  const kind = opening.openingKind ?? 'door';
  const isWindow = hasSill(kind);
  const glassLabel = (g: WindowGlass) =>
    g === 'wired' ? t('openingDetails.glassWired', 'Armerat') : g === 'frosted' ? t('openingDetails.glassFrosted', 'Frostat') : t('openingDetails.glassClear', 'Klart');
  const aboveLabel = (v: AboveDoor) => (v === 'glass' ? t('openingDetails.aboveGlass', 'Glas') : t('openingDetails.aboveWall', 'Vägg'));
  const swings = kind === 'door' || kind === 'balcony_door';
  // What every view draws: never wider than the wall.
  const widthMM = Math.round(Math.min((opening.metadata?.widthMM as number | undefined) ?? OPENING_DEFAULT_WIDTH_MM[kind] ?? 900, openingMaxWidthMM(opening, shapes) ?? Infinity));
  const { heightMM, sillMM } = openingHeights(opening);
  const toCeiling = goesToCeiling(opening);
  const kindLabel = OPENING_KINDS.find((k) => k.kind === kind);
  // A window between two rooms is an Innerfönster: the name follows from where it sits (dom 3 dec).
  const kindName = isInnerWindow(opening, shapes) ? innerWindowLabel(t) : kindLabel ? t(kindLabel.labelKey, kindLabel.fallback) : kind;
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  const rooms = roomsBesideOpening(opening, shapes);
  const between = [rooms.front?.name, rooms.back?.name].filter((n): n is string => !!n?.trim());
  const setWidth = (mm: number) => {
    const max = openingMaxWidthMM(opening, shapes);
    setCapped(max !== null && mm > max ? max : null);
    execute('opening.setWidth', { id: opening.id, widthMM: mm });
  };
  const setHeight = (mm: number) => execute('opening.setHeight', { id: opening.id, heightMM: mm });
  const setSill = (mm: number) => execute('opening.setHeight', { id: opening.id, sillMM: mm });
  const niche = nicheOf(opening, wall?.thicknessMM ?? undefined);
  const Icon = niche ? SquareDashed : isWindow ? AppWindow : DoorOpen;
  const roomName = (r: typeof rooms.front, fallback: string) => r?.name?.trim() || fallback;

  return (
    <aside
      ref={panelRef}
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="opening-details-panel"
      aria-label={t('openingDetails.title', 'Öppningsdetaljer')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-3 border-b px-4 py-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-50 text-gray-600">
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-gray-900" data-testid="opening-details-title">
            {kindName}
          </h3>
          <p className="truncate text-xs text-gray-500">
            {widthMM.toLocaleString('sv-SE')} × {heightMM.toLocaleString('sv-SE')} mm
            {between.length > 0 && ` · ${between.join(' / ')}`}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close', 'Stäng')}
          data-testid="opening-details-close"
          className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="divide-y divide-gray-100 border-b">
        <Row
          id="opening-size"
          label={t('objectDetails.size', 'Mått')}
          value={
            `${widthMM.toLocaleString('sv-SE')} × ${heightMM.toLocaleString('sv-SE')} mm` +
            (isWindow ? ` · ${t('openingDetails.sillShort', 'underkant {{mm}}', { mm: sillMM.toLocaleString('sv-SE') })}` : '')
          }
          open={openId === 'opening-size'}
          onToggle={toggle}
        >
          <MmField label={t('objectDetails.width', 'Bredd')} value={widthMM} min={300} onCommit={setWidth} disabled={disabled} testId="opening-width" />
          {capped !== null && capped === widthMM && (
            <p className="mt-1 text-[11px] text-amber-700" data-testid="opening-width-capped">
              {t('floormap.selection.widthCapped', 'högst {{mm}} här, väggen är inte längre', { mm: capped.toLocaleString('sv-SE') })}
            </p>
          )}
          <Chips values={WIDTHS[kind] ?? []} current={widthMM} onPick={setWidth} disabled={disabled} testPrefix="opening-width-chip" />
          <div className="mt-3">
            <MmField label={t('objectDetails.height', 'Höjd')} value={heightMM} min={200} onCommit={setHeight} disabled={disabled} testId="opening-height" />
            <div className="flex flex-wrap items-center gap-1">
              <Chips values={HEIGHTS[kind] ?? []} current={toCeiling ? -1 : heightMM} onPick={setHeight} disabled={disabled} testPrefix="opening-height-chip" />
              {!disabled && (
                <button
                  type="button"
                  onClick={() => execute('opening.setHeight', { id: opening.id, toCeiling: true })}
                  aria-pressed={toCeiling}
                  data-testid="opening-height-ceiling"
                  className={cn(
                    'mt-1.5 h-7 rounded-full border px-2.5 text-xs transition-colors hover:bg-gray-50',
                    toCeiling && 'border-primary bg-primary/5 text-primary'
                  )}
                >
                  {t('floormap.opening3d.toCeiling', 'Till taket')}
                </button>
              )}
            </div>
          </div>
          {isWindow && (
            <div className="mt-3">
              <MmField label={t('openingDetails.sill', 'Underkant från golv (bröstningshöjd)')} value={sillMM} min={0} onCommit={setSill} disabled={disabled} testId="opening-sill" />
              <Chips values={SILLS} current={sillMM} onPick={setSill} disabled={disabled} testPrefix="opening-sill-chip" />
              <p className="mt-1.5 text-[11px] text-gray-500">
                {t('openingDetails.top', 'Överkant {{mm}} mm från golv', { mm: (sillMM + heightMM).toLocaleString('sv-SE') })}
              </p>
            </div>
          )}
        </Row>

        {hasAboveDoorChoice(opening) && (
          <Row
            id="opening-above"
            label={t('openingDetails.aboveDoor', 'Ovanför dörren')}
            value={aboveLabel(aboveDoorOf(opening))}
            unset={aboveDoorOf(opening) === 'wall'}
            open={openId === 'opening-above'}
            onToggle={toggle}
          >
            <Choice
              label={t('openingDetails.aboveDoor', 'Ovanför dörren')}
              options={ABOVE_DOOR.map((v) => ({ value: v, label: aboveLabel(v) }))}
              value={aboveDoorOf(opening)}
              hint={t('openingDetails.aboveDoorHint', 'Glas = ett överljus: en glasruta från dörrkarmen upp till taket i stället för vägg. Dörren behåller sina mått. Syns i väggvyn och i 3D.')}
              onPick={(v) => execute('shape.update', { id: opening.id, updates: { metadata: { ...opening.metadata, aboveDoor: v === 'glass' ? 'glass' : undefined } } })}
              disabled={disabled}
              testPrefix="opening-above"
            />
          </Row>
        )}

        {isWindow && (
          <Row
            id="opening-glass"
            label={t('openingDetails.glass', 'Glas')}
            value={glassLabel(windowGlassOf(opening.metadata))}
            open={openId === 'opening-glass'}
            onToggle={toggle}
          >
            <Choice
              label={t('openingDetails.glass', 'Glas')}
              options={WINDOW_GLASSES.map((g) => ({ value: g, label: glassLabel(g) }))}
              value={windowGlassOf(opening.metadata)}
              hint={t('openingDetails.glassHint', 'Armerat glas har ett tunt stålnät i sig, som i ett innerfönster mot hallen.')}
              onPick={(g) => execute('shape.update', { id: opening.id, updates: { metadata: { ...opening.metadata, glass: g === 'clear' ? undefined : g } } })}
              disabled={disabled}
              testPrefix="opening-glass"
            />
          </Row>
        )}

        {niche && (
          <Row
            id="opening-niche"
            label={t('openingDetails.niche', 'Nisch')}
            value={`${niche.depthMM.toLocaleString('sv-SE')} mm · ${
              niche.side === 1
                ? roomName(rooms.front, t('openingDetails.nicheFront', 'framsida'))
                : roomName(rooms.back, t('openingDetails.nicheBack', 'baksida'))
            }`}
            open={openId === 'opening-niche'}
            onToggle={toggle}
          >
            <MmField
              label={t('openingDetails.nicheDepth', 'Djup in i väggen')}
              value={niche.depthMM}
              min={10}
              onCommit={(mm) => execute('opening.setNiche', { id: opening.id, depthMM: mm })}
              disabled={disabled}
              testId="opening-niche-depth"
            />
            <Chips values={NICHE_DEPTHS} current={niche.depthMM} onPick={(mm) => execute('opening.setNiche', { id: opening.id, depthMM: mm })} disabled={disabled} testPrefix="opening-niche-depth-chip" />
            <p className="mb-1.5 mt-3 text-[11px] text-gray-500">{t('openingDetails.nicheSide', 'Öppen mot')}</p>
            <div className="flex gap-1.5">
              {(['front', 'back'] as const).map((side) => {
                const active = (niche.side === 1 ? 'front' : 'back') === side;
                return (
                  <button
                    key={side}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    data-testid={`opening-niche-side-${side}`}
                    onClick={() => !active && execute('opening.setNiche', { id: opening.id, side })}
                    className={cn(
                      'h-8 min-w-0 flex-1 truncate rounded-md border px-2 text-sm text-gray-800 hover:bg-gray-50',
                      active && 'border-primary bg-primary/5 ring-1 ring-primary'
                    )}
                  >
                    {side === 'front'
                      ? roomName(rooms.front, t('openingDetails.nicheFront', 'framsida'))
                      : roomName(rooms.back, t('openingDetails.nicheBack', 'baksida'))}
                  </button>
                );
              })}
            </div>
          </Row>
        )}

        {swings && (
          <Row
            id="opening-hinge"
            label={t('openingDetails.swing', 'Gångjärn')}
            value={(opening.openingDirection ?? 'left') === 'left' ? t('openingDetails.left', 'Vänster') : t('openingDetails.right', 'Höger')}
            open={openId === 'opening-hinge'}
            onToggle={toggle}
          >
            <div className="flex gap-1.5">
              {(['left', 'right'] as const).map((side) => {
                const active = (opening.openingDirection ?? 'left') === side;
                return (
                  <button
                    key={side}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    data-testid={`opening-hinge-${side}`}
                    onClick={() => !active && execute('opening.flip', { id: opening.id })}
                    className={cn(
                      'h-8 flex-1 rounded-md border text-sm text-gray-800 hover:bg-gray-50',
                      active && 'border-primary bg-primary/5 ring-1 ring-primary'
                    )}
                  >
                    {side === 'left' ? t('openingDetails.left', 'Vänster') : t('openingDetails.right', 'Höger')}
                  </button>
                );
              })}
            </div>
          </Row>
        )}

        {!niche && <OpeningTrimRow opening={opening} shapes={shapes} disabled={disabled} open={openId === 'opening-trim'} onToggle={toggle} />}
        <InstructionRow shape={opening} open={openId === 'object-instruction'} onToggle={toggle} />

        <PhaseRow
          shapes={[opening]}
          disabled={disabled}
          open={openId === 'phase'}
          onToggle={toggle}
          hostDemolished={phaseOf(shapes.find((s) => s.id === opening.parentWallId)) === 'demolish'}
        />

        <Row
          id="opening-kind"
          label={t('openingDetails.kind', 'Typ')}
          value={kindName}
          open={openId === 'opening-kind'}
          onToggle={toggle}
        >
          <div className="flex flex-wrap gap-1">
            {OPENING_KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                disabled={disabled}
                aria-pressed={kind === k.kind}
                data-testid={`opening-kind-${k.kind}`}
                onClick={() => kind !== k.kind && execute('opening.setKind', { id: opening.id, kind: k.kind })}
                className={cn(
                  'h-8 rounded-md border px-2.5 text-sm text-gray-800 hover:bg-gray-50',
                  kind === k.kind && 'border-primary bg-primary/5 ring-1 ring-primary'
                )}
              >
                {t(k.labelKey, k.fallback)}
              </button>
            ))}
          </div>
        </Row>
        <EarlierRow shape={opening} open={openId === 'earlier'} onToggle={toggle} />
        </div>
      </div>

      <BelongsToRow shape={opening} />
      {!disabled && (
        <footer className="flex gap-2 border-t px-4 py-3">
          <button
            type="button"
            data-testid="opening-details-delete"
            onClick={() => deleteWithUndo([opening.id])}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-red-200 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            {t('common.delete', 'Ta bort')}
          </button>
        </footer>
      )}
    </aside>
  );
}
