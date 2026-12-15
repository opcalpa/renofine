/**
 * Resize grips for the object selected in the wall view: the sides change the
 * width, the top the height. The opposite side (and the bottom) stay put; a
 * side snaps to the next unit's edge or the corner face, sizes step by 50 mm
 * (Cmd/Ctrl: free), and the live size reads above the grip. One drag is one
 * undo step, through the same executor as the plan and the details panel.
 */

import { useRef, useState } from 'react';
import { Group, Rect, Text } from 'react-konva';
import type Konva from 'konva';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { beginGesture, endGesture } from '../editor/core/executor';
import { gripLimits, objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { snapWallEdge, wallGapAround } from '../editor/objects/objectSnap';
import { heightsNote, heightsTogether } from '../editor/objects/heightsTogether';

const SNAP_PX = 8;
/** The readout's pill fits its text ("1 100 mm · till taket"). */
const labelW = (text: string) => Math.max(68, text.length * 6 + 16);
const GRIP = '#22c55e';

type Edge = 'left' | 'right' | 'top';

interface Props {
  shape: FloorMapShape;
  /** The object's box on the wall view's layer (px). */
  box: { x: number; y: number; width: number; height: number };
  /** px per mm on the wall view. */
  scale: number;
  /** +1 when screen-right runs toward the object's wall's end, −1 when the view runs that wall backwards. */
  direction: 1 | -1;
  wallHeightMM: number;
  /** One of several selected: only the top, and it drags them all (dom 15 dec § 1.1). */
  heightOnly?: boolean;
}

export function ElevationResizeHandles({ shape, box, scale, direction, wallHeightMM, heightOnly = false }: Props) {
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null);
  const drag = useRef<{ edge: Edge; start: NonNullable<FloorMapShape['wallRelative']>; height: number; ids: string[]; heights: Map<string, number> } | null>(null);

  const begin = (edge: Edge, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true;
    // The stored row, not the view's copy: in a run of walls the view measures
    // along its own edge, the row along the object's wall.
    const stored = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
    const rel = stored?.wallRelative;
    const size = stored ? objectSize(stored) : null;
    const layer = e.target.getLayer();
    const stage = e.target.getStage();
    if (!rel || !size || !layer || !stage) return;
    const all = useFloorMapStore.getState();
    const ids = edge === 'top' && all.selectedShapeIds.length > 1 && all.selectedShapeIds.includes(shape.id) ? [...all.selectedShapeIds] : [shape.id];
    const heights = new Map(ids.flatMap((id) => {
      const s = all.shapes.find((x) => x.id === id);
      const z = s ? objectSize(s) : null;
      return z?.height != null ? [[id, z.height] as [string, number]] : [];
    }));
    drag.current = { edge, start: { ...rel }, height: size.height ?? rel.height, ids, heights };
    beginGesture('Ändra storlek');

    const onMove = (ev: MouseEvent) => {
      const d = drag.current;
      if (!d) return;
      stage.setPointersPositions(ev);
      const p = layer.getRelativePointerPosition();
      if (!p) return;
      const free = ev.metaKey || ev.ctrlKey || !useFloorMapStore.getState().projectSettings.objectSnapEnabled;
      const lim = gripLimits(shape);
      const step = (mm: number) => Math.max(lim.min, free ? Math.round(mm) : Math.round(mm / lim.step) * lim.step);
      const shapes = useFloorMapStore.getState().shapes;
      const current = shapes.find((s) => s.id === shape.id);
      if (!current) return;

      if (d.edge === 'top') {
        const bottomPx = box.y + box.height;
        const bottomMM = d.start.elevationBottom ?? 0;
        const r = heightsTogether(shapes, d.ids, shape.id, d.heights, Math.min(wallHeightMM - bottomMM, step((bottomPx - p.y) / scale)), free);
        for (const u of r.updates) execute('shape.update', u);
        const note = heightsNote(r);
        setLabel({ text: `${Math.round(r.heightMM).toLocaleString('sv-SE')} mm${note ? ` · ${note}` : ''}`, x: box.x + box.width / 2, y: bottomPx - r.heightMM * scale - 24 });
        return;
      }

      // Which end of the object moves, read along the wall.
      const movesEnd = (d.edge === 'right') === (direction === 1);
      const fixed = movesEnd ? d.start.distanceFromWallStart : d.start.distanceFromWallStart + d.start.width;
      const fixedPx = d.edge === 'right' ? box.x : box.x + box.width;
      const rawWidth = Math.abs(p.x - fixedPx) / scale;
      const rawEdge = movesEnd ? fixed + rawWidth : fixed - rawWidth;
      const snapped = free ? { edge: rawEdge, snapped: false } : snapWallEdge(shape.id, d.start, shapes, rawEdge, SNAP_PX / scale);
      const range = wallGapAround(shape.id, d.start, shapes);
      const room = range ? (movesEnd ? range.hi - fixed : fixed - range.lo) : Infinity;
      const width = Math.min(
        room,
        snapped.snapped ? Math.max(lim.min, Math.round(Math.abs(snapped.edge - fixed))) : step(rawWidth)
      );
      const updates = objectSizeUpdates(current, { width }, shapes, { along: movesEnd ? 'start' : 'end' });
      if (updates) execute('shape.update', { id: shape.id, updates });
      const edgePx = d.edge === 'right' ? fixedPx + width * scale : fixedPx - width * scale;
      setLabel({ text: `${Math.round(width).toLocaleString('sv-SE')} mm`, x: edgePx, y: box.y - 24 });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      drag.current = null;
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
    { edge: 'left', x: box.x - 4, y: box.y + box.height / 2 - 10, w: 8, h: 20, c: 'ew-resize' },
    { edge: 'right', x: box.x + box.width - 4, y: box.y + box.height / 2 - 10, w: 8, h: 20, c: 'ew-resize' },
    { edge: 'top', x: box.x + box.width / 2 - 10, y: box.y - 4, w: 20, h: 8, c: 'ns-resize' },
  ];

  return (
    <Group>
      {grips.filter((g) => !heightOnly || g.edge === 'top').map((g) => (
        <Rect
          key={g.edge}
          name={`elev-resize-${g.edge}`}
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
          onMouseLeave={cursor('grab')}
        />
      ))}
      {label && (
        <Group x={label.x} y={label.y} listening={false}>
          <Rect x={-labelW(label.text) / 2} y={0} width={labelW(label.text)} height={18} cornerRadius={9} fill="#2563eb" />
          <Text x={-labelW(label.text) / 2} y={4} width={labelW(label.text)} align="center" text={label.text} fontSize={11} fill="#ffffff" />
        </Group>
      )}
    </Group>
  );
}
