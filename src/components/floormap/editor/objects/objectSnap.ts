/**
 * Object-to-object snapping and the blue distance guides (SmartDraw pattern).
 *
 * Wall-hosted objects live on a line: along their wall an edge snaps to the
 * next unit's edge or to the face of the wall at the corner, and the guides
 * read the gap to whatever is beside each end ("120 mm" to the fridge, "0"
 * means flush and is not drawn). Free objects snap their box edges to other
 * objects' edges and to wall faces, with a guide to the nearest thing in each
 * direction — "how far is the sofa from the wall" answered while dragging.
 *
 * Everything is mm on the wall line and world units on the plan; the caller
 * passes the snap threshold already converted (a fixed number of screen px).
 */

import { FloorMapShape } from '../../types';
import { SnapGuideLine } from '../state/uiStore';
import { worldPerMm } from '../core/units';
import {
  Point,
  isUnifiedObjectShape,
  objectFootprintWorld,
  objectPlacement,
  wallEndInsetsMM,
  wallHalfThicknessMM,
} from './objectModel';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;
type Line = { x1: number; y1: number; x2: number; y2: number };

const fmt = (mm: number) => `${Math.round(mm).toLocaleString('sv-SE')} mm`;

/** Objects on the same wall whose height overlaps — an upper cabinet does not block a base unit. */
export function wallNeighbours(selfId: string, rel: WallRel, shapes: FloorMapShape[]): WallRel[] {
  const band = (r: WallRel) => {
    const bottom = r.elevationBottom ?? 0;
    return [bottom, bottom + (r.height || Infinity)] as const;
  };
  const [lo, hi] = band(rel);
  return shapes
    .filter((s) => s.id !== selfId && s.wallRelative?.wallId === rel.wallId && s.type !== 'opening')
    .map((s) => s.wallRelative!)
    .filter((r) => {
      const [b, t] = band(r);
      return b < hi && t > lo;
    });
}

interface WallFrame {
  wall: FloorMapShape;
  line: Line;
  ux: number;
  uy: number;
  lengthMm: number;
  insets: { start: number; end: number };
}

function wallFrame(wallId: string, shapes: FloorMapShape[]): WallFrame | null {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const line = wall?.coordinates as Line | undefined;
  if (!wall || typeof line?.x1 !== 'number') return null;
  const L = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  if (L === 0) return null;
  return {
    wall,
    line,
    ux: (line.x2 - line.x1) / L,
    uy: (line.y2 - line.y1) / L,
    lengthMm: L / worldPerMm(),
    insets: wallEndInsetsMM(wall, shapes.filter((s) => s.type === 'wall')),
  };
}

/** World point at `alongMm` along the wall and `perpMm` out along its left normal. */
function onWall(f: WallFrame, alongMm: number, perpMm: number): Point {
  const ppm = worldPerMm();
  return {
    x: f.line.x1 + f.ux * alongMm * ppm - f.uy * perpMm * ppm,
    y: f.line.y1 + f.uy * alongMm * ppm + f.ux * perpMm * ppm,
  };
}

/**
 * The gap an object stands in on its wall, mm along it: from the nearest unit
 * (or the corner face) before it to the nearest after it. A resize stops at
 * these, so a cabinet grows up to its neighbour, never into it.
 */
export function wallGapAround(selfId: string, rel: WallRel, shapes: FloorMapShape[]): { lo: number; hi: number } | null {
  const f = wallFrame(rel.wallId, shapes);
  if (!f) return null;
  const { left, right } = obstacles(f, wallNeighbours(selfId, rel, shapes), rel.distanceFromWallStart, rel.distanceFromWallStart + rel.width);
  return { lo: left, hi: right };
}

/** What stands beside an interval on the wall: the nearest edge on each side, mm along the wall. */
function obstacles(f: WallFrame, neighbours: WallRel[], start: number, end: number) {
  let left = f.insets.start;
  let right = f.lengthMm - f.insets.end;
  for (const n of neighbours) {
    const nEnd = n.distanceFromWallStart + n.width;
    if (nEnd <= start + 1) left = Math.max(left, nEnd);
    if (n.distanceFromWallStart >= end - 1) right = Math.min(right, n.distanceFromWallStart);
  }
  return { left, right };
}

/**
 * Guides for a wall-hosted object: the gap from each end to the next unit or
 * the corner face, drawn along the object's front.
 */
