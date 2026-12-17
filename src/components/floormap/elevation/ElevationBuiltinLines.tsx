/**
 * A built-in bookcase's shelf lines marked in the wall view (Carl 17 dec: "markera flertalet eller enskilda skivor och
 * justera dom mot resten"): each marked line is a blue band over the whole bookcase, and one grip beside the bookcase
 * moves them all together (10 mm steps, Cmd free), a box from the rest. The height is typed in the row
 * (ShelfLineField). Esc lets go of the lines.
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
import { linesOf, movedLines, shelfTop, withLines } from '../editor/objects/builtinLines';
import { BOARD_MM } from '../objectLibrary/grammar/builtinRules';

const GRIP = '#22c55e';
const MARK = '#2563eb';
const STEP_MM = 10;
const labelW = (text: string) => Math.max(68, text.length * 6 + 16);

interface Props {
  shape: FloorMapShape;
  box: { x: number; y: number; width: number; height: number };
  scale: number;
}

export function ElevationBuiltinLines({ shape, box, scale }: Props) {
  const { t } = useTranslation();
  const marked = useEditorUiStore((s) => (s.builtinLines?.id === shape.id ? s.builtinLines : null));
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!marked) return;
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      useEditorUiStore.getState().setBuiltinLines(null);
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [marked]);

  const of = marked ? linesOf(shape) : null;
  if (!marked || !of) return null;
  const picked = marked.picked.filter((i) => of.lines[i] !== undefined);
  if (!picked.length) return null;
  const px = (x: number) => box.x + x * scale;
  const py = (z: number) => box.y + box.height - z * scale;
  const first = Math.min(...picked);
  const gripY = py(of.lines[first] + BOARD_MM / 2);
  const text = `${Math.round(shelfTop(of.lines[first])).toLocaleString('sv-SE')} mm`;

  const begin = (e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!layer || !stage) return;
    const startZ = (box.y + box.height - (layer.getRelativePointerPosition()?.y ?? 0)) / scale;
    const start = of;
    beginGesture(t('objectDetails.builtinLinesMove', 'Flytta hyllplan'));
    setDragging(true);
    const onMove = (ev: MouseEvent) => {
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      const current = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
      if (!p || !current) return;
      const raw = (box.y + box.height - p.y) / scale - startZ;
      const dz = ev.metaKey || ev.ctrlKey ? raw : Math.round(raw / STEP_MM) * STEP_MM;
      execute('shape.update', { id: shape.id, updates: { metadata: withLines(current, movedLines(start, picked, dz)) } });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDragging(false);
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
    <Group name="elev-builtin-lines">
      {picked.map((i) => (
        <Rect
          key={i}
          x={px(BOARD_MM)}
          y={py(of.lines[i] + BOARD_MM)}
          width={(box.width / scale - 2 * BOARD_MM) * scale}
          height={Math.max(2, BOARD_MM * scale)}
          fill="rgba(37,99,235,0.18)"
          stroke={MARK}
          strokeWidth={1.5}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
      <Rect
        name="elev-builtin-lines-grip"
        x={box.x + box.width + 6}
        y={gripY - 10}
        width={8}
        height={20}
        cornerRadius={4}
        fill="#ffffff"
        stroke={GRIP}
        strokeWidth={2}
        hitStrokeWidth={10}
        onMouseDown={begin}
        onMouseEnter={cursor('ns-resize')}
        onMouseLeave={cursor('default')}
      />
      {dragging && (
        <Group x={box.x + box.width + 22} y={gripY - 9} listening={false}>
          <Rect width={labelW(text)} height={18} cornerRadius={9} fill={MARK} />
          <Text width={labelW(text)} y={4} align="center" text={text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
