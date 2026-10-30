/**
 * Instruktioner on the plan (Visning): each written note in the margin, a dashed
 * line to a dot on what it is about. Click a note to select its detail, double-click
 * to open its details. Past eight notes the dots are numbered and listed instead.
 * Layout and reading: callouts.ts.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { useStageShapes } from '../phaseState';
import { useLeftInset, usePanelInset } from '@/lib/sidePanel';
import { instructionsOf, layoutCallouts, SIZES } from './callouts';
import type { FloorMapShape } from '../../types';
import { getObjectDef } from '../objects/objectModel';
import { shownObjectName } from '../objects/objectName';

/** The plan's ink at a hairline's strength: the notes read as part of the sheet, not as UI. */
const INK = 'rgba(26, 20, 10, 0.55)';
/** Clear of the tool rail on the left and of the legend and zoom along the bottom. */
const RAIL_PX = 84;
const EDGE_PX = 16;
const BOTTOM_PX = 150;

export const useInstructionsShown = () =>
  useFloorMapStore((s) => !!s.plans.find((p) => p.id === s.currentPlanId)?.viewSettings?.instructions);

function openDetails(id: string) {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === id);
  if (!shape) return;
  useFloorMapStore.getState().setSelectedShapeIds([id]);
  const ui = useEditorUiStore.getState();
  if (shape.type === 'opening') ui.setOpeningDetailsId(id);
  else ui.setObjectDetailsId(id);
}

export function InstructionCallouts({ size }: { size: { width: number; height: number } }) {
  const { t } = useTranslation();
  const shown = useInstructionsShown();
  const shapes = useStageShapes(useFloorMapStore((s) => s.shapes));
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const view = useFloorMapStore((s) => s.viewState);
  const selected = useFloorMapStore((s) => s.selectedShapeIds);
  const left = useLeftInset();
  const right = usePanelInset();

  const items = useMemo(() => {
    if (!shown) return [];
    const labelOf = (s: FloorMapShape) =>
      s.type === 'opening'
        ? s.openingKind === 'window' ? t('floormap.instructions.window', 'Fönster') : t('floormap.instructions.door', 'Dörr')
        : shownObjectName(s.name, getObjectDef(s), t);
    return instructionsOf(shapes, planId, labelOf);
  }, [shown, shapes, planId, t]);
  const layout = useMemo(() => {
    const frame = { x0: left + RAIL_PX, y0: EDGE_PX, x1: size.width - right - EDGE_PX, y1: size.height - BOTTOM_PX };
    return layoutCallouts(items, (p) => ({ x: p.x * view.zoom + view.panX, y: p.y * view.zoom + view.panY }), frame);
  }, [items, view, size, left, right]);

  if (!shown || items.length === 0 || size.width < 2 * SIZES.boxW + 200) return null;
  const numbered = layout.mode === 'numbered';
  const listX = size.width - right - EDGE_PX - SIZES.boxW;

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
              <button type="button" className="flex w-full gap-1.5 py-0.5 text-left hover:underline" onClick={() => useFloorMapStore.getState().setSelectedShapeIds([p.shapeId])} onDoubleClick={() => openDetails(p.shapeId)}>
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
            onClick={() => useFloorMapStore.getState().setSelectedShapeIds([p.shapeId])}
            onDoubleClick={() => openDetails(p.shapeId)}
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
