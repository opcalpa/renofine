/**
 * Where the import's review dock puts what a question is about (import-review-dock-one-diff-at-a-time):
 * centred in the free part of the canvas, right of the dock and left of a details panel, zoomed so it
 * fills a share of it. The question and the thing it is about are seen at the same time.
 */

import { useFloorMapStore } from '../../store';
import { shapeBounds } from '../geometry/bounds';
import { dockInsetNow, panelInsetNow } from '@/lib/sidePanel';
import { DOCK_MARGIN_PX, frameInFree, type FreeRect, type WorldBox } from './dockFrame';

export { frameInFree, type WorldBox };

/** The canvas's free part now: right of the dock, left of a details panel. */
export function freeRectNow(): FreeRect | null {
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  if (!canvas) return null;
  const dock = dockInsetNow();
  return {
    x0: dock > 0 ? dock + DOCK_MARGIN_PX : DOCK_MARGIN_PX + 64,
    y0: DOCK_MARGIN_PX,
    x1: canvas.clientWidth - panelInsetNow() - DOCK_MARGIN_PX,
    y1: canvas.clientHeight - DOCK_MARGIN_PX,
  };
}

/** One box round shapes and loose world points. */
export function boxOf(ids: string[], points: { x: number; y: number }[] = []): WorldBox | null {
  const shapes = useFloorMapStore.getState().shapes;
  const boxes: WorldBox[] = ids
    .map((id) => shapes.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => shapeBounds(s))
    .filter((b): b is WorldBox => !!b);
  for (const p of points) boxes.push({ minX: p.x, minY: p.y, maxX: p.x, maxY: p.y });
  if (!boxes.length) return null;
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
  };
}

/** Closer than this a room fills the screen and nothing round it says which room it is (blind review 19 okt). */
const ZOOM = { min: 0.1, max: 3 };

/** Frame a box beside the dock. */
export function frameBesideDock(box: WorldBox | null, fill = 0.7): void {
  const free = freeRectNow();
  if (!box || !free) return;
  const store = useFloorMapStore.getState();
  store.setViewState(frameInFree(box, free, fill, ZOOM, store.viewState.zoom));
}
