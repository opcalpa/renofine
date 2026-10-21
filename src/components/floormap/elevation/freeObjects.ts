/**
 * Free objects in the wall view (BACKLOG elevation-free-objects-and-section-lines,
 * step 1): what stands in the room but on no wall — a kitchen island, a
 * free-standing bath, a table — seen from the room toward the wall, projected
 * on the wall's line by position, not by wall id.
 *
 * Pure: shapes in, view boxes out, sorted far → near so the nearer draws on top.
 */

import type { FloorMapShape } from '../types';
import { getObjectDef, objectElevationMM, objectFootprintWorld, objectHeightMM, objectPlacement } from '../editor/objects/objectModel';
import { viewAlongMm } from './edgeRuns';
import { ceilingLineMM, isCeilingMounted, isLoweredCeiling } from '../editor/objects/ceilingHost';

type Pt = { x: number; y: number };

export interface FreeObjectInView {
  shape: FloorMapShape;
  leftMM: number;
  widthMM: number;
  heightMM: number;
  bottomMM: number;
  /** From the wall line to the object's nearest point (mm). */
  distanceMM: number;
  /** Its front (or back) faces the view; otherwise its side does, drawn as a plain box. */
  faceOn: boolean;
  /** Its back lies to the right in the view: where a stair climbs to. */
  backRight: boolean;
  /** Its own x and y (toward its front) in the view: rightward, and toward the viewer (an L stair is projected with them). */
  axes: { along: { x: number; y: number }; toward: { x: number; y: number } };
  /** Where the object itself begins relative to `leftMM` (≤ 0 when it reaches past the wall's start). */
  startMM: number;
  /** Hangs from the ceiling line (a lamp, a downlight, a spot track), this far down on a rod. */
  ceiling?: { pendantMM: number };
}

function inPolygon(pt: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

const positive = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null);

export function freeObjectsInView(
  shapes: FloorMapShape[],
  roomPoints: Pt[],
  edge: { start: Pt; end: Pt },
  inside: Pt,
  pxPerMm: number,
  planId: string | null | undefined,
  /** The room's ceiling here (the wall's height): what ceiling-mounted objects hang from. */
  ceilingMM = 2400,
): FreeObjectInView[] {
  if (roomPoints.length < 3) return [];
  const ex = edge.end.x - edge.start.x, ey = edge.end.y - edge.start.y;
  const el = Math.hypot(ex, ey) || 1;
  const u = { x: ex / el, y: ey / el };
  // The room side of the edge: distances are measured into the room.
  let n = { x: -u.y, y: u.x };
  if ((inside.x - edge.start.x) * n.x + (inside.y - edge.start.y) * n.y < 0) n = { x: -n.x, y: -n.y };
  const lengthMM = el / pxPerMm;
  // Within half the room's depth from this wall: what stands nearer the opposite wall belongs to that view.
  const depthMM = Math.max(...roomPoints.map((p) => ((p.x - edge.start.x) * n.x + (p.y - edge.start.y) * n.y) / pxPerMm));

  const out: FreeObjectInView[] = [];
  for (const s of shapes) {
    // What sits in another object on a wall is drawn with it; a downlight in a lowered ceiling is free.
    if (s.wallRelative?.wallId || (s.metadata?.host && !isCeilingMounted(s))) continue;
    if (planId && s.planId && s.planId !== planId) continue;
    const def = getObjectDef(s);
    const size = def ? objectFootprintWorld(s) : null;
    if (!def || !size) continue;
    const { center, rotation } = objectPlacement(s);
    if (!inPolygon(center, roomPoints)) continue;

    const r = (rotation * Math.PI) / 180;
    const ax = { x: Math.cos(r), y: Math.sin(r) };
    const ay = { x: -Math.sin(r), y: Math.cos(r) };
    const corners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([sx, sy]) => ({
      x: center.x + (ax.x * size.w * sx + ay.x * size.d * sy) / 2,
      y: center.y + (ax.y * size.w * sx + ay.y * size.d * sy) / 2,
    }));
    const along = corners.map((p) => viewAlongMm(edge, p, pxPerMm));
    const left = Math.max(0, Math.min(...along));
    const right = Math.min(lengthMM, Math.max(...along));
    if (right - left < 1) continue;
    const distanceMM = Math.min(...corners.map((p) => ((p.x - edge.start.x) * n.x + (p.y - edge.start.y) * n.y) / pxPerMm));
    if (distanceMM > depthMM / 2) continue;

    const heightMM = positive(s.metadata?.elevationHeight) ?? objectHeightMM(s) ?? def.dimensions.height;
    // A ceiling object hangs from the ceiling line; its own "height above the floor" would put it above the ceiling.
    const pendantMM = def.wallBehavior.mount === 'ceiling' ? positive(s.metadata?.pendantMM) ?? 0 : null;
    // In a lowered ceiling it hangs from the lowered ceiling's underside, not the room's.
    const ceiling = pendantMM !== null ? ceilingLineMM(s, shapes, () => ceilingMM, ceilingMM) : ceilingMM;
    out.push({
      shape: s,
      leftMM: left,
      widthMM: right - left,
      heightMM,
      bottomMM:
        pendantMM !== null
          ? Math.max(0, ceiling - pendantMM - heightMM)
          : (typeof s.metadata?.elevationBottom === 'number' ? (s.metadata.elevationBottom as number) : null) ?? objectElevationMM(s) ?? 0,
      distanceMM: Math.max(0, distanceMM),
      faceOn: Math.abs(ax.x * u.x + ax.y * u.y) >= Math.SQRT1_2,
      backRight: -(ay.x * u.x + ay.y * u.y) > 0,
      startMM: Math.min(...along) - left,
      axes: { along: { x: ax.x * u.x + ax.y * u.y, y: ay.x * u.x + ay.y * u.y }, toward: { x: ax.x * n.x + ax.y * n.y, y: ay.x * n.x + ay.y * n.y } },
      // A lowered ceiling is part of the ceiling itself: no fitting's cover on it.
      ...(pendantMM !== null && !isLoweredCeiling(s) ? { ceiling: { pendantMM } } : {}),
    });
  }
  return out.sort((a, b) => b.distanceMM - a.distanceMM);
}
