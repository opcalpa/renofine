/**
 * An inside corner is a snap target (dom 7 dec § 1, docs/beslut-fable-2026-12-07-horn-spis-och-foto-till-platsbygge.md):
 * two faces meeting square in the room — wall against wall (a room's convex vertex), or a wall against a chimney
 * breast standing on it. A thing let go near one stands edge to edge against both; a sort with a corner form
 * (the open fireplace) takes it there and goes straight again away from it.
 *
 * Pure: shapes in, a place out. Points are world units, sizes and reaches mm. The placement rule (`settleMove`)
 * calls `cornerFit` after the wall snap.
 */
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { getObjectDef, objectDimensionsMM, objectPlacement } from './objectModel';
import { FIREPLACE_CORNER_ID, FIREPLACE_ID, fireplaceFootprintMM } from './hearth';
import { worldPerMm } from '../core/units';

type Point = { x: number; y: number };

export interface InsideCorner {
  at: Point;
  /** The two faces' directions away from the corner, unit, square to each other; the room lies between them. */
  p: Point;
  q: Point;
}

export interface CornerFit {
  center: Point;
  rotation: number;
  /** The fireplace's form there; undefined for a sort without a corner form. */
  form?: 'corner' | 'straight';
  corner: InsideCorner;
}

/** How square two faces must be to make a corner (|cos|). */
const SQUARE = 0.08;
/** How near a breast's back must be to a room edge to stand on it, mm. */
const ON_EDGE_MM = 40;
/** How near the hand must bring the thing's place in the corner to catch it, mm. */
export const CORNER_REACH_MM = 350;

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Point, b: Point, k = 1): Point => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const len = (a: Point) => Math.hypot(a.x, a.y);
const unit = (a: Point): Point => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

function roomOutlines(shapes: FloorMapShape[], planId: string | null): Point[][] {
  return shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .map((s) => (s.coordinates as PolygonCoordinates)?.points ?? [])
    .filter((pts) => pts.length >= 3);
}

/** The corners of an object's box in the world, in order round it. */
function boxCorners(shape: FloorMapShape): Point[] | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const { center, rotation } = objectPlacement(shape);
  const r = (rotation * Math.PI) / 180;
  const cos = Math.cos(r), sin = Math.sin(r);
  const hw = (dims.width / 2) * worldPerMm(), hd = (dims.depth / 2) * worldPerMm();
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([x, y]) => ({ x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos }));
}

const distToSegment = (pt: Point, a: Point, b: Point) => {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(pt, a), ab) / (dot(ab, ab) || 1)));
  return len(sub(pt, add(a, ab, t)));
};

/** Every inside corner on the plan: the rooms' square convex vertices, and where a breast stands on a wall. */
export function insideCorners(shapes: FloorMapShape[], planId: string | null, skip?: ReadonlySet<string>): InsideCorner[] {
  const ppm = worldPerMm();
  const onEdge = ON_EDGE_MM * ppm;
  const step = 20 * ppm;
  const rooms = roomOutlines(shapes, planId);
  const inAnyRoom = (pt: Point) => rooms.some((pts) => pointInPolygon(pt, pts));
  const out: InsideCorner[] = [];

  for (const pts of rooms) {
    for (let i = 0; i < pts.length; i++) {
      const v = pts[i];
      const p = unit(sub(pts[(i + pts.length - 1) % pts.length], v));
      const q = unit(sub(pts[(i + 1) % pts.length], v));
      if (Math.abs(dot(p, q)) > SQUARE) continue;
      // Convex: a step into the quadrant between the two faces is in the room.
      if (pointInPolygon(add(v, add(p, q), step), pts)) out.push({ at: v, p, q });
    }
  }

  const breasts = shapes.filter((s) => !skip?.has(s.id) && getObjectDef(s)?.grammar?.kind === 'chimney');
  for (const b of breasts) {
    const box = boxCorners(b);
    if (!box) continue;
    for (let i = 0; i < 4; i++) {
      const c = box[i];
      for (const j of [(i + 1) % 4, (i + 3) % 4]) {
        // The side c→a lies on a room edge; the other side at c, c→o, stands out into the room.
        const a = box[j];
        const o = box[j === (i + 1) % 4 ? (i + 3) % 4 : (i + 1) % 4];
        const standsOnEdge = rooms.some((pts) =>
          pts.some((e0, k) => {
            const e1 = pts[(k + 1) % pts.length];
            return distToSegment(c, e0, e1) < onEdge && distToSegment(a, e0, e1) < onEdge;
          }),
        );
        if (!standsOnEdge) continue;
        const p = unit(sub(c, a)); // along the wall, away from the breast
        const q = unit(sub(o, c)); // along the breast's side, out into the room
        if (inAnyRoom(add(c, add(p, q), step))) out.push({ at: c, p, q });
      }
    }
  }
  return out;
}

