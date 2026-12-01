/**
 * Boards build together (boards-snap-together-2026-11-30, Carl 30 nov: "skivor ... kan snappas mot varandra"). Two
 * rules on top of the edge snap every object has:
 *  - A board dropped between two boards that face each other (a shelf between two gables) fills the gap when both its
 *    ends are within the snap of their inner faces: it is cut to fit, as a carpenter would.
 *  - Lifted beside another board, its underside or its top lines up with the other's (the top flush with the gables).
 * Pure: plan world units across, millimetres up.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { isBoardId } from '../../objectLibrary/boards';
import { clearBoxOf, type ClearBox } from './objectClearance';
import { objectPlacement } from './objectModel';
import { objectSizeUpdates } from './objectSize';

const TOUCH = 0.01;
const isBoard = (s: FloorMapShape) => isBoardId(s.metadata?.unifiedObjectId as string | undefined);

/** The gap between two boxes on the plan (0 when they touch or overlap on that axis). */
const gapOn = (a: ClearBox, b: ClearBox, axis: 'x' | 'y') =>
  axis === 'x' ? Math.max(0, b.minX - a.maxX, a.minX - b.maxX) : Math.max(0, b.minY - a.maxY, a.minY - b.maxY);

/**
 * The span the board takes between two facing boards on `axis`, or null. `moving` is the board's box; a face counts
 * when its board overlaps the moving one across the other axis and stands over its whole height.
 */
export function spanBetween(moving: ClearBox, others: ClearBox[], axis: 'x' | 'y', snap: number): { lo: number; hi: number } | null {
  const [min, max, oMin, oMax] = axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
  const mid = (moving[min] + moving[max]) / 2;
  let lo: number | null = null;
  let hi: number | null = null;
  for (const o of others) {
    const across = Math.min(moving[oMax], o[oMax]) - Math.max(moving[oMin], o[oMin]) > TOUCH;
    const covers = o.bottom <= moving.bottom + 1 && o.top >= moving.top - 1;
    if (!across || !covers) continue;
    if ((o[min] + o[max]) / 2 < mid) {
      const d = Math.abs(o[max] - moving[min]);
      if (d <= snap && (lo === null || d < Math.abs(lo - moving[min]))) lo = o[max];
    } else {
      const d = Math.abs(o[min] - moving[max]);
      if (d <= snap && (hi === null || d < Math.abs(hi - moving[max]))) hi = o[min];
    }
  }
  if (lo === null || hi === null || hi - lo <= TOUCH) return null;
  if (Math.abs(lo - moving[min]) < TOUCH && Math.abs(hi - moving[max]) < TOUCH) return null;
  return { lo, hi };
}

/** The other boards on the board's plan. */
function otherBoards(shape: FloorMapShape, shapes: FloorMapShape[]): ClearBox[] {
  return shapes
    .filter((s) => s.id !== shape.id && !s.hidden && isBoard(s) && (s.planId ?? null) === (shape.planId ?? null))
    .map(clearBoxOf)
    .filter((b): b is ClearBox => b !== null);
}

/**
 * A board let go between two facing boards: the size updates that make it fill the gap, or null. Only a board turned
 * square to the plan (0°, 90°, ...) is cut; `snapWorld` is the reach of the snap in plan units.
 */
export function boardFitUpdates(shape: FloorMapShape, shapes: FloorMapShape[], snapWorld: number): Partial<FloorMapShape> | null {
  if (!isBoard(shape) || shape.wallRelative?.wallId) return null;
  const rotation = ((Math.round(objectPlacement(shape).rotation) % 360) + 360) % 360;
  if (rotation % 90 !== 0) return null;
  const box = clearBoxOf(shape);
  if (!box) return null;
  const others = otherBoards(shape, shapes);
  const centre = objectPlacement(shape).center;
  for (const axis of ['x', 'y'] as const) {
    const span = spanBetween(box, others, axis, snapWorld);
    if (!span) continue;
    const mm = Math.round((span.hi - span.lo) / worldPerMm());
    // Square to the plan: along x is the width at 0° and 180°, the depth at 90° and 270°.
    const key = (axis === 'x') === (rotation % 180 === 0) ? 'width' : 'depth';
    const mid = (span.lo + span.hi) / 2;
    const center = axis === 'x' ? { x: mid, y: centre.y } : { x: centre.x, y: mid };
    return objectSizeUpdates(shape, { [key]: mm }, shapes, { center });
  }
  return null;
}

/**
 * Lifting a board beside other boards: its underside lines up with theirs, or its top with their top, when it comes
 * within `snap` mm. Only boards within `reachWorld` on the plan and not over or under it count (that is landing).
 */
export function alignedBottom(bottom: number, height: number, moving: ClearBox, others: ClearBox[], reachWorld: number, snap: number): number {
  let best = bottom;
  let gap = snap;
  for (const o of others) {
    const gx = gapOn(moving, o, 'x');
    const gy = gapOn(moving, o, 'y');
    if (gx <= TOUCH && gy <= TOUCH) continue;
    if (gx > reachWorld || gy > reachWorld) continue;
    for (const at of [o.bottom, o.top - height]) {
      if (at < 0) continue;
      const d = Math.abs(at - bottom);
      if (d <= gap) {
        gap = d;
        best = at;
      }
    }
  }
  return best;
}

/** The boards beside `shape` for alignedBottom. */
export function boardsBeside(shape: FloorMapShape, shapes: FloorMapShape[]): ClearBox[] {
  return isBoard(shape) ? otherBoards(shape, shapes) : [];
}