export function alongWallGuides(selfId: string, rel: WallRel, shapes: FloorMapShape[]): SnapGuideLine[] {
  const f = wallFrame(rel.wallId, shapes);
  if (!f) return [];
  const start = rel.distanceFromWallStart;
  const end = start + rel.width;
  const { left, right } = obstacles(f, wallNeighbours(selfId, rel, shapes), start, end);
  // The front edge: away from the wall on whichever side the object stands.
  const front = rel.perpendicularOffset + rel.depth / 2 < 0 ? rel.perpendicularOffset : rel.perpendicularOffset + rel.depth;
  const guides: SnapGuideLine[] = [];
  if (start - left >= 1) {
    guides.push({ from: onWall(f, left, front), to: onWall(f, start, front), distanceLabel: fmt(start - left), kind: 'distance' });
  }
  if (right - end >= 1) {
    guides.push({ from: onWall(f, end, front), to: onWall(f, right, front), distanceLabel: fmt(right - end), kind: 'distance' });
  }
  return guides;
}

/**
 * Snap a wall-hosted object's position along its wall: its start or end
 * meets a neighbour's edge or the corner face when within `thresholdMm`.
 * Returns the snapped start (mm), unchanged when nothing is near.
 */
export function snapAlongWall(selfId: string, rel: WallRel, shapes: FloorMapShape[], thresholdMm: number): number {
  const f = wallFrame(rel.wallId, shapes);
  if (!f) return rel.distanceFromWallStart;
  const start = rel.distanceFromWallStart;
  const w = rel.width;
  const edges = [f.insets.start, f.lengthMm - f.insets.end];
  for (const n of wallNeighbours(selfId, rel, shapes)) {
    edges.push(n.distanceFromWallStart, n.distanceFromWallStart + n.width);
  }
  let best = start;
  let bestD = thresholdMm;
  for (const e of edges) {
    for (const candidate of [e, e - w]) {
      const d = Math.abs(candidate - start);
      if (d < bestD) {
        bestD = d;
        best = candidate;
      }
    }
  }
  return Math.max(f.insets.start, Math.min(f.lengthMm - f.insets.end - w, best));
}

/**
 * Snap one moving edge of a wall-hosted object (a resize handle) to the edges
 * beside it. `edgeMm` is where the pointer puts the edge along the wall.
 */
export function snapWallEdge(
  selfId: string,
  rel: WallRel,
  shapes: FloorMapShape[],
  edgeMm: number,
  thresholdMm: number
): { edge: number; snapped: boolean } {
  const f = wallFrame(rel.wallId, shapes);
  if (!f) return { edge: edgeMm, snapped: false };
  const lo = f.insets.start;
  const hi = f.lengthMm - f.insets.end;
  const edges = [lo, hi];
  for (const n of wallNeighbours(selfId, rel, shapes)) {
    edges.push(n.distanceFromWallStart, n.distanceFromWallStart + n.width);
  }
  let best = edgeMm;
  let bestD = thresholdMm;
  for (const e of edges) {
    const d = Math.abs(e - edgeMm);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return { edge: Math.max(lo, Math.min(hi, best)), snapped: best !== edgeMm };
}

/** Axis-aligned box of an object at a given centre (its rotation included). */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** A wall's faces only count across its thickness — its ends are not edges to line up with. */
  facesOn?: 'x' | 'y';
}

