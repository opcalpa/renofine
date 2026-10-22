/**
 * Where a sheet text's baseline starts, shared by the SVG and the PDF so a
 * label sits in the same place in both. A DText's (x, y) is the middle of its
 * capitals; the baseline is half a cap height below, along the text's turn.
 */

import type { DText } from './drawing';

/** Cap height to font size (Helvetica). */
export const CAP = 0.72;
export const fontSizeMm = (t: DText) => t.size / CAP;

/** The baseline point for an anchor, given the text's width on paper. */
export function baselineStart(t: DText, widthMm: number): { x: number; y: number; deg: number } {
  const deg = t.rotate ?? 0;
  const r = (deg * Math.PI) / 180;
  const u = { x: Math.cos(r), y: Math.sin(r) };
  const down = { x: -u.y, y: u.x };
  const k = t.anchor === 'middle' ? 0.5 : t.anchor === 'end' ? 1 : 0;
  return {
    x: t.x + down.x * (t.size / 2) - u.x * widthMm * k,
    y: t.y + down.y * (t.size / 2) - u.y * widthMm * k,
    deg,
  };
}
