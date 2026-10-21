/**
 * Ctrl/⌘ + wheel zoom (F213, user test 14 Oct: five clicks gave 63 → 69 %).
 *
 * A trackpad pinch sends many small, fractional deltas and zooms smoothly in
 * proportion. A mouse wheel notch is one step of ×1.2, whatever size the
 * browser reports it as: a line (Firefox), ~100 px (Windows), or — the case
 * that read as a pinch — Chrome on a Mac, which reports a notch as a multiple
 * of 4.000244 px. Treated as a pinch that came out as ×1.04 a click.
 */

/** One notch zooms this much. */
export const WHEEL_STEP = 1.2;
/** A pixel delta this large is a notch, never a pinch. */
const WHEEL_NOTCH_PX = 50;
/** Chrome on macOS: a mouse notch is n × this many px. */
const MAC_NOTCH_PX = 4.000244140625;

export interface WheelLike {
  deltaY: number;
  deltaMode: number;
}

/** True when the event is a mouse wheel notch rather than a trackpad pinch. */
export function isWheelNotch(e: WheelLike): boolean {
  if (e.deltaMode !== 0) return true;
  const d = Math.abs(e.deltaY);
  if (d >= WHEEL_NOTCH_PX) return true;
  if (d < MAC_NOTCH_PX - 0.01) return false;
  const n = d / MAC_NOTCH_PX;
  return Math.abs(n - Math.round(n)) < 0.002;
}

/** The zoom multiplier for one wheel event with Ctrl/⌘ held. */
export function wheelZoomFactor(e: WheelLike): number {
  if (e.deltaY === 0) return 1;
  if (isWheelNotch(e)) return e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP;
  return Math.exp(-e.deltaY * 0.01);
}

/** The view after zooming by `factor` about a screen point, clamped to the limits. */
export function zoomAbout(
  view: { zoom: number; panX: number; panY: number },
  at: { x: number; y: number },
  factor: number,
  limits: { min: number; max: number }
): { zoom: number; panX: number; panY: number } {
  const zoom = Math.min(limits.max, Math.max(limits.min, view.zoom * factor));
  const worldX = (at.x - view.panX) / view.zoom;
  const worldY = (at.y - view.panY) / view.zoom;
  return { zoom, panX: at.x - worldX * zoom, panY: at.y - worldY * zoom };
}
