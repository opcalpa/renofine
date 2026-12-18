/**
 * "Rita eget objekt": turn an outline the user drew (a dragged rectangle or a
 * clicked polygon, world units) into a custom_box.
 *
 * The outline is expressed in a local frame — the host wall's frame when the
 * shape stands against a wall, the plan axes otherwise. The frame only changes
 * how the outline is DESCRIBED (rotation + centred footprint), never where it
 * is: rendering center + R(rotation)·footprint gives back exactly the drawn
 * points. Against a wall the object also gets a wallRelative row, so the wall
 * view shows it and it follows the wall when the wall moves.
 */

import { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { CUSTOM_BOX } from '../../objectLibrary/definitions/custom';
import { getWallGeometry } from '../../canvas/utils/wallCoordinates';
import { execute } from '../core/commands';
import { transaction } from '../core/executor';
import { mmToWorld, worldToMm } from '../core/units';
import { Point } from './objectModel';
import { objectCaptureMargin, placeObjectWithLinkage } from './placeObject';

/**
 * Default height of a drawn object: an 18 mm board lying flat, the most common
 * plywood/chipboard thickness ("Skiva, rita formen", diy-object-is-a-board).
 * Picking a material or a mount changes it; nothing already drawn is touched.
 */
export const DRAWN_OBJECT_HEIGHT_MM = 18;
/** Smallest side worth keeping; anything less is an accidental click. */
const MIN_SIDE_MM = 50;

export interface DrawnObjectGeometry {
  center: Point;
  rotation: number;
  wallRelative: NonNullable<FloorMapShape['wallRelative']> | null;
  widthMM: number;
  depthMM: number;
  /** Object-local outline in mm, or null when it is a plain rectangle. */
  footprint: Point[] | null;
}

interface Frame {
  origin: Point;
  u: Point;
  n: Point;
  rotation: number;
  wall: FloorMapShape | null;
}

const PLAN_FRAME: Frame = { origin: { x: 0, y: 0 }, u: { x: 1, y: 0 }, n: { x: 0, y: 1 }, rotation: 0, wall: null };

const toLocal = (p: Point, f: Frame): Point => {
  const dx = p.x - f.origin.x;
  const dy = p.y - f.origin.y;
  return { x: dx * f.u.x + dy * f.u.y, y: dx * f.n.x + dy * f.n.y };
};

/** Drop consecutive duplicates (a double-click lands twice) and a closing repeat. */
export function dedupeOutline(points: Point[], tolWorld: number): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > tolWorld) out.push(p);
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= tolWorld) out.pop();
  }
  return out;
}

/**
 * The wall the outline stands against: every point on one side of it, the
 * nearest edge within half the wall thickness + the capture margin, and the
 * outline overlapping the wall's length. Either side works — a negative
 * perpendicularOffset keeps the object on the side it was drawn.
 */
function findHostWall(points: Point[], captureWorld: number): Frame | null {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  const tol = mmToWorld(20);
  let best: { frame: Frame; gap: number } | null = null;
  for (const wall of shapes) {
    if (wall.type !== 'wall') continue;
    if (currentPlanId && wall.planId && wall.planId !== currentPlanId) continue;
    const g = getWallGeometry(wall);
    if (!g) continue;
    const frame: Frame = {
      origin: { x: g.x1, y: g.y1 },
      u: { x: g.unitX, y: g.unitY },
      n: { x: g.normalX, y: g.normalY },
      rotation: (g.angle * 180) / Math.PI,
      wall,
    };
    const local = points.map((p) => toLocal(p, frame));
    const xs = local.map((p) => p.x);
    const ys = local.map((p) => p.y);
    if (Math.max(...xs) <= 0 || Math.min(...xs) >= g.length) continue;
    const half = mmToWorld((wall.thicknessMM ?? 150) / 2);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    let gap: number | null = null;
    if (minY >= -tol) gap = minY;
    else if (maxY <= tol) gap = -maxY;
    if (gap === null || gap > half + captureWorld) continue;
    if (!best || gap < best.gap) best = { frame, gap };
  }
  return best?.frame ?? null;
}

export function drawnObjectGeometry(points: Point[]): DrawnObjectGeometry | null {
  const pts = dedupeOutline(points, mmToWorld(5));
  if (pts.length < 3) return null;
  const frame = findHostWall(pts, objectCaptureMargin()) ?? PLAN_FRAME;

  const local = pts.map((p) => toLocal(p, frame));
  const xs = local.map((p) => p.x);
  const ys = local.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const widthMM = Math.round(worldToMm(maxX - minX));
  const depthMM = Math.round(worldToMm(maxY - minY));
  if (widthMM < MIN_SIDE_MM || depthMM < MIN_SIDE_MM) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const center = {
    x: frame.origin.x + cx * frame.u.x + cy * frame.n.x,
    y: frame.origin.y + cx * frame.u.y + cy * frame.n.y,
  };
  const footprint = local.map((p) => ({
    x: Math.round(worldToMm(p.x - cx) * 10) / 10,
    y: Math.round(worldToMm(p.y - cy) * 10) / 10,
  }));
  const corner = (v: number, half: number) => Math.abs(Math.abs(v) - half) <= 1;
  const isRect =
    footprint.length === 4 &&
    footprint.every((p) => corner(p.x, widthMM / 2) && corner(p.y, depthMM / 2));

  const wallRelative = frame.wall
    ? {
        wallId: frame.wall.id,
        distanceFromWallStart: worldToMm(minX),
        perpendicularOffset: worldToMm(minY),
        width: widthMM,
        depth: depthMM,
        height: DRAWN_OBJECT_HEIGHT_MM,
        elevationBottom: 0,
      }
    : null;

  return {
    center,
    rotation: frame.rotation,
    wallRelative,
    widthMM,
    depthMM,
    footprint: isRect ? null : footprint,
  };
}

/** Commit a drawn outline as ONE undo step. Returns the new shape or null. */
export function placeDrawnObject(points: Point[]): FloorMapShape | null {
  const geometry = drawnObjectGeometry(points);
  if (!geometry) return null;
  return transaction('Rita eget objekt', () => {
    const placed = placeObjectWithLinkage(CUSTOM_BOX.id, {
      center: geometry.center,
      rotation: geometry.rotation,
      wallRelative: geometry.wallRelative,
    }, true);
    if (!placed) return null;
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === placed.id) ?? placed;
    execute('shape.update', {
      id: placed.id,
      updates: {
        metadata: {
          ...fresh.metadata,
          customWidthMM: geometry.widthMM,
          customDepthMM: geometry.depthMM,
          elevationHeight: DRAWN_OBJECT_HEIGHT_MM,
          elevationBottom: 0,
          ...(geometry.footprint ? { footprint: geometry.footprint } : {}),
        },
      },
    });
    return useFloorMapStore.getState().shapes.find((s) => s.id === placed.id) ?? null;
  });
}
