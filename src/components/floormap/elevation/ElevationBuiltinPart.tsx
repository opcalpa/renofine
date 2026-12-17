/**
 * A box of a built-in bookcase gone into (Carl 17 dec: "justera ALLA eller enstaka plan dimensioner ... är helt ok för
 * mig att man drar i markörer"): the second click on a box marks it, its four edges get grips, and a drag moves that
 * side or shelf only. The column keeps its size when the bookcase is laid again (builtinParts.ts). Esc leaves the box.
 */
import { useEffect, useState } from 'react';
import { Group, Rect, Text } from 'react-konva';
import type Konva from 'konva';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { useEditorUiStore } from '../editor/state/uiStore';
import { builtinChoiceOf, builtinPartAt, movedEdge } from '../editor/objects/builtinParts';

type Edge = 'left' | 'right' | 'bottom' | 'top';
const GRIP = '#22c55e';
const MARK = '#2563eb';
const STEP_MM = 10;
const labelW = (text: string) => Math.max(68, text.length * 6 + 16);

interface Props {
  shape: FloorMapShape;
  /** The bookcase's box on the wall view's layer (px). */
  box: { x: number; y: number; width: number; height: number };
  /** px per mm on the wall view. */
  scale: number;
}

export function ElevationBuiltinPart({ shape, box, scale }: Props) {
  const { t } = useTranslation();
  const entered = useEditorUiStore((s) => (s.builtinPart?.id === shape.id ? s.builtinPart : null));
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!entered) return;
    // Esc leaves the box first; the next Esc is the view's own.
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      useEditorUiStore.getState().setBuiltinPart(null);
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [entered]);

  const part = entered ? builtinPartAt(shape, entered.x, entered.z) : null;
  if (!entered || !part) return null;
  const px = (x: number) => box.x + x * scale;
  const py = (z: number) => box.y + box.height - z * scale;
  const { cell } = part;
  const x0 = px(cell.x);
  const x1 = px(cell.x + cell.w);
  const y0 = py(cell.z + cell.h);
  const y1 = py(cell.z);

  const begin = (edge: Edge, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!layer || !stage) return;
    beginGesture(t('objectDetails.builtinBoxMove', 'Ändra facket'));
    const onMove = (ev: MouseEvent) => {
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      const current = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
      const anchor = useEditorUiStore.getState().builtinPart;
      const now = current && anchor ? builtinPartAt(current, anchor.x, anchor.z) : null;
      if (!p || !current || !now) return;
      const free = ev.metaKey || ev.ctrlKey;
      const raw = edge === 'left' || edge === 'right' ? (p.x - box.x) / scale : (box.y + box.height - p.y) / scale;
      const mm = free ? raw : Math.round(raw / STEP_MM) * STEP_MM;
      const cols = movedEdge(current, now, edge, mm);
      if (!cols) return;
      execute('shape.update', { id: shape.id, updates: { metadata: { ...current.metadata, builtin: { ...builtinChoiceOf(current), cols } } } });
      // The box followed: keep the mark in it, and say its size.
      const c = now.cell;
      const nx0 = edge === 'left' ? Math.max(now.reach.left![0], Math.min(now.reach.left![1], mm)) : c.x;
      const nx1 = edge === 'right' ? Math.max(now.reach.right![0], Math.min(now.reach.right![1], mm)) : c.x + c.w;
      const nz0 = edge === 'bottom' ? Math.max(now.reach.bottom![0], Math.min(now.reach.bottom![1], mm)) : c.z;
      const nz1 = edge === 'top' ? Math.max(now.reach.top![0], Math.min(now.reach.top![1], mm)) : c.z + c.h;
      useEditorUiStore.getState().setBuiltinPart({ id: shape.id, x: (nx0 + nx1) / 2, z: (nz0 + nz1) / 2 });
      const side = edge === 'left' || edge === 'right';
      const size = Math.round(side ? nx1 - nx0 : nz1 - nz0);
      setLabel({ text: `${size.toLocaleString('sv-SE')} mm`, x: side ? px((nx0 + nx1) / 2) : px(c.x + c.w / 2), y: side ? py(nz1) - 24 : py(nz1) - 24 });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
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
  const grips: { edge: Edge; x: number; y: number; w: number; h: number; c: string }[] = [
    { edge: 'left' as const, x: x0 - 4, y: (y0 + y1) / 2 - 10, w: 8, h: 20, c: 'ew-resize' },
    { edge: 'right' as const, x: x1 - 4, y: (y0 + y1) / 2 - 10, w: 8, h: 20, c: 'ew-resize' },
    { edge: 'top' as const, x: (x0 + x1) / 2 - 10, y: y0 - 4, w: 20, h: 8, c: 'ns-resize' },
    { edge: 'bottom' as const, x: (x0 + x1) / 2 - 10, y: y1 - 4, w: 20, h: 8, c: 'ns-resize' },
  ].filter((g) => part.reach[g.edge]);

  return (
    <Group name="elev-builtin-part">
      <Rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} stroke={MARK} strokeWidth={1.5} listening={false} perfectDrawEnabled={false} />
      {grips.map((g) => (
        <Rect
          key={g.edge}
          name={`elev-builtin-grip-${g.edge}`}
          x={g.x}
          y={g.y}
          width={g.w}
          height={g.h}
          cornerRadius={4}
          fill="#ffffff"
          stroke={GRIP}
          strokeWidth={2}
          hitStrokeWidth={10}
          onMouseDown={(e) => begin(g.edge, e)}
          onMouseEnter={cursor(g.c)}
          onMouseLeave={cursor('default')}
        />
      ))}
      {label && (
        <Group x={label.x} y={label.y} listening={false}>
          <Rect x={-labelW(label.text) / 2} y={0} width={labelW(label.text)} height={18} cornerRadius={9} fill={MARK} />
          <Text x={-labelW(label.text) / 2} y={4} width={labelW(label.text)} align="center" text={label.text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