/**
 * A thing of `w` × `d` (world units) in the corner: its back on one face, a side on the other. `left` = the side at x = 0 is
 * the one at the corner (the corner fireplace's outline: walls at its back and left). Without it, the turn
 * nearest `rotation` wins.
 */
export function fitInCorner(c: InsideCorner, w: number, d: number, rotation: number, left: boolean): { center: Point; rotation: number } {
  const options = [
    { along: c.p, into: c.q },
    { along: c.q, into: c.p },
  ].map(({ along, into }) => {
    // Plan y runs down: the thing's x turned onto `along` puts its y onto `into` when cross(along, into) > 0.
    const x = cross(along, into) > 0 ? along : { x: -along.x, y: -along.y };
    const deg = (Math.atan2(x.y, x.x) * 180) / Math.PI;
    return { center: add(add(c.at, along, w / 2), into, d / 2), rotation: ((deg % 360) + 360) % 360, leftAtCorner: x === along };
  });
  const pick = left
    ? options.find((o) => o.leftAtCorner)!
    : options.reduce((best, o) => (turnGap(o.rotation, rotation) < turnGap(best.rotation, rotation) ? o : best));
  return { center: pick.center, rotation: pick.rotation };
}

const turnGap = (a: number, b: number) => {
  const g = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return g;
};

/**
 * Where `shape` goes if the hand brings it to `target` near an inside corner: edge to edge against both faces,
 * a fireplace as its corner form (the corner sort's footprint). Null when no corner is in reach.
 */
export function cornerFit(shape: FloorMapShape, target: Point, shapes: FloorMapShape[], planId: string | null, reachMm = CORNER_REACH_MM): CornerFit | null {
  const def = getObjectDef(shape);
  const fireplace = def?.id === FIREPLACE_ID || def?.id === FIREPLACE_CORNER_ID;
  // A fireplace takes the corner sort's footprint there.
  const dims = fireplace ? fireplaceFootprintMM(shape, true) : objectDimensionsMM(shape);
  if (!def || !dims || def.wallBehavior.mount === 'ceiling') return null;
  const { rotation } = objectPlacement(shape);
  const ppm = worldPerMm();
  let best: CornerFit | null = null;
  let bestGap = reachMm * ppm;
  for (const c of insideCorners(shapes, planId, new Set([shape.id]))) {
    const fit = fitInCorner(c, dims.width * ppm, dims.depth * ppm, rotation, fireplace);
    const gap = len(sub(fit.center, target));
    if (gap < bestGap) {
      bestGap = gap;
      best = { ...fit, corner: c, ...(fireplace ? { form: 'corner' as const } : {}) };
    }
  }
  return best;
}

/** A fireplace's form where the hand left it: in a corner's reach a corner fireplace, else straight. */
export function fireplaceFormAt(shape: FloorMapShape, target: Point, shapes: FloorMapShape[], planId: string | null): 'corner' | 'straight' | null {
  const id = getObjectDef(shape)?.id;
  if (id !== FIREPLACE_ID && id !== FIREPLACE_CORNER_ID) return null;
  return cornerFit(shape, target, shapes, planId) ? 'corner' : 'straight';
}
