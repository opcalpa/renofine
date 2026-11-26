/**
 * The furniture focus (BACKLOG furniture-focus-mode-2026-11-23, steps 1–2): a
 * group of boards seen on its own, straight from the front, the side and above.
 * The furniture IS the group; this only changes how it is looked at.
 *
 * Every board becomes a box in the furniture's own frame, in mm: `a` along its
 * width (left → right seen from the front), `b` across it (back → front, as the
 * plan reads it, y down) and `z` up from the floor. A view projects a box onto
 * its paper (h right, v down) with a depth toward the viewer, so the near board
 * is drawn last and a board behind it shows dashed.
 *
 * Pure: shapes in, boxes, snaps and shape updates out. No React, no store.
 */

import type { FloorMapShape } from '../types';
import { objectFootprintWorld, objectPlacement, objectVerticalUpdates, wallHalfThicknessMM } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates, type ObjectSize } from '../editor/objects/objectSize';
import { mmToWorld, worldToMm } from '../editor/core/units';

export type FocusView = 'front' | 'side' | 'top';
export const FOCUS_VIEWS: FocusView[] = ['front', 'side', 'top'];

type Pt = { x: number; y: number };

/** The furniture's frame: its rotation in the plan (degrees) and the plan axes it gives. */
export interface FurnitureFrame {
  rotation: number;
  ax: Pt;
  ay: Pt;
}

export interface Box {
  id: string;
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  z0: number;
  z1: number;
}

/** A box seen in one view, mm on the paper (y down), with how near the viewer it is. */
export interface Projected {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  near: number;
}

export function frameOf(rotation: number): FurnitureFrame {
  const r = (rotation * Math.PI) / 180;
  return { rotation, ax: { x: Math.cos(r), y: Math.sin(r) }, ay: { x: -Math.sin(r), y: Math.cos(r) } };
}

const toLocal = (p: Pt, f: FurnitureFrame) => ({ a: worldToMm(p.x * f.ax.x + p.y * f.ax.y), b: worldToMm(p.x * f.ay.x + p.y * f.ay.y) });
const toWorld = (a: number, b: number, f: FurnitureFrame): Pt => ({
  x: mmToWorld(a) * f.ax.x + mmToWorld(b) * f.ay.x,
  y: mmToWorld(a) * f.ax.y + mmToWorld(b) * f.ay.y,
});

/** A shape's box in the frame: its turned footprint's extent, its height from the bottom. Null for what has no size. */
export function boxOf(shape: FloorMapShape, f: FurnitureFrame): Box | null {
  const fp = objectFootprintWorld(shape);
  const z = objectSize(shape);
  if (!fp || !z || !z.height) return null;
  const { center, rotation } = objectPlacement(shape);
  const q = ((rotation - f.rotation) * Math.PI) / 180;
  const c = Math.abs(Math.cos(q)), s = Math.abs(Math.sin(q));
  const w = worldToMm(fp.w), d = worldToMm(fp.d);
  const ea = (w * c + d * s) / 2, eb = (w * s + d * c) / 2;
  const m = toLocal(center, f);
  const bottom = z.bottom ?? 0;
  return { id: shape.id, a0: m.a - ea, a1: m.a + ea, b0: m.b - eb, b1: m.b + eb, z0: bottom, z1: bottom + z.height };
}

/** The board with the largest footprint sets the frame (a nightstand's top, a shelf's long board). */
export function baseRotation(members: FloorMapShape[]): number {
  let best: FloorMapShape | null = null;
  let area = -1;
  for (const s of members) {
    const fp = objectFootprintWorld(s);
    if (fp && fp.w * fp.d > area) {
      area = fp.w * fp.d;
      best = s;
    }
  }
  return best ? objectPlacement(best).rotation : 0;
}

export interface Bounds {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  z0: number;
  z1: number;
}

export function boundsOf(boxes: Box[]): Bounds | null {
  if (!boxes.length) return null;
  return boxes.reduce<Bounds>(
    (o, x) => ({ a0: Math.min(o.a0, x.a0), a1: Math.max(o.a1, x.a1), b0: Math.min(o.b0, x.b0), b1: Math.max(o.b1, x.b1), z0: Math.min(o.z0, x.z0), z1: Math.max(o.z1, x.z1) }),
    { a0: Infinity, a1: -Infinity, b0: Infinity, b1: -Infinity, z0: Infinity, z1: -Infinity }
  );
}

