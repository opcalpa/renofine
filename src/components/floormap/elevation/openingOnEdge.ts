/**
 * Which openings a wall view shows (window-missing-in-wall-view-slanted-wall-2026-12-06): an opening is drawn on the
 * wall's centre line, so it lies half the wall's thickness from the room edge. A fixed 150 mm reach lost the window in a
 * 294 mm wall that does not run along x or y (Carl 6 dec). The reach follows the wall, and the angle test treats a line
 * and its reverse as the same line whatever their atan2 quadrant.
 *
 * Pure: world points in, a verdict out.
 */

type Pt = { x: number; y: number };

/** Margin past the wall's half thickness (mm): an opening drawn a hair off the centre line still belongs. */
const REACH_MARGIN_MM = 60;
const MIN_REACH_MM = 150;
/** Lines closer than this to parallel (radians) are along the wall. */
const MAX_ANGLE = 0.3;

/** How far from the room edge an opening on a wall `thicknessMM` thick may lie, in world units. */
export function openingReach(thicknessMM: number | null | undefined, pxPerMm: number): number {
  const half = (thicknessMM ?? 0) / 2;
  return Math.max(MIN_REACH_MM, half + REACH_MARGIN_MM) * pxPerMm;
}

/** True when the two lines run the same way or opposite, within MAX_ANGLE. */
export function alongSameLine(a: { start: Pt; end: Pt }, b: { start: Pt; end: Pt }): boolean {
  const ax = a.end.x - a.start.x, ay = a.end.y - a.start.y;
  const bx = b.end.x - b.start.x, by = b.end.y - b.start.y;
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (la === 0 || lb === 0) return false;
  const sin = Math.abs(ax * by - ay * bx) / (la * lb);
  return sin < Math.sin(MAX_ANGLE);
}
