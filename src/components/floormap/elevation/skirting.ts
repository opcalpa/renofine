/**
 * The room's skirting as the wall view draws it: the takeoff's runs along a
 * wall (mm from the wall's start, past doors, units on the floor and faces
 * set to "no skirting here"), re-expressed along the view's own edge, which
 * may start elsewhere and run the other way than the wall.
 *
 * One model, three projections: the takeoff counts these runs, 3D builds them
 * and the wall view draws them, so the metres and the drawing never differ.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import type { FaceTakeoff } from '../editor/takeoff/roomTakeoff';

type Pt = { x: number; y: number };

/**
 * Runs [from, to] in mm along `edge` (from its start), for the faces on
 * `wallIds`. Coordinates in world units; `pixelsPerMm` converts.
 */
export function skirtingInView(
  faces: FaceTakeoff[],
  walls: FloorMapShape[],
  wallIds: string[],
  edge: { start: Pt; end: Pt },
  pixelsPerMm: number,
): Array<[number, number]> {
  const ex = edge.end.x - edge.start.x;
  const ey = edge.end.y - edge.start.y;
  const len = Math.hypot(ex, ey);
  if (len === 0 || pixelsPerMm <= 0) return [];
  const ux = ex / len, uy = ey / len;
  const lengthMm = len / pixelsPerMm;
  const along = (p: Pt) => ((p.x - edge.start.x) * ux + (p.y - edge.start.y) * uy) / pixelsPerMm;
  const out: Array<[number, number]> = [];
  for (const face of faces) {
    if (!wallIds.includes(face.wallId)) continue;
    const wall = walls.find((w) => w.id === face.wallId);
    const c = wall?.coordinates as LineCoordinates | undefined;
    if (!c || typeof c.x1 !== 'number') continue;
    const wl = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (wl === 0) continue;
    const at = (mm: number) => ({ x: c.x1 + ((c.x2 - c.x1) / wl) * mm * pixelsPerMm, y: c.y1 + ((c.y2 - c.y1) / wl) * mm * pixelsPerMm });
    for (const [a, b] of face.skirtingRuns) {
      const p = along(at(a)), q = along(at(b));
      const from = Math.max(0, Math.min(p, q));
      const to = Math.min(lengthMm, Math.max(p, q));
      if (to - from >= 5) out.push([from, to]);
    }
  }
  return out.sort((x, y) => x[0] - y[0]);
}
