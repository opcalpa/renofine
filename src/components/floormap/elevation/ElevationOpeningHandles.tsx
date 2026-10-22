/**
 * Height grips for the door or window selected in the wall view: the top edge
 * sets the height (the sill stays), a window's bottom edge sets the sill (the
 * top stays). 50 mm steps, catching the standard heights on the way (sill
 * 900, door 2 040 / 2 100); Cmd/Ctrl is free. One drag is one undo step.
 */

import { useRef, useState } from 'react';
import { Group, Rect, Text } from 'react-konva';
import type Konva from 'konva';
import i18n from '@/i18n/config';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { hasSill, openingHeights } from '../editor/geometry/openingGeometry';

const STEP_MM = 50;
const CATCH_MM = 40;
const GRIP = '#22c55e';
/** Heights a top edge (above the floor) catches, and sills a bottom edge catches. */
const TOP_STOPS = [2040, 2100];
const SILL_STOPS = [600, 900, 1100];

type Edge = 'top' | 'bottom';

interface Props {
  opening: FloorMapShape;
  /** The opening's box on the wall view's layer (px). */
  box: { x: number; y: number; width: number; height: number };
  /** px per mm on the wall view. */
  scale: number;
  /** y (px) of the floor line. */
  floorY: number;
}

const catchStop = (mm: number, stops: number[]) => {
  const near = stops.find((s) => Math.abs(s - mm) <= CATCH_MM);
  return near ?? Math.round(mm / STEP_MM) * STEP_MM;
};

export function ElevationOpeningHandles({ opening, box, scale, floorY }: Props) {
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const isWindow = hasSill(opening.openingKind);

  const begin = (edge: Edge, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!layer || !stage) return;
    const start = openingHeights(opening);
    dragging.current = true;
    beginGesture('Ändra öppningshöjd');

    const onMove = (ev: MouseEvent) => {
      if (!dragging.current) return;
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      if (!p) return;
      const free = ev.metaKey || ev.ctrlKey;
      const mmAbove = Math.max(0, (floorY - p.y) / scale);
      if (edge === 'top') {
        const top = free ? Math.round(mmAbove) : catchStop(mmAbove, isWindow ? [] : TOP_STOPS);
        const height = Math.max(200, top - start.sillMM);
        execute('opening.setHeight', { id: opening.id, heightMM: height });
        setLabel({ text: `${height.toLocaleString(i18n.language)} mm`, x: box.x + box.width / 2, y: floorY - (start.sillMM + height) * scale - 26 });
      } else {
        const top = start.sillMM + start.heightMM;
        const sill = Math.min(top - 200, free ? Math.round(mmAbove) : catchStop(mmAbove, SILL_STOPS));
        execute('opening.setHeight', { id: opening.id, sillMM: Math.max(0, sill), heightMM: top - Math.max(0, sill) });
        setLabel({ text: i18n.t('elevation.sillFromFloor', '{{mm}} från golv', { mm: Math.max(0, sill).toLocaleString(i18n.language) }), x: box.x + box.width / 2, y: floorY - Math.max(0, sill) * scale + 8 });
      }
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

  const grips: { edge: Edge; y: number }[] = [{ edge: 'top', y: box.y - 4 }];
  if (isWindow) grips.push({ edge: 'bottom', y: box.y + box.height - 4 });

  return (
    <Group>
      {grips.map((g) => (
        <Rect
          key={g.edge}
          name={`elev-opening-${g.edge}`}
          x={box.x + box.width / 2 - 10}
          y={g.y}
          width={20}
          height={8}
          cornerRadius={4}
          fill="#ffffff"
          stroke={GRIP}
          strokeWidth={2}
          hitStrokeWidth={10}
          onMouseDown={(e) => begin(g.edge, e)}
          onMouseEnter={cursor('ns-resize')}
          onMouseLeave={cursor('grab')}
        />
      ))}
      {label && (
        <Group x={label.x} y={label.y} listening={false}>
          <Rect x={-44} y={0} width={88} height={18} cornerRadius={9} fill="#2563eb" />
          <Text x={-44} y={4} width={88} align="center" text={label.text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
