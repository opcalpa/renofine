/**
 * Instruktioner on the plan (Visning): each written note in the margin, a dashed
 * line to a dot on what it is about. Click a note to select its detail, double-click
 * to open its details. Past eight notes the dots are numbered and listed instead.
 * Layout and reading: callouts.ts.
 */
import { useMemo } from 'react';
import { MessageSquareText } from 'lucide-react';
import { setPlanInstructions } from '../phaseState';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { useStageShapes } from '../phaseState';
import { useLeftInset, usePanelInset } from '@/lib/sidePanel';
import { instructionsOf, layoutCallouts, SIZES, type CalloutLayout } from './callouts';
import type { FloorMapShape } from '../../types';
import { getObjectDef } from '../objects/objectModel';
import { shownObjectName } from '../objects/objectName';

/** The plan's ink at a hairline's strength: the notes read as part of the sheet, not as UI. */
const INK = 'rgba(26, 20, 10, 0.55)';
/** Clear of the tool rail on the left and of the legend and zoom along the bottom. */
const RAIL_PX = 84;
const EDGE_PX = 16;
const BOTTOM_PX = 150;

/** What a note is about, over its text: the object's name, or Dörr / Fönster. */
export function instructionLabel(s: FloorMapShape, t: TFunction): string {
  if (s.type === 'room') return s.name?.trim() || t('floormap.instructions.room', 'Rum');
  if (s.type === 'wall') return t('floormap.instructions.wall', 'Vägg');
  if (s.type === 'opening') return s.openingKind === 'window' ? t('floormap.instructions.window', 'Fönster') : t('floormap.instructions.door', 'Dörr');
  return shownObjectName(s.name, getObjectDef(s), t);
}

export const useInstructionsShown = () =>
  useFloorMapStore((s) => !!s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.instructions);

/** A double-click on a note opens the details its instruction is written in. */
export function openDetails(id: string) {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
  if (!shape) return;
  useFloorMapStore.getState().setSelectedShapeIds([id]);
  const ui = useEditorUiStore.getState();
  if (shape.type === 'opening') ui.setOpeningDetailsId(id);
  else if (shape.type === 'room') ui.setRoomPanelId(id);
  else if (shape.type === 'wall') ui.setWallDetailsId(id);
  else ui.setObjectDetailsId(id);
}

export function InstructionCallouts({ size }: { size: { width: number; height: number } }) {
  const { t } = useTranslation();
  const shown = useInstructionsShown();
  const shapes = useStageShapes(useFloorMapStore((s) => s.shapes));
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const hiddenCategories = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const view = useFloorMapStore((s) => s.viewState);
  const selected = useFloorMapStore((s) => s.selectedShapeIds);
  const left = useLeftInset();
  const right = usePanelInset();

  const items = useMemo(() => {
    if (!shown) return [];
    return instructionsOf(shapes, planId, (s) => instructionLabel(s, t), hiddenCategories ?? []);
  }, [shown, shapes, planId, t, hiddenCategories]);
  const layout = useMemo(() => {
    const frame = { x0: left + RAIL_PX, y0: EDGE_PX, x1: size.width - right - EDGE_PX, y1: size.height - BOTTOM_PX };
    return layoutCallouts(items, (p) => ({ x: p.x * view.zoom + view.panX, y: p.y * view.zoom + view.panY }), frame);
  }, [items, view, size, left, right]);

  if (!shown || items.length === 0) return null;
  return (
    <CalloutSheet
      layout={layout}
      size={size}
      listX={size.width - right - EDGE_PX - SIZES.boxW}
      selected={selected}
      onSelect={(id) => useFloorMapStore.getState().setSelectedShapeIds([id])}
      onOpen={openDetails}
    />
  );
}

/**
 * The notes as drawn: hairline boxes in the margins with dashed lines to their dots, or numbered dots
 * and one list. Shared by the plan and the wall view; they place, this draws.
 */
