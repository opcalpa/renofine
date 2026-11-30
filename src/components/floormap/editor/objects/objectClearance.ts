/**
 * An object is never left standing inside another (object-move-too-easy-3d-2026-11-26, Carl 26 nov: "mitt skåp låst
 * inne i sängen"). When the boxes clash in the plan AND in height, the moved one slides to the nearest free place,
 * edge to edge. A top may lie on its sides and a shelf may hang over the bed: only real overlap counts. Pure: plan
 * world units across, millimetres up.
 */
import type { FloorMapShape } from '../../types';
import { shapeBounds } from '../geometry/bounds';
import { flatOnWall } from './objectSnap';
import { objectHostOf } from './objectHost';
import { isUnifiedObjectShape, liesOnFloor } from './objectModel';
import { objectSize } from './objectSize';

export interface ClearBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Underside and top, mm above the floor. */
  bottom: number;
  top: number;
}

/** Boxes this close only touch (world units across, mm up). */
const TOUCH = 0.01;
const TOUCH_MM = 1;

const clash = (a: ClearBox, b: ClearBox): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > TOUCH &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > TOUCH &&
  Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > TOUCH_MM;

const shifted = (b: ClearBox, dx: number, dy: number): ClearBox => ({ ...b, minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy });

/** The smallest shift that leaves `moving` clear of every box in `others`; {0, 0} when it already is. */
export function clearShift(moving: ClearBox, others: ClearBox[]): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  for (let round = 0; round < 6; round++) {
    const at = shifted(moving, dx, dy);
    const hits = others.filter((o) => clash(at, o));
    if (!hits.length) return { dx, dy };
    // Every way out of every box it clashes with, nearest first; the first that is clear of all wins.
    const ways = hits
      .flatMap((o) => [
        { dx: o.minX - at.maxX, dy: 0 },
        { dx: o.maxX - at.minX, dy: 0 },
        { dx: 0, dy: o.minY - at.maxY },
        { dx: 0, dy: o.maxY - at.minY },
      ])
      .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
    const clear = ways.find((w) => !others.some((o) => clash(shifted(at, w.dx, w.dy), o)));
    const step = clear ?? ways[0];
    dx += step.dx;
    dy += step.dy;
    if (clear) return { dx, dy };
  }
  return { dx, dy };
}

/** An object's box for the clearance: its footprint and its height. */
export function clearBoxOf(shape: FloorMapShape): ClearBox | null {
  const b = shapeBounds(shape);
  const size = objectSize(shape);
  if (!b || !size) return null;
  return { ...b, bottom: size.bottom, top: size.bottom + (size.height ?? 0) };
}

/**
 * What `shape` must keep clear of: the other objects on its plan, except what lies on the floor (a rug: a chair
 * stands on it), what sits flat on a wall (a socket behind the sofa), what hangs on it or it hangs on, and `skip`.
 */
export function clearanceOthers(shape: FloorMapShape, shapes: FloorMapShape[], skip: ReadonlySet<string> = new Set()): ClearBox[] {
  const rug = liesOnFloor(shape);
  const hostId = objectHostOf(shape)?.id;
  return shapes
    .filter(
      (s) =>
        s.id !== shape.id &&
        !skip.has(s.id) &&
        isUnifiedObjectShape(s) &&
        !s.hidden &&
        (s.planId ?? null) === (shape.planId ?? null) &&
        liesOnFloor(s) === rug &&
        !(s.wallRelative && flatOnWall(s, s.wallRelative)) &&
        s.id !== hostId &&
        objectHostOf(s)?.id !== shape.id,
    )
    .map(clearBoxOf)
    .filter((b): b is ClearBox => b !== null);
}
