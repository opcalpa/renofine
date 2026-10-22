/**
 * Where the chosen thing goes when a details panel opens (blind review 22 okt): the panel lies over
 * the canvas's right edge, like a CAD side panel, so the canvas itself never moves; the camera
 * slides the room out from under the panel instead, only as far as it must.
 *
 * Pure: screen boxes in (px, relative to the canvas), a horizontal pan out.
 */

export interface ScreenSpan {
  x0: number;
  x1: number;
}

/** Room left between the thing and the panel (or the tool rail), px. */
export const PANEL_CLEARANCE_PX = 24;

/**
 * How far to pan the view (px, + = right) so `box` lies in `free`, the canvas between the tool rail
 * and the panel. 0 when nothing of it is under the panel: a room that is already beside it, or off
 * to the left on purpose, stays where the user put it. A room wider than the free part keeps its
 * left edge by the rail, so its start is what shows.
 */
export function panBesidePanel(box: ScreenSpan, free: ScreenSpan, margin = PANEL_CLEARANCE_PX): number {
  if (box.x1 <= free.x1 - margin) return 0;
  // Entirely under the panel or beyond it: bring it all the way in, same rule.
  const dx = free.x1 - margin - box.x1;
  const leftEdge = free.x0 + margin;
  if (box.x0 + dx < leftEdge) return Math.min(0, leftEdge - box.x0);
  return dx;
}
