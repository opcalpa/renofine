/**
 * Instruktioner in the wall view: the notes of the wall in view, its room and the objects on it, in its margins,
 * with the same boxes and lines as the plan (CalloutSheet). The wall view knows where its objects
 * are drawn; this places the notes beside them.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../../types';
import { layoutCallouts, SIZES, type Instruction } from './callouts';
import { CalloutSheet, instructionLabel, openDetails, useInstructionsShown } from './InstructionCallouts';

interface Box { x: number; y: number; width: number; height: number }

const EDGE_PX = 16;
/** Clear of the wall view's tool rail and its previous/next wall arrows, and of its bottom bar. */
const RAIL_PX = 140;
const ARROW_PX = 72;
const BOTTOM_PX = 110;
/** Embedded (the landing page's scene): no tool rail or arrows, and the wall leaves this much free on each side. */
export const CALLOUT_GUTTER_PX = EDGE_PX + SIZES.boxW + 96; // + the height dimension left of the wall

export function ElevationInstructions({ objects, surfaces = [], boxOf, view, size, selectedId, onSelect, embedded = false }: {
  objects: FloorMapShape[];
  /** The wall in view and its room, each with the point (stage units) its note points at. */
  surfaces?: { shape: FloorMapShape; at: { x: number; y: number } }[];
  /** Where the wall view draws an object, in its stage units; null when it is not on the wall in view. */
  boxOf: (shape: FloorMapShape) => Box | null;
  view: { zoom: number; panX: number; panY: number };
  size: { width: number; height: number };
  selectedId: string | null;
  onSelect: (id: string) => void;
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const shown = useInstructionsShown();
  const items = useMemo<Instruction[]>(() => {
    if (!shown) return [];
    const onSurfaces = surfaces.flatMap(({ shape, at }) => {
      const text = shape.notes?.trim();
      return text ? [{ shapeId: shape.id, text, label: instructionLabel(shape, t), anchor: at }] : [];
    });
    return [...onSurfaces, ...objects.flatMap((s) => {
      const text = s.notes?.trim();
      const b = text ? boxOf(s) : null;
      return b && text ? [{ shapeId: s.id, text, label: instructionLabel(s, t), anchor: { x: b.x + b.width / 2, y: b.y + b.height / 2 } }] : [];
    })];
  }, [shown, surfaces, objects, boxOf, t]);
  const layout = useMemo(
    () => layoutCallouts(items, (p) => ({ x: p.x * view.zoom + view.panX, y: p.y * view.zoom + view.panY }), {
      x0: embedded ? EDGE_PX : RAIL_PX, y0: EDGE_PX, x1: size.width - (embedded ? EDGE_PX : ARROW_PX), y1: size.height - BOTTOM_PX,
    }),
    [items, view, size, embedded],
  );
  if (!shown || items.length === 0) return null;
  return (
    <CalloutSheet
      layout={layout}
      size={size}
      listX={size.width - (embedded ? EDGE_PX : ARROW_PX) - SIZES.boxW}
      selected={selectedId ? [selectedId] : []}
      onSelect={onSelect}
      onOpen={(id) => {
        if (objects.some((o) => o.id === id)) onSelect(id);
        openDetails(id);
      }}
    />
  );
}