type WallLine = { x1: number; y1: number; x2: number; y2: number };
const wallLine = (w: FloorMapShape): WallLine | null => {
  const c = w.coordinates as WallLine;
  return typeof c?.x1 === 'number' ? c : null;
};

/**
 * Which side is the front: of the four quarter turns from the base, the one
 * whose back stands nearest a wall (a nightstand's back to the bedroom wall).
 * No wall within half a metre: the base turn, its front as the plan draws it.
 */
export function defaultTurn(members: FloorMapShape[], walls: FloorMapShape[]): number {
  const base = baseRotation(members);
  let best = 0;
  let nearest = 500;
  for (let k = 0; k < 4; k++) {
    const f = frameOf(base + 90 * k);
    const bb = boundsOf(members.flatMap((s) => boxOf(s, f) ?? []));
    if (!bb) return 0;
    const back = toWorld((bb.a0 + bb.a1) / 2, bb.b0, f);
    for (const w of walls) {
      const l = wallLine(w);
      if (!l) continue;
      const d = worldToMm(distToSegment(back, l)) - wallHalfThicknessMM(w);
      if (d < nearest) {
        nearest = d;
        best = k;
      }
    }
  }
  return best;
}

function distToSegment(p: Pt, l: WallLine): number {
  const dx = l.x2 - l.x1, dy = l.y2 - l.y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - l.x1) * dx + (p.y - l.y1) * dy) / len2));
  return Math.hypot(p.x - (l.x1 + t * dx), p.y - (l.y1 + t * dy));
}

/** How far around the furniture the room is shown, mm. */
export const ROOM_MARGIN_MM = 700;

/**
 * The room around the furniture, grey: things standing within the margin (the
 * bed beside the nightstand) and the walls there, each as a box in the frame.
 * Walls are cut to the margin so a long wall is the piece beside the furniture.
 */
export function roomBoxes(shapes: FloorMapShape[], members: FloorMapShape[], f: FurnitureFrame): { things: Box[]; walls: Box[] } {
  const own = new Set(members.map((s) => s.id));
  const bb = boundsOf(members.flatMap((s) => boxOf(s, f) ?? []));
  if (!bb) return { things: [], walls: [] };
  const planId = members[0]?.planId;
  const m = ROOM_MARGIN_MM;
  const near = (x: Box) => x.a1 > bb.a0 - m && x.a0 < bb.a1 + m && x.b1 > bb.b0 - m && x.b0 < bb.b1 + m;
  const things: Box[] = [];
  const walls: Box[] = [];
  for (const s of shapes) {
    if (own.has(s.id) || (planId && s.planId && s.planId !== planId)) continue;
    if (s.type === 'wall') {
      const l = wallLine(s);
      if (!l) continue;
      const p = toLocal({ x: l.x1, y: l.y1 }, f), q = toLocal({ x: l.x2, y: l.y2 }, f);
      const half = wallHalfThicknessMM(s);
      const clip = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
      const box: Box = {
        id: s.id,
        a0: clip(Math.min(p.a, q.a) - half, bb.a0 - m, bb.a1 + m),
        a1: clip(Math.max(p.a, q.a) + half, bb.a0 - m, bb.a1 + m),
        b0: clip(Math.min(p.b, q.b) - half, bb.b0 - m, bb.b1 + m),
        b1: clip(Math.max(p.b, q.b) + half, bb.b0 - m, bb.b1 + m),
        z0: 0,
        z1: s.heightMM ?? 2400,
      };
      // Only walls running square to the furniture: a slanted one has no straight view.
      const square = Math.abs(p.a - q.a) < 1 || Math.abs(p.b - q.b) < 1;
      if (square && box.a1 - box.a0 > 0.5 && box.b1 - box.b0 > 0.5 && near(box)) walls.push(box);
      continue;
    }
    if (!s.metadata?.isUnifiedObject) continue;
    const box = boxOf(s, f);
    if (box && near(box)) things.push(box);
  }
  return { things, walls };
}

/** A box on the paper of a view. Front: seen from the front. Side: from the right, the front to the left. Top: as the plan. */
export function project(x: Box, view: FocusView): Projected {
  if (view === 'front') return { id: x.id, x0: x.a0, x1: x.a1, y0: -x.z1, y1: -x.z0, near: x.b1 };
  if (view === 'side') return { id: x.id, x0: -x.b1, x1: -x.b0, y0: -x.z1, y1: -x.z0, near: x.a1 };
  return { id: x.id, x0: x.a0, x1: x.a1, y0: x.b0, y1: x.b1, near: x.z1 };
}