function boxAt(shape: FloorMapShape, center: Point): Box | null {
  const fp = objectFootprintWorld(shape);
  if (!fp) return null;
  const rad = (objectPlacement(shape).rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const hw = (fp.w * cos + fp.d * sin) / 2;
  const hh = (fp.w * sin + fp.d * cos) / 2;
  return { minX: center.x - hw, minY: center.y - hh, maxX: center.x + hw, maxY: center.y + hh };
}

/** Wall faces as axis-aligned boxes (only near-axis walls; a slanted wall has no clean face to snap to). */
function wallBoxes(shapes: FloorMapShape[]): Box[] {
  const ppm = worldPerMm();
  const out: Box[] = [];
  for (const s of shapes) {
    if (s.type !== 'wall') continue;
    const c = s.coordinates as Line;
    if (typeof c?.x1 !== 'number') continue;
    const half = wallHalfThicknessMM(s) * ppm;
    if (Math.abs(c.y1 - c.y2) < 0.5) {
      out.push({ minX: Math.min(c.x1, c.x2), maxX: Math.max(c.x1, c.x2), minY: c.y1 - half, maxY: c.y1 + half, facesOn: 'y' });
    } else if (Math.abs(c.x1 - c.x2) < 0.5) {
      out.push({ minX: c.x1 - half, maxX: c.x1 + half, minY: Math.min(c.y1, c.y2), maxY: Math.max(c.y1, c.y2), facesOn: 'x' });
    }
  }
  return out;
}

/**
 * Free (not wall-hosted) object: snap its box edges to other objects' edges
 * and to wall faces, then read the distance to the nearest thing on each
 * side. Returns the adjusted centre and the guides to draw.
 */
export function snapFreeObject(
  shape: FloorMapShape,
  center: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  thresholdWorld: number
): { center: Point; guides: SnapGuideLine[] } {
  const box = boxAt(shape, center);
  if (!box) return { center, guides: [] };
  const onPlan = shapes.filter((s) => !planId || !s.planId || s.planId === planId);
  const others: Box[] = [
    ...onPlan
      .filter((s) => s.id !== shape.id && isUnifiedObjectShape(s))
      .map((s) => boxAt(s, objectPlacement(s).center))
      .filter((b): b is Box => !!b),
    ...wallBoxes(onPlan),
  ];

  // Per axis, the smallest shift that puts one of our edges on one of theirs,
  // among boxes that overlap us on the other axis (beside us, not far away).
  const near = thresholdWorld * 4;
  const shiftFor = (axis: 'x' | 'y') => {
    const [min, max, oMin, oMax] = axis === 'x' ? ['minX', 'maxX', 'minY', 'maxY'] as const : ['minY', 'maxY', 'minX', 'maxX'] as const;
    let best = 0;
    let bestD = thresholdWorld;
    for (const o of others) {
      if (o.facesOn && o.facesOn !== axis) continue;
      if (o[oMax] < box[oMin] - near || o[oMin] > box[oMax] + near) continue;
      for (const mine of [box[min], box[max]]) {
        for (const theirs of [o[min], o[max]]) {
          const d = theirs - mine;
          if (Math.abs(d) < bestD) {
            bestD = Math.abs(d);
            best = d;
          }
        }
      }
    }
    return best;
  };
  const dx = shiftFor('x');
  const dy = shiftFor('y');
  const snapped = { x: center.x + dx, y: center.y + dy };
  const b = { minX: box.minX + dx, maxX: box.maxX + dx, minY: box.minY + dy, maxY: box.maxY + dy };

  // Distance guides: from the middle of each side to the nearest box straight ahead.
  const ppm = worldPerMm();
  const reach = 3000 * ppm;
  const midX = (b.minX + b.maxX) / 2;
  const midY = (b.minY + b.maxY) / 2;
  const guides: SnapGuideLine[] = [];
  const ahead = (dir: 'left' | 'right' | 'up' | 'down') => {
    let dist = Infinity;
    for (const o of others) {
      const facing =
        dir === 'left' || dir === 'right' ? o.minY < midY && o.maxY > midY : o.minX < midX && o.maxX > midX;
      if (!facing) continue;
      const d =
        dir === 'left' ? b.minX - o.maxX : dir === 'right' ? o.minX - b.maxX : dir === 'up' ? b.minY - o.maxY : o.minY - b.maxY;
      if (d >= -0.01 && d < dist) dist = Math.max(0, d);
    }
    if (!(dist >= 1 * ppm && dist <= reach)) return;
    const from =
      dir === 'left' ? { x: b.minX, y: midY } : dir === 'right' ? { x: b.maxX, y: midY } : dir === 'up' ? { x: midX, y: b.minY } : { x: midX, y: b.maxY };
    const to =
      dir === 'left' ? { x: b.minX - dist, y: midY } : dir === 'right' ? { x: b.maxX + dist, y: midY } : dir === 'up' ? { x: midX, y: b.minY - dist } : { x: midX, y: b.maxY + dist };
    guides.push({ from, to, distanceLabel: fmt(dist / ppm), kind: 'distance' });
  };
  (['left', 'right', 'up', 'down'] as const).forEach(ahead);
  return { center: snapped, guides };
}
