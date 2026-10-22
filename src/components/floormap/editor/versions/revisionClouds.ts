/**
 * Revision clouds: where on the sheet the changes between two versions sit, as an architect
 * draws them (Jossi's Layout rev A: one cloud around the corridor's changed wardrobes and door).
 * Pure. Changes close to each other share one cloud; what was removed or moved away keeps a
 * dashed outline where it used to be.
 */

import type { FloorMapShape } from '../../types';
import type { Bounds } from '../geometry/bounds';
import { shapeOutline } from '../geometry/outline';
import { openingPlacement, wallFrame } from '../geometry/openingGeometry';
import { partBounds, type PlanChange } from './planDiff';

type Point = { x: number; y: number };

export interface RevisionCloud {
  bounds: Bounds;
  /** The changes inside this cloud. */
  ids: string[];
}

const grow = (b: Bounds, by: number): Bounds => ({ minX: b.minX - by, minY: b.minY - by, maxX: b.maxX + by, maxY: b.maxY + by });
const union = (a: Bounds, b: Bounds): Bounds => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
});
const overlap = (a: Bounds, b: Bounds) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;

/**
 * One cloud per group of nearby changes, `pad` (world units) clear of what it surrounds. A moved
 * part's cloud holds both where it was and where it is.
 */
export function revisionClouds(
  changes: readonly PlanChange[],
  before: readonly FloorMapShape[],
  after: readonly FloorMapShape[],
  pad: number,
): RevisionCloud[] {
  let clouds: RevisionCloud[] = [];
  for (const c of changes) {
    const boxes = [c.before && partBounds(c.before, before), c.after && partBounds(c.after, after)].filter((b): b is Bounds => !!b);
    if (!boxes.length) continue;
    clouds.push({ bounds: grow(boxes.reduce(union), pad), ids: [c.id] });
  }
  // Merge until no two clouds touch: a merge can make a cloud reach a third.
  let merged = true;
  while (merged) {
    merged = false;
    const next: RevisionCloud[] = [];
    for (const cloud of clouds) {
      const hit = next.find((n) => overlap(n.bounds, cloud.bounds));
      if (hit) {
        hit.bounds = union(hit.bounds, cloud.bounds);
        hit.ids.push(...cloud.ids);
        merged = true;
      } else next.push({ bounds: { ...cloud.bounds }, ids: [...cloud.ids] });
    }
    clouds = next;
  }
  return clouds;
}

/** The outline a part had in `shapes`: a wall's body, an opening's gap in its wall, else its own outline. */
export function partOutline(shape: FloorMapShape, shapes: readonly FloorMapShape[]): Point[] | null {
  if (shape.type === 'wall') {
    const f = wallFrame(shape);
    if (!f) return null;
    const h = f.halfThickness;
    return [
      { x: f.a.x + f.n.x * h, y: f.a.y + f.n.y * h },
      { x: f.b.x + f.n.x * h, y: f.b.y + f.n.y * h },
      { x: f.b.x - f.n.x * h, y: f.b.y - f.n.y * h },
      { x: f.a.x - f.n.x * h, y: f.a.y - f.n.y * h },
    ];
  }
  if (shape.type === 'opening') {
    const wall = shapes.find((s) => s.id === shape.parentWallId);
    return wall ? openingPlacement(shape, wall)?.rect ?? null : null;
  }
  return shapeOutline(shape);
}

/** Dashed outlines of what is gone: removed parts, and where moved ones stood. */
export function goneOutlines(changes: readonly PlanChange[], before: readonly FloorMapShape[]): Point[][] {
  return changes
    .filter((c) => (c.change === 'removed' || c.change === 'moved') && c.before)
    .map((c) => partOutline(c.before!, before))
    .filter((o): o is Point[] => !!o && o.length >= 2);
}

/**
 * The scallops of a cloud around `b`: each edge cut into arcs about `arc` long that bulge outward.
 * Returned as [from, control, to] triples for quadratic curves, walking clockwise from the top left.
 */
export function cloudScallops(b: Bounds, arc: number): [Point, Point, Point][] {
  const corners: Point[] = [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY },
  ];
  const out: [Point, Point, Point][] = [];
  for (let i = 0; i < 4; i++) {
    const p = corners[i];
    const q = corners[(i + 1) % 4];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len === 0) continue;
    const n = Math.max(1, Math.round(len / arc));
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    // Clockwise in screen space (y down): outward is the edge direction turned left.
    const ox = uy;
    const oy = -ux;
    const step = len / n;
    for (let k = 0; k < n; k++) {
      const from = { x: p.x + ux * step * k, y: p.y + uy * step * k };
      const to = { x: p.x + ux * step * (k + 1), y: p.y + uy * step * (k + 1) };
      const bulge = step * 0.55;
      const control = { x: (from.x + to.x) / 2 + ox * bulge, y: (from.y + to.y) / 2 + oy * bulge };
      out.push([from, control, to]);
    }
  }
  return out;
}