/** Moving a box by (dx, dy) on the view's paper. */
export function moveBox(x: Box, view: FocusView, dx: number, dy: number): Box {
  if (view === 'front') return { ...x, a0: x.a0 + dx, a1: x.a1 + dx, z0: x.z0 - dy, z1: x.z1 - dy };
  if (view === 'side') return { ...x, b0: x.b0 - dx, b1: x.b1 - dx, z0: x.z0 - dy, z1: x.z1 - dy };
  return { ...x, a0: x.a0 + dx, a1: x.a1 + dx, b0: x.b0 + dy, b1: x.b1 + dy };
}

const overlap = (p0: number, p1: number, q0: number, q1: number) => Math.min(p1, q1) - Math.max(p0, q0);

/** The boards a nearer board covers, wholly or partly: drawn dashed under it. */
export function hiddenIds(boxes: Projected[]): Set<string> {
  const out = new Set<string>();
  for (const x of boxes) {
    for (const y of boxes) {
      if (x === y || y.near <= x.near + 0.5) continue;
      if (overlap(x.x0, x.x1, y.x0, y.x1) > 0.5 && overlap(x.y0, x.y1, y.y0, y.y1) > 0.5) {
        out.add(x.id);
        break;
      }
    }
  }
  return out;
}

/** The floor's line on the paper, where the view has one (not seen from above). */
export const floorY = (view: FocusView): number | null => (view === 'top' ? null : 0);

export interface Snap {
  dx: number;
  dy: number;
  /** Lines on the paper the board fastened to, for a moment's guide. */
  guides: { axis: 'x' | 'y'; at: number }[];
}

/**
 * A dragged board fastens to the other boards' edges and the floor: an edge
 * within `tol` mm of another's lands on it, on each axis for itself. Both of
 * the board's edges try, so a side can meet the top's end or line up beneath it.
 */
export function snapMove(moving: Projected, others: Projected[], view: FocusView, dx: number, dy: number, tol: number): Snap {
  const xs = others.flatMap((o) => [o.x0, o.x1]);
  const ys = others.flatMap((o) => [o.y0, o.y1]);
  const fy = floorY(view);
  if (fy !== null) ys.push(fy);
  const fit = (lo: number, hi: number, d: number, edges: number[]) => {
    let best: { d: number; at: number } | null = null;
    for (const e of edges) {
      for (const edge of [lo + d, hi + d]) {
        const off = e - edge;
        if (Math.abs(off) <= tol && (!best || Math.abs(off) < Math.abs(best.d - d))) best = { d: d + off, at: e };
      }
    }
    return best;
  };
  const sx = fit(moving.x0, moving.x1, dx, xs);
  const sy = fit(moving.y0, moving.y1, dy, ys);
  // A board may not sink through the floor.
  let ndy = sy ? sy.d : dy;
  if (fy !== null && moving.y1 + ndy > fy) ndy = fy - moving.y1;
  return {
    dx: sx ? sx.d : dx,
    dy: ndy,
    guides: [...(sx ? [{ axis: 'x' as const, at: sx.at }] : []), ...(sy ? [{ axis: 'y' as const, at: sy.at }] : [])],
  };
}

export interface Gap {
  /** Where the gap's number goes, and the two ends it spans, on the paper. */
  axis: 'x' | 'y';
  from: number;
  to: number;
  at: number;
  mm: number;
}

/**
 * The gaps around a board, as the carpenter checks them: to the nearest board
 * on each side that faces it (the shelf's ends to the sides) and down to the
 * board or floor below. Touching (0) is no gap; more than `max` is the room.
 */
export function gapsAround(x: Projected, others: Projected[], view: FocusView, max = 600): Gap[] {
  const out: Gap[] = [];
  const midY = (x.y0 + x.y1) / 2, midX = (x.x0 + x.x1) / 2;
  const facingX = others.filter((o) => overlap(o.y0, o.y1, x.y0, x.y1) > 0.5);
  const left = facingX.filter((o) => o.x1 <= x.x0 + 0.5).sort((p, q) => q.x1 - p.x1)[0];
  const right = facingX.filter((o) => o.x0 >= x.x1 - 0.5).sort((p, q) => p.x0 - q.x0)[0];
  if (left && x.x0 - left.x1 > 0.5 && x.x0 - left.x1 <= max) out.push({ axis: 'x', from: left.x1, to: x.x0, at: midY, mm: x.x0 - left.x1 });
  if (right && right.x0 - x.x1 > 0.5 && right.x0 - x.x1 <= max) out.push({ axis: 'x', from: x.x1, to: right.x0, at: midY, mm: right.x0 - x.x1 });
  const facingY = others.filter((o) => overlap(o.x0, o.x1, x.x0, x.x1) > 0.5);
  const below = facingY.filter((o) => o.y0 >= x.y1 - 0.5).sort((p, q) => p.y0 - q.y0)[0];
  const above = facingY.filter((o) => o.y1 <= x.y0 + 0.5).sort((p, q) => q.y1 - p.y1)[0];
  const fy = floorY(view);
  const ground = below ? below.y0 : fy;
  if (ground !== null && ground - x.y1 > 0.5 && (below ? ground - x.y1 <= max : true)) out.push({ axis: 'y', from: x.y1, to: ground, at: midX, mm: ground - x.y1 });
  if (above && x.y0 - above.y1 > 0.5 && x.y0 - above.y1 <= max) out.push({ axis: 'y', from: above.y1, to: x.y0, at: midX, mm: x.y0 - above.y1 });
  return out;
}

