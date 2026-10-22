/** The pure part of dockCamera: the camera that centres a box in the canvas's free part. */

export interface WorldBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The free part of the canvas, px from its top-left corner. */
export interface FreeRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Camera {
  zoom: number;
  panX: number;
  panY: number;
}

/** Room kept between the dock and what it frames, px. */
export const DOCK_MARGIN_PX = 32;

/**
 * The camera that centres `box` in `free`, filling `fill` of it on its tighter side. A point (a
 * zero-size box) keeps the zoom it is given. Pure.
 */
export function frameInFree(box: WorldBox, free: FreeRect, fill: number, zoomLimits: { min: number; max: number }, zoomNow: number): Camera {
  const w = Math.max(1, free.x1 - free.x0);
  const h = Math.max(1, free.y1 - free.y0);
  const bw = box.maxX - box.minX;
  const bh = box.maxY - box.minY;
  const fit = bw <= 0 && bh <= 0 ? zoomNow : Math.min((w * fill) / Math.max(bw, 1e-6), (h * fill) / Math.max(bh, 1e-6));
  const zoom = Math.min(zoomLimits.max, Math.max(zoomLimits.min, fit));
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  return { zoom, panX: (free.x0 + free.x1) / 2 - cx * zoom, panY: (free.y0 + free.y1) / 2 - cy * zoom };
}

