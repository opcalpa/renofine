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
/** A name is about three times as wide as it is high: room beside it counts for a third of room above or below. */
const WIDE = 0.35;
const squeeze = (p: Point): Point => ({ x: p.x * WIDE, y: p.y });

function clearance(p: Point, points: Point[], partitions: Segment[], boxes: Point[][] = []): number {
  if (!pointInPolygon(p, points) || boxes.some((b) => pointInPolygon(p, b))) return 0;
  // Only what stands in the room is weighed by the name's shape; a plain room keeps its middle.
  let d = Infinity;
  for (let i = 0; i < points.length; i++) d = Math.min(d, distToSegment(p, { a: points[i], b: points[(i + 1) % points.length] }));
  for (const s of partitions) d = Math.min(d, distToSegment(p, s));
  for (const b of boxes) for (const s of edgesOf(b)) d = Math.min(d, distToSegment(squeeze(p), { a: squeeze(s.a), b: squeeze(s.b) }));
  return d;
}

/** A box's four sides. */
export const edgesOf = (box: Point[]): Segment[] => box.map((a, i) => ({ a, b: box[(i + 1) % box.length] }));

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
export function roomLabelAnchor(points: Point[], partitions: Segment[] = [], boxes: Point[][] = []): Point {
  // A rounded corner's arc is many points: their mean would pull the name towards it, so such a
  // room is weighed by its area instead (plain polygons keep the corners' mean they always had).
  const middle = points.some((_, i) => isOnBend(points, i)) ? areaCentroid(points) : { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  if (points.length < 3) return middle;
  const inside = partitionsIn(points, partitions);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  let best = middle, bestC = clearance(middle, points, inside, boxes);
  const middleC = bestC;
  for (let i = 1; i < STEPS; i++) {
    for (let j = 1; j < STEPS; j++) {
      const p = { x: x0 + (w * i) / STEPS, y: y0 + (h * j) / STEPS };
      const c = clearance(p, points, inside, boxes);
      if (c > bestC) { best = p; bestC = c; }
    }
  }
  return middleC >= KEEP_MIDDLE * bestC ? middle : best;
}

/** The name's lines as drawn: the name, and the area under it when shown. */
export function roomLabelLines(label: string): string[] {
  return label.split('\n');
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
/**
 * A line's width in screen px at the name's size, as Konva letters it (its default Arial). Measured where a canvas
 * exists; the old per-character guess elsewhere (unit tests). Capitals run wider than the guess: "BADRUM" is 54 px, not 47.
 */
export function roomLabelLinePx(line: string, fontPx = ROOM_LABEL_FONT_PX): number {
  if (measureCtx === undefined) measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  if (!measureCtx) return line.length * CHAR_PX * (fontPx / ROOM_LABEL_FONT_PX);
  measureCtx.font = `${fontPx}px Arial`;
  return measureCtx.measureText(line).width;
}

const widestPx = (lines: string[]) => Math.max(...lines.map((l) => roomLabelLinePx(l)));

/** The free run across the room through the anchor, sideways and up-down, in world units. */
export type LabelSpan = { w: number; h: number };

/** How far from p a ray in direction d runs before it meets an edge or a partition. */
function run(p: Point, d: Point, segments: Segment[]): number {
  let best = Infinity;
  for (const s of segments) {
    const ex = s.b.x - s.a.x, ey = s.b.y - s.a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((s.a.x - p.x) * ey - (s.a.y - p.y) * ex) / den;
    const u = ((s.a.x - p.x) * d.y - (s.a.y - p.y) * d.x) / den;
    if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
  }
  return best;
}

/** The room's free width and height through its label's anchor. */
export function roomLabelSpan(points: Point[], anchor: Point, partitions: Segment[] = [], wallFaces: Segment[] = []): LabelSpan {
  const segs: Segment[] = [...points.map((a, i) => ({ a, b: points[(i + 1) % points.length] })), ...partitionsIn(points, partitions), ...wallFaces];
  const w = run(anchor, { x: 1, y: 0 }, segs) + run(anchor, { x: -1, y: 0 }, segs);
  const h = run(anchor, { x: 0, y: 1 }, segs) + run(anchor, { x: 0, y: -1 }, segs);
  return { w: Number.isFinite(w) ? w : Infinity, h: Number.isFinite(h) ? h : Infinity };
}

/**
 * The spot moved to the middle of the free run through it, both ways: a name is centred on its anchor, so an anchor
 * off the middle of a narrow run sends the name's end under a wall.
 */
export function centredInRun(points: Point[], anchor: Point, partitions: Segment[] = [], wallFaces: Segment[] = []): Point {
  // Sideways only: the name is wide and low, and a move up or down could carry it into what stands beside the run.
  const segs: Segment[] = [...points.map((a, i) => ({ a, b: points[(i + 1) % points.length] })), ...partitionsIn(points, partitions), ...wallFaces];
  const r = run(anchor, { x: 1, y: 0 }, segs), l = run(anchor, { x: -1, y: 0 }, segs);
  if (!Number.isFinite(r) || !Number.isFinite(l)) return anchor;
  const moved = { x: anchor.x + (r - l) / 2, y: anchor.y };
  return pointInPolygon(moved, points) ? moved : anchor;
}

/** The smallest a name is lettered before it turns (8 px of 13): smaller is not read on a screen. */
export const ROOM_LABEL_MIN_SCALE = 8 / ROOM_LABEL_FONT_PX;

/**
 * How a name fits its room at this zoom: full size when it fits across, else smaller down to a limit, else turned along
 * a room that is taller than wide (kort room-label-fits-narrow-room: the 1.1 m bath read "ADRUM", "KAPPRUM" ran into the
 * wall). With no span it is drawn as always.
 */
export function roomLabelFit(label: string, zoom: number, span?: LabelSpan): { scale: number; vertical: boolean } {
  if (!span) return { scale: 1, vertical: false };
  const lines = roomLabelLines(label);
  const w = widestPx(lines) / zoom;
  const h = (lines.length * ROOM_LABEL_FONT_PX) / zoom;
  const air = 8 / zoom;
  const across = Math.min(1, (span.w - air) / w, (span.h - air) / h);
  if (across >= ROOM_LABEL_MIN_SCALE) return { scale: across, vertical: false };
  const along = Math.min(1, (span.h - air) / w, (span.w - air) / h);
  if (span.h > span.w && along > across) return { scale: Math.max(along, ROOM_LABEL_MIN_SCALE), vertical: true };
  return { scale: ROOM_LABEL_MIN_SCALE, vertical: false };
}

/**
 * The box the name takes in world units at this zoom: centred on the anchor both ways (how the
 * plan letters it), plus a hand of air around it. Sized and turned as the plan letters it (roomLabelFit).
 */
export function roomLabelBox(anchor: Point, label: string, zoom: number, span?: LabelSpan): LabelBox {
  const lines = roomLabelLines(label);
  const { scale, vertical } = roomLabelFit(label, zoom, span);
  let half = (widestPx(lines) * scale) / 2 / zoom;
  let halfH = (lines.length * ROOM_LABEL_FONT_PX * scale) / 2 / zoom;
  if (vertical) [half, halfH] = [halfH, half];
  const pad = 3 / zoom;
  return { x0: anchor.x - half - pad, y0: anchor.y - halfH - pad, x1: anchor.x + half + pad, y1: anchor.y + halfH + pad };
}
