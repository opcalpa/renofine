/**
 * Where a room's name sits on the plan, and the box it takes there.
 *
 * The name goes in the room's widest free spot, the way an architect letters a plan: the middle of
 * a plain rectangle, but never on a partition (a shower wall standing in the bath) and never out
 * in the corner of an L. The same box is what wall dimensions keep clear of, so a length is never
 * written across a room's name (blind review 390 px, 21 okt: "5 200 mm" over "Hall").
 */
import { isOnBend } from './roundedCorners';
import { pointInPolygon } from './pointInPolygon';

type Point = { x: number; y: number };
type Segment = { a: Point; b: Point };
export type LabelBox = { x0: number; y0: number; x1: number; y1: number };

/** Room name size on screen, px, and about how wide one character of it is. */
export const ROOM_LABEL_FONT_PX = 13;
const CHAR_PX = 7.8;
/** Grid steps across the room's box when looking for the widest free spot. */
const STEPS = 24;
/** The plain middle stays unless a spot elsewhere has this much more room around it. */
const KEEP_MIDDLE = 0.85;

function distToSegment(p: Point, s: Segment): number {
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (s.a.x + t * dx), p.y - (s.a.y + t * dy));
}

/** Free room around a point: the distance to the nearest edge or partition, 0 outside. */
function clearance(p: Point, points: Point[], partitions: Segment[]): number {
  if (!pointInPolygon(p, points)) return 0;
  let d = Infinity;
  for (let i = 0; i < points.length; i++) d = Math.min(d, distToSegment(p, { a: points[i], b: points[(i + 1) % points.length] }));
  for (const s of partitions) d = Math.min(d, distToSegment(p, s));
  return d;
}

/** The partitions that stand in this room (an end or the middle inside it). */
export function partitionsIn(points: Point[], partitions: Segment[]): Segment[] {
  return partitions.filter((s) =>
    [s.a, s.b, { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }].some((p) => pointInPolygon(p, points)),
  );
}

/** The polygon's centre of area (the mean of its points when it has none). */
function areaCentroid(points: Point[]): Point {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const k = p.x * q.y - q.x * p.y;
    a += k;
    cx += (p.x + q.x) * k;
    cy += (p.y + q.y) * k;
  }
  if (Math.abs(a) < 1e-9) return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** The point the name is centred on. */
export function roomLabelAnchor(points: Point[], partitions: Segment[] = []): Point {
  // A rounded corner's arc is many points: their mean would pull the name towards it, so such a
  // room is weighed by its area instead (plain polygons keep the corners' mean they always had).
  const middle = points.some((_, i) => isOnBend(points, i)) ? areaCentroid(points) : { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  if (points.length < 3) return middle;
  const inside = partitionsIn(points, partitions);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  let best = middle, bestC = clearance(middle, points, inside);
  const middleC = bestC;
  for (let i = 1; i < STEPS; i++) {
    for (let j = 1; j < STEPS; j++) {
      const p = { x: x0 + (w * i) / STEPS, y: y0 + (h * j) / STEPS };
      const c = clearance(p, points, inside);
      if (c > bestC) { best = p; bestC = c; }
    }
  }
  return middleC >= KEEP_MIDDLE * bestC ? middle : best;
}

/** The name's lines as drawn: the name, and the area under it when shown. */
export function roomLabelLines(label: string): string[] {
  return label.split('\n');
}

/**
 * The box the name takes in world units at this zoom: centred on the anchor both ways (how the
 * plan letters it), plus a hand of air around it.
 */
export function roomLabelBox(anchor: Point, label: string, zoom: number): LabelBox {
  const lines = roomLabelLines(label);
  const half = (Math.max(...lines.map((l) => l.length)) * CHAR_PX) / 2 / zoom;
  const halfH = (lines.length * ROOM_LABEL_FONT_PX) / 2 / zoom;
  const pad = 3 / zoom;
  return { x0: anchor.x - half - pad, y0: anchor.y - halfH - pad, x1: anchor.x + half + pad, y1: anchor.y + halfH + pad };
}
