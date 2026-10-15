/**
 * The joints between a selected cabinet's front rows in the wall view: drag
 * one and the row above it takes that height (locked), the row under it gives
 * it (cabinet-front-as-rows). Steps of 50 mm, Cmd/Ctrl free; one drag is one
 * undo step. Drawn only on the selected cabinet, like the resize grips.
 */

import { useRef, useState } from 'react';
import { Group, Rect, Text } from 'react-konva';
import type Konva from 'konva';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { getObjectDef, objectGrammarContext } from '../editor/objects/objectModel';
import { keepsDoors } from '../editor/objects/cabinetDefaults';
import { frontHeightOf, frontIsChoice, frontRowsOf } from '../objectLibrary/grammar/rules';
import { FRONT_GAP_MM, MIN_ROW_MM, resolveRows } from '../objectLibrary/grammar/frontRows';
import type { FrontRow } from '../objectLibrary/grammar/types';

const STEP_MM = 50;
const GRIP = '#22c55e';

interface Props {
  shape: FloorMapShape;
  /** The object's drawing box on the wall view's layer (px): its top is the front's top. */
  box: { x: number; y: number; width: number; height: number };
  /** px per mm on the wall view. */
  scale: number;
}

/** The rows as they are now, and the front's height. */
function frontOf(shape: FloorMapShape, shapes: FloorMapShape[]) {
  const def = getObjectDef(shape);
  const w = shape.wallRelative?.width ?? 0;
  const h = shape.wallRelative?.height ?? 0;
  const ctx = { ...objectGrammarContext(shape), keepsDoors: keepsDoors(shape, shapes) };
  if (!def?.grammar || !frontIsChoice(def.grammar, { w, d: h }, ctx)) return null;
  const frontH = frontHeightOf(def.grammar, h, ctx);
  return { rows: frontRowsOf(def.grammar, { w, d: h }, ctx, frontH), frontH };
}

export function ElevationFrontJoints({ shape, box, scale }: Props) {
  const [label, setLabel] = useState<{ text: string; y: number } | null>(null);
  const dragging = useRef(false);
  const front = frontOf(shape, useFloorMapStore.getState().shapes);
  if (!front || front.rows.length < 2) return null;
  const placed = resolveRows(front.rows, front.frontH);

  const begin = (k: number, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!layer || !stage) return;
    const start = placed.map((r) => ({ ...r }));
    dragging.current = true;
    beginGesture('Ändra frontens rader');
    const onMove = (ev: MouseEvent) => {
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      if (!p) return;
      const free = ev.metaKey || ev.ctrlKey;
      const raw = (p.y - box.y) / scale - start[k].y;
      const above = Math.max(MIN_ROW_MM, free ? Math.round(raw) : Math.round(raw / STEP_MM) * STEP_MM);
      // The row under gives what the row above takes; neither goes under the minimum.
      const pair = start[k].h + start[k + 1].h;
      const top = Math.min(above, pair - MIN_ROW_MM);
      const rows: FrontRow[] = start.map(({ kind, doors, heightMM }) => ({ kind, ...(doors ? { doors } : {}), ...(heightMM ? { heightMM } : {}) }));
      rows[k] = { ...rows[k], heightMM: top };
      if (rows[k + 1].heightMM || k + 1 < rows.length - 1) rows[k + 1] = { ...rows[k + 1], heightMM: pair - top };
      const current = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
      if (current) execute('shape.update', { id: shape.id, updates: { metadata: { ...current.metadata, front: { rows } } } });
      setLabel({ text: `${Math.round(top).toLocaleString('sv-SE')} mm`, y: box.y + (start[k].y + top) * scale });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      dragging.current = false;
      setLabel(null);
      endGesture();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const cursor = (c: string) => (e: Konva.KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage();
    if (stage) stage.container().style.cursor = c;
  };

  return (
    <Group>
      {placed.slice(0, -1).map((r, k) => {
        const y = box.y + (r.y + r.h + FRONT_GAP_MM / 2) * scale;
        return (
          <Rect
            key={k}
            name={`elev-front-joint-${k}`}
            // Beside the drawer handles (they sit mid-width), not on them.
            x={box.x + box.width * 0.78 - 14}
            y={y - 3}
            width={28}
            height={6}
            cornerRadius={3}
            fill="#ffffff"
            stroke={GRIP}
            strokeWidth={2}
            hitStrokeWidth={10}
            onMouseDown={(e) => begin(k, e)}
            onMouseEnter={cursor('ns-resize')}
            onMouseLeave={cursor('grab')}
          />
        );
      })}
      {label && (
        <Group x={box.x + box.width + 8} y={label.y - 9} listening={false}>
          <Rect width={68} height={18} cornerRadius={9} fill="#2563eb" />
          <Text y={4} width={68} align="center" text={label.text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
