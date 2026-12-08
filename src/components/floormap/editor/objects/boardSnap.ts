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

/** A shelf that fits between two boards standing face to face: where it lies and its measures (mm). */
export interface ShelfBetween {
  center: { x: number; y: number };
  rotation: number;
  lengthMM: number;
  depthMM: number;
  thicknessMM: number;
  bottomMM: number;
}

/**
 * "Hyllplan mellan" (domen 1 dec: "det som går att räkna ska inte dras"): two boards standing apart with a gap between
 * them on the plan and overlapping across it give a shelf that is right from the start: as long as the gap between
 * their inner faces, as deep as they overlap, as thick as the thinner of them, halfway up what they share. Null when the
 * two do not face each other.
 */
export function shelfBetween(a: FloorMapShape, b: FloorMapShape, shapes: FloorMapShape[] = []): ShelfBetween | null {
  if (!isBoard(a) || !isBoard(b)) return null;
  const A = clearBoxOf(a);
  const B = clearBoxOf(b);
  if (!A || !B) return null;
  const ppm = worldPerMm();
  const low = Math.max(A.bottom, B.bottom);
  const high = Math.min(A.top, B.top);
  if (high - low < 1) return null;
  for (const axis of ['x', 'y'] as const) {
    const [min, max, oMin, oMax] = axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
    const [first, second] = A[min] <= B[min] ? [A, B] : [B, A];
    const gap = second[min] - first[max];
    const across = Math.min(A[oMax], B[oMax]) - Math.max(A[oMin], B[oMin]);
    if (gap <= TOUCH || across <= TOUCH) continue;
    const thicknessMM = Math.round(Math.min(A[max] - A[min], B[max] - B[min]) / ppm);
    const along = (first[max] + second[min]) / 2;
    const mid = (Math.max(A[oMin], B[oMin]) + Math.min(A[oMax], B[oMax])) / 2;
    // The shelves already lying between them: the new one goes halfway up the largest free gap, never on top of one
    // (3D-ronden 8 dec, b-54: a second click put an invisible shelf at the first one's height).
    const lo = Math.max(A[oMin], B[oMin]);
    const hi = Math.min(A[oMax], B[oMax]);
    const inside = (o: ClearBox) =>
      Math.min(o[max], second[min]) - Math.max(o[min], first[max]) > gap / 2 && Math.min(o[oMax], hi) - Math.max(o[oMin], lo) > across / 2;
    const taken = shapes
      .filter((s) => s.id !== a.id && s.id !== b.id && isBoard(s))
      .map((s) => clearBoxOf(s))
      .filter((o): o is ClearBox => !!o && inside(o) && o.top > low && o.bottom < high)
      .sort((p, q) => p.bottom - q.bottom);
    let best = { from: low, to: high };
    let from = low;
    const gaps: { from: number; to: number }[] = [];
    for (const o of taken) {
      gaps.push({ from, to: o.bottom });
      from = Math.max(from, o.top);
    }
    gaps.push({ from, to: high });
    if (taken.length) best = gaps.reduce((x, y) => (y.to - y.from > x.to - x.from ? y : x));
    if (best.to - best.from < thicknessMM) return null;
    return {
      center: axis === 'x' ? { x: along, y: mid } : { x: mid, y: along },
      // A board's width runs along x at 0°: across a gap along y it is turned a quarter.
      rotation: axis === 'x' ? 0 : 90,
      lengthMM: Math.round(gap / ppm),
      depthMM: Math.round(across / ppm),
      thicknessMM,
      bottomMM: Math.round((best.from + best.to) / 2 - thicknessMM / 2),
    };
  }
  return null;
}

/** A shelf's compartment: the two boards it lies tight between, their shared height, and the other shelves in it. */
export interface Compartment {
  me: ClearBox;
  /** Bottom and top (mm) of the height the two gables share. */
  floor: number;
  ceiling: number;
  /** The other shelves in the compartment (boxes). */
  shelves: ClearBox[];
}

/** The compartment of a board lying tight (within 1 mm) between two boards that stand over its height, or null. */
export function compartmentOf(shape: FloorMapShape, shapes: FloorMapShape[]): Compartment | null {
  if (!isBoard(shape) || shape.wallRelative?.wallId) return null;
  const me = clearBoxOf(shape);
  if (!me) return null;
  const others = otherBoards(shape, shapes);
  const near = 1 * worldPerMm();
  for (const axis of ['x', 'y'] as const) {
    const [min, max, oMin, oMax] = axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
    const standsBy = (o: ClearBox) =>
      Math.min(me[oMax], o[oMax]) - Math.max(me[oMin], o[oMin]) > TOUCH && o.bottom <= me.bottom + 1 && o.top >= me.top - 1;
    const lo = others.find((o) => standsBy(o) && Math.abs(o[max] - me[min]) <= near);
    const hi = others.find((o) => standsBy(o) && Math.abs(o[min] - me[max]) <= near);
    if (!lo || !hi) continue;
    // The other shelves: they cover most of my plan box.
    const shelves = others.filter(
      (o) =>
        o !== lo &&
        o !== hi &&
        Math.min(me.maxX, o.maxX) - Math.max(me.minX, o.minX) > (me.maxX - me.minX) / 2 &&
        Math.min(me.maxY, o.maxY) - Math.max(me.minY, o.minY) > (me.maxY - me.minY) / 2
    );
    return { me, floor: Math.max(lo.bottom, hi.bottom), ceiling: Math.min(lo.top, hi.top), shelves };
  }
  return null;
}

/**
 * A shelf copied where it stands (Carl 1 dec: "snabbkopiera fler hyllplan ... inne i hyllan ... lirade precis som den
 * här mot båda kanterna"): a board lying tight between two boards gets its copy in the same compartment, at the same
 * place on the plan, so it fits the gables at once. Up by the spacing to the shelf under it when that fits (a run of
 * shelves continues), else halfway up the free height above, else halfway down the free height below. The bottom in mm,
 * or null when the board is not a shelf between two boards or there is no room.
 */
export function stackedCopyBottom(shape: FloorMapShape, shapes: FloorMapShape[]): number | null {
  const c = compartmentOf(shape, shapes);
  if (!c) return null;
  const { me, floor, ceiling, shelves } = c;
  const t = me.top - me.bottom;
  const above = Math.min(ceiling, ...shelves.filter((o) => o.bottom >= me.top - 1).map((o) => o.bottom));
  const belowShelf = shelves.filter((o) => o.top <= me.bottom + 1).sort((a, b) => b.bottom - a.bottom)[0];
  const below = Math.max(floor, ...shelves.filter((o) => o.top <= me.bottom + 1).map((o) => o.top));
  if (belowShelf) {
    const step = me.bottom - belowShelf.bottom;
    if (step > t && me.bottom + step + t <= above) return Math.round(me.bottom + step);
  }
  if (above - me.top >= 3 * t) return Math.round((me.top + above) / 2 - t / 2);
  if (me.bottom - below >= 3 * t) return Math.round((below + me.bottom) / 2 - t / 2);
  return null;
}
