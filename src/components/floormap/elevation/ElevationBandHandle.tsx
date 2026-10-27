/**
 * The top edge of a wall's lower band (tiles to 2 050, panel to 1 200) in the
 * wall view, made draggable: up and down in 50 mm steps, catching the usual
 * heights on the way (900, 1 200, 1 400, 2 050, 2 100); Cmd/Ctrl is free. One
 * drag is one undo step on the wall's side, the same field Väggdetaljer sets.
 */

import { useState } from 'react';
import { Group, Line, Rect, Text } from 'react-konva';
import type Konva from 'konva';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { partRoomId, sideFinish, withSideFinish, type WallSideKey } from '../editor/geometry/wallSides';

const STEP_MM = 50;
const CATCH_MM = 40;
const STOPS = [900, 1200, 1400, 2050, 2100];
const MIN_MM = 100;

interface Props {
  wallId: string;
  side: WallSideKey;
  /** The room the view looks from: on a face two rooms share, its part's band is the one dragged. */
  roomId?: string | null;
  /** Left x and width (px) of the wall face in the view. */
  x: number;
  width: number;
  /** y (px) of the band's top edge now, and of the floor line. */
  topY: number;
  floorY: number;
  /** px per mm on the wall view. */
  scale: number;
  wallHeightMM: number;
  /** A double-click on the edge is still a double-click on the wall. */
  onDblClick?: () => void;
}

export function ElevationBandHandle({ wallId, side, roomId, x, width, topY, floorY, scale, wallHeightMM, onDblClick }: Props) {
  const [label, setLabel] = useState<{ text: string; y: number } | null>(null);
  const [hover, setHover] = useState(false);

  const begin = (e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!layer || !stage) return;
    beginGesture('Ändra bandets höjd');
    const onMove = (ev: MouseEvent) => {
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      if (!p) return;
      const raw = (floorY - p.y) / scale;
      const free = ev.metaKey || ev.ctrlKey;
      const stop = STOPS.find((s) => Math.abs(s - raw) <= CATCH_MM);
      const mm = Math.round(Math.max(MIN_MM, Math.min(wallHeightMM, free ? raw : stop ?? Math.round(raw / STEP_MM) * STEP_MM)));
      const { shapes, currentPlanId } = useFloorMapStore.getState();
      const wall = shapes.find((s) => s.id === wallId) as FloorMapShape | undefined;
      const part = wall ? partRoomId(wall, side, roomId, shapes, currentPlanId) : null;
      const current = wall ? sideFinish(wall, side, part) : undefined;
      if (!wall || !current?.lower || current.lower.heightMM === mm) return;
      execute('shape.update', { id: wallId, updates: { sides: withSideFinish(wall, side, { lower: { ...current.lower, heightMM: mm } }, part) } });
      setLabel({ text: `${mm.toLocaleString('sv-SE')} mm`, y: floorY - mm * scale });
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
    const st = e.target.getStage();
    if (st) st.container().style.cursor = c;
  };

  return (
    <Group name="elevation-band-handle">
      {/* A wide invisible strip along the edge: easy to catch, never in the way of the tiles. */}
      <Rect
        name="elevation-band-grip"
        x={x}
        y={topY - 6}
        width={width}
        height={12}
        fill="transparent"
        onMouseDown={begin}
        onDblClick={onDblClick}
        onMouseEnter={(e) => {
          setHover(true);
          cursor('ns-resize')(e);
        }}
        onMouseLeave={(e) => {
          setHover(false);
          cursor('grab')(e);
        }}
      />
      {(hover || label) && (
        <>
          <Line points={[x, topY, x + width, topY]} stroke="#2563eb" strokeWidth={2} listening={false} />
          <Rect x={x + width / 2 - 14} y={topY - 4} width={28} height={8} cornerRadius={4} fill="#ffffff" stroke="#2563eb" strokeWidth={2} listening={false} />
        </>
      )}
      {label && (
        <Group x={x + width / 2} y={label.y - 26} listening={false}>
          <Rect x={-40} y={0} width={80} height={18} cornerRadius={9} fill="#2563eb" />
          <Text x={-40} y={4} width={80} align="center" text={label.text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
