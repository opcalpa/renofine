/**
 * Fodret i väggvyn (domen 8 dec § 3): a hairline contour at the foder's width round the opening, on the side the view
 * looks at. A door's foder stops at the floor; a window's goes round. Not drawn in the plan: it does not show from
 * above at that scale.
 */

import type { FloorMapShape } from '../types';
import { hasSill } from '../editor/geometry/openingGeometry';
import { trimOf } from '../editor/geometry/openingTrim';

/** The contour's points in screen units (a closed window frame or an open door frame), or null for no foder. */
export function trimContour(
  opening: FloorMapShape,
  shapes: FloorMapShape[],
  side: 'front' | 'back',
  box: { x: number; y: number; w: number; h: number },
  scale: number,
): { points: number[]; closed: boolean } | null {
  const { trim } = trimOf(opening, shapes);
  const widthMM = side === 'back' && trim.back ? trim.back.widthMM : trim.widthMM;
  if (widthMM <= 0) return null;
  const f = widthMM * scale;
  const { x, y, w, h } = box;
  if (hasSill(opening.openingKind ?? 'door')) {
    return { points: [x - f, y - f, x + w + f, y - f, x + w + f, y + h + f, x - f, y + h + f], closed: true };
  }
  return { points: [x - f, y + h, x - f, y - f, x + w + f, y - f, x + w + f, y + h], closed: false };
}