export function CalloutSheet({ layout, size, listX, selected, onSelect, onOpen }: {
  layout: CalloutLayout;
  size: { width: number; height: number };
  listX: number;
  selected: string[];
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (layout.placed.length === 0 || size.width < 2 * SIZES.boxW + 200) return null;
  const numbered = layout.mode === 'numbered';
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-testid="instruction-callouts" data-mode={layout.mode}>
      <svg className="absolute inset-0" width={size.width} height={size.height}>
        {layout.placed.map((p) => {
          const edgeX = p.side === 'left' ? p.x + p.w : p.x;
          return (
            <g key={p.shapeId}>
              {!numbered && (
                <line x1={p.dot.x} y1={p.dot.y} x2={edgeX} y2={p.y + Math.min(p.h / 2, 14)} stroke={INK} strokeWidth={1} strokeDasharray="3 3" />
              )}
              {numbered ? (
                <>
                  <circle cx={p.dot.x} cy={p.dot.y} r={8} fill="#fff" stroke={INK} strokeWidth={1} />
                  <text x={p.dot.x} y={p.dot.y + 3.5} textAnchor="middle" fontSize={10} fill="var(--rf-ink)">{p.n}</text>
                </>
              ) : (
                <circle cx={p.dot.x} cy={p.dot.y} r={3.5} fill="var(--rf-ink)" stroke="#fff" strokeWidth={1.5} />
              )}
            </g>
          );
        })}
      </svg>
      {numbered ? (
        <ol
          className="pointer-events-auto absolute max-h-[60vh] overflow-y-auto border bg-white px-3 py-2 text-xs leading-[15px] text-[color:var(--rf-ink)]"
          style={{ left: listX, top: EDGE_PX, width: SIZES.boxW, borderColor: INK }}
          data-testid="instruction-list"
        >
          <li className="mb-1 text-[10px] uppercase tracking-wide text-gray-500">{t('floormap.instructions.title', 'Instruktioner')}</li>
          {layout.placed.map((p) => (
            <li key={p.shapeId}>
              <button type="button" className="flex w-full gap-1.5 py-0.5 text-left hover:underline" onClick={() => onSelect(p.shapeId)} onDoubleClick={() => onOpen(p.shapeId)}>
                <span className="tabular-nums text-gray-500">{p.n}</span>
                <span className="whitespace-pre-wrap">{p.label && <span className="text-gray-500">{p.label}: </span>}{p.text}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        layout.placed.map((p) => (
          <button
            key={p.shapeId}
            type="button"
            className="pointer-events-auto absolute border bg-white px-2.5 py-1.5 text-left text-xs leading-[15px] text-[color:var(--rf-ink)] whitespace-pre-wrap"
            style={{ left: p.x, top: p.y, width: p.w, borderColor: selected.includes(p.shapeId) ? 'var(--rf-ink)' : INK }}
            title={t('floormap.instructions.boxHint', 'Klicka = markera det noten gäller · dubbelklick = ändra')}
            onClick={() => onSelect(p.shapeId)}
            onDoubleClick={() => onOpen(p.shapeId)}
            data-testid="instruction-callout"
          >
            {p.label && <span className="block text-[10px] uppercase tracking-wide text-gray-500" data-testid="instruction-callout-label">{p.label}</span>}
            <span data-testid="instruction-callout-text">{p.text}</span>
          </button>
        ))
      )}
    </div>
  );
}

/** The Instruktioner switch where Visning is not at hand (the wall view's top bar): same setting as on the plan. */
export function InstructionsButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  const shown = useInstructionsShown();
  return (
    <button
      type="button"
      data-testid="show-instructions"
      aria-pressed={shown}
      title={t('floormap.instructions.toggleHint', 'Visa varje skriven instruktion i marginalen, med en streckad linje till det den gäller')}
      onClick={() => setPlanInstructions(!shown)}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50 ${shown ? 'border-gray-500 bg-gray-100' : 'border-gray-200 bg-white'} ${className ?? ''}`}
    >
      <MessageSquareText className="h-3.5 w-3.5" />
      {t('floormap.instructions.title', 'Instruktioner')}
    </button>
  );
}
