/**
 * Ritbordet: the sheet and its grid, under everything drawn (D1, våg 7).
 *
 * The board itself is the container's background (`--rf-board`). Here: a white
 * sheet where the plan is (boardGeometry.sheetBounds), its grid clipped to it,
 * and a hairline edge. No sheet on an empty plan; there the grid shows on the
 * board only while a drawing tool is out, so the first wall has something to
 * measure against, and the select tool leaves the board to the invitation.
 *
 * One Konva Shape draws every line (a path per alpha), not a node per line.
 */

import React from 'react';
import { Rect, Shape } from 'react-konva';
import type { Context } from 'konva/lib/Context';
import type { Bounds } from '../geometry/bounds';
import { gridLines, gridSteps } from './boardGeometry';
import { surfaceTokens } from './surfaceTokens';

interface BoardLayerProps {
  view: { zoom: number; panX: number; panY: number };
  size: { width: number; height: number };
  sheet: Bounds | null;
  worldPerMm: number;
  gridVisible: boolean;
  /** Grid on the bare board (an empty plan while drawing). */
  boardGrid: boolean;
}

/** On the bare board the grid is quieter than on the sheet. */
const BOARD_GRID_ALPHA = 0.7;

export const BoardLayer: React.FC<BoardLayerProps> = ({ view, size, sheet, worldPerMm, gridVisible, boardGrid }) => {
  const tokens = surfaceTokens();
  const { zoom, panX, panY } = view;
  const visible: Bounds = {
    minX: -panX / zoom,
    minY: -panY / zoom,
    maxX: (size.width - panX) / zoom,
    maxY: (size.height - panY) / zoom,
  };
  const area: Bounds | null = sheet
    ? {
        minX: Math.max(sheet.minX, visible.minX),
        minY: Math.max(sheet.minY, visible.minY),
        maxX: Math.min(sheet.maxX, visible.maxX),
        maxY: Math.min(sheet.maxY, visible.maxY),
      }
    : boardGrid
      ? visible
      : null;
  const factor = sheet ? 1 : BOARD_GRID_ALPHA;
  const steps = gridVisible && area && area.maxX > area.minX && area.maxY > area.minY ? gridSteps(zoom, worldPerMm) : [];

  const drawGrid = (ctx: Context) => {
    if (!area || steps.length === 0) return;
    const byAlpha = new Map<number, Array<[number, number, number, number]>>();
    const add = (alpha: number, seg: [number, number, number, number]) => {
      const key = Math.round(alpha * factor * 1000) / 1000;
      const list = byAlpha.get(key);
      if (list) list.push(seg);
      else byAlpha.set(key, [seg]);
    };
    for (const l of gridLines(area.minX, area.maxX, steps)) add(l.alpha, [l.at, area.minY, l.at, area.maxY]);
    for (const l of gridLines(area.minY, area.maxY, steps)) add(l.alpha, [area.minX, l.at, area.maxX, l.at]);
    ctx.setAttr('strokeStyle', tokens.gridInk);
    ctx.setAttr('lineWidth', 1 / zoom);
    for (const [alpha, segs] of byAlpha) {
      ctx.setAttr('globalAlpha', alpha);
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of segs) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
    }
    ctx.setAttr('globalAlpha', 1);
  };

  return (
    <>
      {sheet && (
        <Rect
          x={sheet.minX}
          y={sheet.minY}
          width={sheet.maxX - sheet.minX}
          height={sheet.maxY - sheet.minY}
          fill={tokens.sheet}
          listening={false}
          perfectDrawEnabled={false}
          name="board-sheet"
        />
      )}
      {steps.length > 0 && <Shape sceneFunc={drawGrid} listening={false} perfectDrawEnabled={false} name="board-grid" />}
      {sheet && (
        <Rect
          x={sheet.minX}
          y={sheet.minY}
          width={sheet.maxX - sheet.minX}
          height={sheet.maxY - sheet.minY}
          stroke={tokens.sheetEdge}
          strokeWidth={1 / zoom}
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
    </>
  );
};
