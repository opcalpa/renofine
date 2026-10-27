/**
 * Where another wall stands against the face in the wall view (Cowork F607): the shower's half wall
 * on the bath's long wall, a partition between two rooms. An architect's elevation shows it cut:
 * its two faces as lines up to its height. Read from the plan, never stored.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { isBoundary, isRailing } from '../utils/wallKind';
import { wallSideOf, type WallSideKey } from '../editor/geometry/wallSides';
import { viewAlongMm, type Pt } from './edgeRuns';

export interface WallJoint {
  wallId: string;
  /** mm from the view's left end to the joint's two faces. */
  fromMm: number;
  toMm: number;
  heightMM: number;
}

/** An end this close to the face's wall line stands on it (px; the welded T of wallGraph). */
const ON_LINE_PX = 1.5;

/**
 * The walls standing against `face` of the view's walls, on the side the view looks from, within the
 * view's length. `edge` is the view's line in plan px; `pxPerMm` the plan's scale.
 */
export function wallJointsInView(
  shapes: FloorMapShape[],
  viewWallIds: string[],
  side: WallSideKey,
  edge: { start: Pt; end: Pt },
  pxPerMm: number,
  lengthMm: number,
): WallJoint[] {
  const own = shapes.filter((s) => viewWallIds.includes(s.id) && s.type === 'wall');
  const out: WallJoint[] = [];
  for (const w of shapes) {
    if (w.type !== 'wall' || viewWallIds.includes(w.id) || isBoundary(w) || isRailing(w) || w.hidden) continue;
    const c = w.coordinates as LineCoordinates;
    if (typeof c?.x1 !== 'number') continue;
    for (const [at, away] of [[{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }], [{ x: c.x2, y: c.y2 }, { x: c.x1, y: c.y1 }]] as const) {
      const host = own.find((o) => onLine(at, o.coordinates as LineCoordinates) && wallSideOf(o, away) === side);
      if (!host) continue;
      const mid = viewAlongMm(edge, at, pxPerMm);
      const half = (w.thicknessMM ?? 100) / 2;
      // Across the view a wall meeting at an angle is wider by 1/sin: read where its faces cross the edge.
      const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
      const eL = Math.hypot(edge.end.x - edge.start.x, edge.end.y - edge.start.y) || 1;
      const sin = Math.abs(((c.x2 - c.x1) * (edge.end.y - edge.start.y) - (c.y2 - c.y1) * (edge.end.x - edge.start.x)) / (L * eL));
      const w2 = half / Math.max(sin, 0.2);
      if (mid + w2 <= 0 || mid - w2 >= lengthMm) continue;
      out.push({ wallId: w.id, fromMm: Math.max(0, mid - w2), toMm: Math.min(lengthMm, mid + w2), heightMM: w.heightMM ?? 2400 });
      break;
    }
  }
  return out.sort((a, b) => a.fromMm - b.fromMm);
}

function onLine(p: Pt, c: LineCoordinates): boolean {
  const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
  const L2 = dx * dx + dy * dy;
  if (!L2) return false;
  const t = ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / L2;
  if (t <= 0.001 || t >= 0.999) return false;
  return Math.hypot(p.x - (c.x1 + dx * t), p.y - (c.y1 + dy * t)) <= ON_LINE_PX;
}
