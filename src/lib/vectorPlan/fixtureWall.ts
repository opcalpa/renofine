/**
 * Which wall an imported fixture stands against, in the wall-relative form the
 * elevation view reads (mm along the wall, mm out from its centre line).
 *
 * A kitchen unit, a wardrobe or a bathtub drawn with its back to a wall is
 * hosted by that wall, exactly as if the user had dropped it there: it shows up
 * in the wall view and moves with the wall. A fixture standing free in the room
 * gets no host.
 */

import type { Fixture } from './fixtureShapes.ts';
import type { PlanWall } from './planWalls.ts';

export interface FixtureOnWall {
  wallIndex: number;
  /** Along the wall from (x1, y1) to the fixture's near end, mm. */
  distanceFromWallStart: number;
  /** From the wall's centre line to the fixture's back, signed along the wall's left normal, mm. */
  perpendicularOffset: number;
  width: number;
  depth: number;
  /** The wall's direction, degrees — what a wall-hosted object is rotated to. */
  rotationDeg: number;
}

/** Back to wall face: a drawn gap up to this is still "against the wall". */
const MAX_GAP_MM = 150;
/** The back may overlap the face line by this much (drawing tolerance). */
const MAX_OVERLAP_MM = 60;
const PARALLEL = Math.sin((5 * Math.PI) / 180);

export function hostWall(f: Fixture, walls: PlanWall[]): FixtureOnWall | null {
  const width = Math.max(f.w, f.h);
  const depth = Math.min(f.w, f.h);
  const axis = f.rotationDeg === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 };
  let best: FixtureOnWall | null = null;
  let bestGap = Infinity;
  walls.forEach((w, wallIndex) => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (L < 1) return;
    const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
    if (Math.abs(ux * axis.y - uy * axis.x) > PARALLEL) return;
    const along = (f.x - w.x1) * ux + (f.y - w.y1) * uy;
    const perp = (f.x - w.x1) * -uy + (f.y - w.y1) * ux;
    const gap = Math.abs(perp) - depth / 2 - w.thicknessMm / 2;
    if (gap > MAX_GAP_MM || gap < -MAX_OVERLAP_MM) return;
    const overlap = Math.min(along + width / 2, L) - Math.max(along - width / 2, 0);
    if (overlap < width / 2) return;
    if (Math.abs(gap) >= bestGap) return;
    bestGap = Math.abs(gap);
    best = {
      wallIndex,
      distanceFromWallStart: along - width / 2,
      perpendicularOffset: perp - depth / 2,
      width,
      depth,
      rotationDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
    };
  });
  return best;
}
