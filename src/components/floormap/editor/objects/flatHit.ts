/**
 * An outlet or switch is drawn over the furniture in front of it (27 nov), and its symbol is bigger than the
 * outlet itself so it can be hit zoomed out. That symbol must not take the click from the cabinet it stands
 * over: the flat thing wins inside its own footprint (plus a few pixels), elsewhere what stands there wins.
 */
import type { FloorMapShape } from '../../types';
import { shapeOutline } from '../geometry/outline';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { flatOnWall } from './objectSnap';
import { isUnifiedObjectShape } from './objectModel';

type P = { x: number; y: number };
/** How near the outlet's own footprint still counts as the outlet, in screen pixels. */
const OWN_REACH_PX = 4;

function distanceToOutline(p: P, pts: P[]): number {
  if (pointInPolygon(p, pts)) return 0;
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j], b = pts[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

export const isFlatOnWall = (s: FloorMapShape): boolean =>
  isUnifiedObjectShape(s) && !!s.wallRelative && flatOnWall(s, s.wallRelative);

/** The standing object under the pointer when a flat one's symbol was hit outside its footprint; else null. */
export function standingUnderFlat(p: P, hit: FloorMapShape, shapes: FloorMapShape[], zoom: number, planId: string | null): FloorMapShape | null {
  if (!isFlatOnWall(hit)) return null;
  const own = shapeOutline(hit);
  if (own && distanceToOutline(p, own) <= OWN_REACH_PX / (zoom || 1)) return null;
  let best: FloorMapShape | null = null;
  for (const s of shapes) {
    if (s.id === hit.id || s.locked || s.hidden || !isUnifiedObjectShape(s) || isFlatOnWall(s)) continue;
    if (planId && s.planId && s.planId !== planId) continue;
    const pts = shapeOutline(s);
    if (!pts || !pointInPolygon(p, pts)) continue;
    if (!best || (s.zIndex ?? 0) >= (best.zIndex ?? 0)) best = s;
  }
  return best;
}