export type BoardRole = 'side' | 'top' | 'bottom' | 'shelf' | 'back' | 'rail' | 'board';

/**
 * What a board is in the furniture, read from where it sits: standing thin
 * across the width is a side, lying highest is the top, lying on the floor the
 * bottom, lying between a shelf, standing thin across the depth at the back a
 * back (a rail when low). Only for the name shown when the owner typed none.
 */
export function boardRole(x: Box, all: Box[]): BoardRole {
  const bb = boundsOf(all);
  if (!bb) return 'board';
  const da = x.a1 - x.a0, db = x.b1 - x.b0, dz = x.z1 - x.z0;
  const thin = Math.min(da, db, dz);
  if (thin === dz) {
    if (x.z1 >= bb.z1 - 0.5 && all.length > 1) return 'top';
    if (x.z0 <= 0.5 && all.length > 1) return 'bottom';
    return 'shelf';
  }
  if (thin === da) return 'side';
  if (x.b0 - bb.b0 <= (bb.b1 - bb.b0) / 2) return dz < 200 ? 'rail' : 'back';
  return 'board';
}

/** Shape updates that put a board's box where `next` is: the plan centre and/or the height above the floor. */
export function placeUpdates(shape: FloorMapShape, from: Box, next: Box, f: FurnitureFrame): Partial<FloorMapShape> | null {
  const movedPlan = Math.abs(next.a0 - from.a0) > 0.01 || Math.abs(next.b0 - from.b0) > 0.01;
  const movedUp = Math.abs(next.z0 - from.z0) > 0.01;
  if (!movedPlan && !movedUp) return null;
  if (!movedPlan) return objectVerticalUpdates(shape, { elevationMM: Math.round(next.z0) });
  const size = objectSize(shape);
  const c = toWorld((next.a0 + next.a1) / 2, (next.b0 + next.b1) / 2, f);
  const rotation = objectPlacement(shape).rotation;
  // Off its wall, the board keeps its own size and height (a wall-hosted one kept them on the wall row).
  return {
    wallRelative: undefined,
    coordinates: { points: [{ x: c.x, y: c.y }, { x: c.x + 1, y: c.y + 1 }] },
    metadata: {
      ...shape.metadata,
      placementX: c.x,
      placementY: c.y,
      rotation,
      ...(size ? { customWidthMM: size.width, ...(size.depth != null ? { customDepthMM: size.depth } : {}), ...(size.height != null ? { elevationHeight: size.height } : {}) } : {}),
      elevationBottom: Math.max(0, Math.round(next.z0)),
    },
  };
}

/**
 * Shape updates for a new size that keep the board's left, back and bottom
 * where they are: the carpenter's corner, so a longer top grows to the right.
 */
export function resizeUpdates(shape: FloorMapShape, next: Partial<ObjectSize>, shapes: FloorMapShape[], f: FurnitureFrame): Partial<FloorMapShape> | null {
  const before = boxOf(shape, f);
  const size = objectSize(shape);
  if (!before || !size) return null;
  const width = next.width ?? size.width;
  const depth = next.depth ?? size.depth ?? 0;
  const q = ((objectPlacement(shape).rotation - f.rotation) * Math.PI) / 180;
  const c = Math.abs(Math.cos(q)), s = Math.abs(Math.sin(q));
  const ea = (width * c + depth * s) / 2, eb = (width * s + depth * c) / 2;
  const center = shape.wallRelative ? undefined : toWorld(before.a0 + ea, before.b0 + eb, f);
  return objectSizeUpdates(shape, next, shapes, center ? { center } : {});
}
