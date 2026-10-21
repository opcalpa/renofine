/**
 * Hover in the select tool: the thing a click would take gets a hairline
 * outline before the click, as in every CAD program (planner-cad-basics-polish).
 * Walls, openings and objects only: a room is almost the whole plan, an
 * outline that followed the pointer across every floor would be noise.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { useEditorUiStore, type Point } from '../state/uiStore';
import type { ToolPointerEvent } from './BaseTool';
import { mmToWorld } from '../core/units';
import { openingPlacement } from '../geometry/openingGeometry';
import { shapeOutline } from '../geometry/outline';
import { isUnifiedObjectShape } from '../objects/objectModel';

const HOVERABLE = (s: FloorMapShape) =>
  s.type === 'wall' || s.type === 'opening' || isUnifiedObjectShape(s);

/** Set (or clear) the shape under the pointer. */
export function trackHoverShape(e: ToolPointerEvent): void {
  const hit = e.hitShape;
  const id = hit && !hit.locked && HOVERABLE(hit) ? hit.id : null;
  useEditorUiStore.getState().setHoverShapeId(id);
}

/** The outline drawn for a hovered shape, in world units; null = nothing to draw. */
export function hoverOutline(shape: FloorMapShape, shapes: FloorMapShape[]): Point[] | null {
  if (shape.type === 'wall') {
    const c = shape.coordinates as LineCoordinates;
    if (typeof c?.x1 !== 'number') return null;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (L === 0) return null;
    const half = mmToWorld(shape.thicknessMM ?? 100) / 2;
    const nx = (-(c.y2 - c.y1) / L) * half;
    const ny = ((c.x2 - c.x1) / L) * half;
    return [
      { x: c.x1 + nx, y: c.y1 + ny },
      { x: c.x2 + nx, y: c.y2 + ny },
      { x: c.x2 - nx, y: c.y2 - ny },
      { x: c.x1 - nx, y: c.y1 - ny },
    ];
  }
  if (shape.type === 'opening') {
    const wall = shape.parentWallId ? shapes.find((s) => s.id === shape.parentWallId) : undefined;
    return wall ? openingPlacement(shape, wall)?.rect ?? null : null;
  }
  if (isUnifiedObjectShape(shape)) return shapeOutline(shape);
  return null;
}
