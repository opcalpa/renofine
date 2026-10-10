/**
 * An object's four measurements (width, depth, height, bottom above the
 * floor) read and written the same way from every view: the plan's selection
 * row, the details panel, and later the resize handles.
 *
 * Library objects keep their size in metadata (customWidthMM/customDepthMM,
 * elevationHeight/elevationBottom); a wall-hosted one also mirrors it in
 * wallRelative, which the wall view reads. Older wall-view symbols only have
 * wallRelative. A size change on a wall-hosted object keeps its back on the
 * wall and its start end where it was, and re-derives the plan position, so
 * the plan, the wall view and 3D agree after one undo step.
 */

import { FloorMapShape } from '../../types';
import {
  isUnifiedObjectShape,
  objectDimensionsMM,
  objectElevationMM,
  objectFootprintMM,
  objectHeightMM,
  objectVerticalUpdates,
  worldFromWallRelative,
} from './objectModel';
import { worldPerMm } from '../core/units';

export interface ObjectSize {
  width: number;
  depth: number | null;
  height: number | null;
  bottom: number | null;
}

export const MIN_OBJECT_MM = 50;

export function objectSize(shape: FloorMapShape): ObjectSize | null {
  if (isUnifiedObjectShape(shape)) {
    const dims = objectDimensionsMM(shape);
    if (!dims) return null;
    return {
      width: dims.width,
      depth: dims.depth,
      height: objectHeightMM(shape),
      bottom: objectElevationMM(shape),
    };
  }
  const rel = shape.wallRelative;
  if (!rel) return null;
  return {
    width: rel.width,
    depth: rel.depth ?? null,
    height: rel.height ?? null,
    bottom: rel.elevationBottom ?? 0,
  };
}

/**
 * Where a wall-hosted object starts after a width change: the end nearer a
 * corner of its wall stays put, so a cabinet in the corner stays in the
 * corner whichever way the wall happens to run.
 */
function anchoredStart(
  rel: NonNullable<FloorMapShape['wallRelative']>,
  width: number,
  shapes: FloorMapShape[]
): number {
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return rel.distanceFromWallStart;
  const wallMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  const gapStart = rel.distanceFromWallStart;
  const gapEnd = wallMm - (rel.distanceFromWallStart + rel.width);
  return gapEnd < gapStart ? rel.distanceFromWallStart + rel.width - width : rel.distanceFromWallStart;
}

/** The shape updates for new measurements, or null when nothing changes. */
export function objectSizeUpdates(
  shape: FloorMapShape,
  next: Partial<ObjectSize>,
  shapes: FloorMapShape[]
): Partial<FloorMapShape> | null {
  const current = objectSize(shape);
  if (!current) return null;
  const width = next.width ?? current.width;
  const depth = next.depth ?? current.depth;
  const changedPlan = width !== current.width || (depth != null && depth !== current.depth);
  const changedHeight = next.height != null && next.height !== current.height;
  const changedBottom = next.bottom != null && next.bottom !== current.bottom;
  if (!changedPlan && !changedHeight && !changedBottom) return null;

  if (!isUnifiedObjectShape(shape)) {
    return {
      wallRelative: {
        ...shape.wallRelative!,
        distanceFromWallStart: anchoredStart(shape.wallRelative!, width, shapes),
        width,
        ...(depth != null ? { depth } : {}),
        ...(changedHeight ? { height: next.height! } : {}),
        ...(changedBottom ? { elevationBottom: next.bottom! } : {}),
      },
    };
  }

  let updates: Partial<FloorMapShape> = changedHeight || changedBottom
    ? objectVerticalUpdates(shape, {
        ...(changedHeight ? { heightMM: next.height! } : {}),
        ...(changedBottom ? { elevationMM: next.bottom! } : {}),
      })
    : {};
  if (!changedPlan) return updates;

  const metadata = { ...shape.metadata, ...updates.metadata };
  const footprint = objectFootprintMM(shape);
  metadata.customWidthMM = width;
  if (depth != null) metadata.customDepthMM = depth;
  // A drawn outline (an L-shaped sofa) stretches with its bounding box.
  if (footprint && depth != null) {
    const sx = width / current.width;
    const sy = depth / (current.depth || depth);
    metadata.footprint = footprint.map((p) => ({ x: p.x * sx, y: p.y * sy }));
  }
  updates = { ...updates, metadata };

  const rel = updates.wallRelative ?? shape.wallRelative;
  if (rel) {
    const wallRelative = {
      ...rel,
      distanceFromWallStart: anchoredStart(rel, width, shapes),
      width,
      ...(depth != null ? { depth } : {}),
    };
    updates.wallRelative = wallRelative;
    const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
    const placed = wall ? worldFromWallRelative(wallRelative, wall) : null;
    if (placed) {
      metadata.placementX = placed.center.x;
      metadata.placementY = placed.center.y;
      updates.coordinates = {
        points: [
          { x: placed.center.x, y: placed.center.y },
          { x: placed.center.x + 1, y: placed.center.y + 1 },
        ],
      };
    }
  }
  return updates;
}

/**
 * Where a copy of a wall-hosted object goes: edge to edge beside it on the
 * same wall, at the same height — the next cabinet in the row. Tries the
 * first free slot to the right (past any units already standing there), then
 * to the left. Null when the wall has no room for it either way.
 */
export function wallNeighbourSlot(
  shape: FloorMapShape,
  shapes: FloorMapShape[]
): NonNullable<FloorMapShape['wallRelative']> | null {
  const rel = shape.wallRelative;
  if (!rel) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return null;
  const wallMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / worldPerMm();
  const band = (r: NonNullable<FloorMapShape['wallRelative']>) => {
    const bottom = r.elevationBottom ?? 0;
    return [bottom, bottom + (r.height || Infinity)] as const;
  };
  const [lo, hi] = band(rel);
  // Units on the same wall whose height overlaps: an upper cabinet does not
  // block a base cabinet below it.
  const neighbours = shapes
    .filter((s) => s.id !== shape.id && s.wallRelative?.wallId === rel.wallId)
    .map((s) => s.wallRelative!)
    .filter((r) => {
      const [b, t] = band(r);
      return b < hi && t > lo;
    });
  const EPS = 1;
  const blocker = (start: number) =>
    neighbours.find(
      (r) => r.distanceFromWallStart < start + rel.width - EPS && r.distanceFromWallStart + r.width > start + EPS
    );
  let right = rel.distanceFromWallStart + rel.width;
  for (let b = blocker(right); b && right + rel.width <= wallMm + EPS; b = blocker(right)) {
    right = b.distanceFromWallStart + b.width;
  }
  if (right + rel.width <= wallMm + EPS && !blocker(right)) return { ...rel, distanceFromWallStart: right };
  let left = rel.distanceFromWallStart - rel.width;
  for (let b = blocker(left); b && left >= -EPS; b = blocker(left)) {
    left = b.distanceFromWallStart - rel.width;
  }
  if (left >= -EPS && !blocker(left)) return { ...rel, distanceFromWallStart: Math.max(0, left) };
  return null;
}

/** An object the details panel opens for: a library object or a wall-view symbol. */
export function isSizedObject(shape: FloorMapShape): boolean {
  return shape.type !== 'wall' && shape.type !== 'opening' && shape.type !== 'room' && objectSize(shape) != null;
}
