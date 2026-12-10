/**
 * Width of a wall opening from a drag on one of its ends (BACKLOG
 * planner-polish-after-import-2026-10-19 punkt 1–2): the other end stays,
 * or with Shift the middle stays and both ends move alike.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { formatWorldAsMm, mmToWorld, worldToMm } from '../core/units';
import { openingPlacement, wallFrame } from './openingGeometry';
import { faceEnds } from './faceLength';
import { roomsBesideWall, type WallSideKey } from './wallSides';

interface Point {
  x: number;
  y: number;
}

/** The narrowest opening a drag leaves (a cupboard door). */
const MIN_OPENING_MM = 300;
/** Widths land on whole centimetres in steps of this without Cmd/Ctrl (7M, 8M, 9M doors land on it). */
const STEP_MM = 50;

export function resizeOpeningFromEnd(
  opening: FloorMapShape,
  wall: FloorMapShape,
  end: 'start' | 'end',
  pointer: Point,
  { centred, free }: { centred: boolean; free: boolean }
): { positionOnWall: number; widthMM: number } | null {
  const frame = wallFrame(wall);
  const placement = openingPlacement(opening, wall);
  if (!frame || !placement) return null;
  const L = worldToMm(frame.length);
  const along = worldToMm((pointer.x - frame.a.x) * frame.u.x + (pointer.y - frame.a.y) * frame.u.y);
  const half = worldToMm(placement.widthWorld) / 2;
  const mid = worldToMm(Math.hypot(placement.center.x - frame.a.x, placement.center.y - frame.a.y));
  const fixed = end === 'start' ? mid + half : mid - half;
  const step = (mm: number) => Math.max(MIN_OPENING_MM, free ? Math.round(mm) : Math.round(mm / STEP_MM) * STEP_MM);
  let width: number;
  let centre: number;
  if (centred) {
    width = step(2 * Math.abs(along - mid));
    width = Math.min(width, 2 * Math.min(mid, L - mid));
    centre = mid;
  } else {
    // Never past the wall's end on the moving side.
    const reach = end === 'start' ? fixed : L - fixed;
    width = Math.min(step(end === 'start' ? fixed - along : along - fixed), reach);
    centre = end === 'start' ? fixed - width / 2 : fixed + width / 2;
  }
  if (width < MIN_OPENING_MM || L <= 0) return null;
  return { positionOnWall: centre / L, widthMM: Math.round(width) };
}

/** The gaps from the wall's ends to the opening's sides, mm along the wall (as the plan's guides measure them). */
/**
 * The wall free on each side of an opening, mm. Without `face`, from the centre line's ends; with it, from the ends of
 * that face (its inside where a corner stands: what a tape measure reads, dom 3 dec § 2.4). `insetMM` is where the face
 * starts, measured in from the centre line's start; `lengthMM` is the face's length.
 */
export function openingGaps(
  opening: FloorMapShape,
  wall: FloorMapShape,
  face?: OpeningFace
): { startMM: number; endMM: number; widthMM: number; lengthMM: number; insetMM: number } | null {
  const frame = wallFrame(wall);
  const placement = openingPlacement(opening, wall);
  if (!frame || !placement) return null;
  const lengthMM = worldToMm(frame.length);
  const widthMM = worldToMm(placement.widthWorld);
  const centre = worldToMm(Math.hypot(placement.center.x - frame.a.x, placement.center.y - frame.a.y));
  const inset = face ? faceInsetsMm(wall, face) : { a: 0, b: 0 };
  // A wall meeting the face along the way (a T) is the room's own edge: the gaps stop at its inside, never run through
  // it (Carl 10 dec: a window in a bedroom's wall to the corridor measured past the bedroom's walls).
  let lo = inset.a;
  let hi = lengthMM - inset.b;
  if (face) {
    for (const [s, e] of faceStopsMm(wall, face)) {
      if (e <= centre - widthMM / 2 + 1) lo = Math.max(lo, e);
      else if (s >= centre + widthMM / 2 - 1) hi = Math.min(hi, s);
    }
  }
  return {
    startMM: centre - widthMM / 2 - lo,
    endMM: hi - centre - widthMM / 2,
    widthMM,
    lengthMM: hi - lo,
    insetMM: lo,
  };
}

/**
 * Where other walls meet a face along the way, mm along the wall from its start: each as the stretch its thickness
 * covers. Only walls that end on the face and run away on its side count; the corners at the ends are the face's own.
 */
function faceStopsMm(wall: FloorMapShape, face: OpeningFace): [number, number][] {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return [];
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (!L) return [];
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const sign = face.side === 'front' ? 1 : -1;
  const nx = -uy * sign;
  const ny = ux * sign;
  const half = mmToWorld((wall.thicknessMM ?? 100) / 2);
  const tol = mmToWorld(20);
  const stops: [number, number][] = [];
  for (const other of face.walls) {
    if (other.id === wall.id) continue;
    const o = other.coordinates as LineCoordinates | undefined;
    if (typeof o?.x1 !== 'number') continue;
    const ol = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
    if (!ol || Math.abs(((o.x2 - o.x1) * ux + (o.y2 - o.y1) * uy) / ol) > 0.5) continue;
    for (const [p, q] of [
      [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }],
      [{ x: o.x2, y: o.y2 }, { x: o.x1, y: o.y1 }],
    ]) {
      const off = (p.x - c.x1) * nx + (p.y - c.y1) * ny;
      const away = (q.x - p.x) * nx + (q.y - p.y) * ny;
      if (off < -tol || off > half + tol || away <= 0) continue;
      const along = (p.x - c.x1) * ux + (p.y - c.y1) * uy;
      const h = mmToWorld((other.thicknessMM ?? 100) / 2);
      if (along - h <= tol || along + h >= L - tol) continue;
      stops.push([worldToMm(along - h), worldToMm(along + h)]);
    }
  }
  return stops;
}

/** The face an opening's gaps are read on: its side, and the plan's walls that make its corners. */
export interface OpeningFace {
  side: WallSideKey;
  walls: FloorMapShape[];
}

/** How far in from the centre line's ends the face starts and stops, mm (inside a corner; 0 at a free end). */
function faceInsetsMm(wall: FloorMapShape, face: OpeningFace): { a: number; b: number } {
  const c = wall.coordinates as LineCoordinates | undefined;
  if (typeof c?.x1 !== 'number') return { a: 0, b: 0 };
  const ends = faceEnds({ ids: [wall.id], a: { x: c.x1, y: c.y1 }, b: { x: c.x2, y: c.y2 } }, face.walls)[face.side];
  // Outside a corner the face runs past the end, where no opening can go: the gap is still read from the end.
  return { a: Math.max(0, worldToMm(ends.a)), b: Math.max(0, worldToMm(ends.b)) };
}

/** The side of a wall a point looks at it from (plan world units): the face the user sees. */
export function sideSeenFrom(wall: FloorMapShape, point: { x: number; y: number }): WallSideKey {
  const c = wall.coordinates as LineCoordinates;
  const ux = c.x2 - c.x1;
  const uy = c.y2 - c.y1;
  return (point.x - c.x1) * -uy + (point.y - c.y1) * ux >= 0 ? 'front' : 'back';
}

/**
 * An opening slid along its wall so its start side is `startGapMM` from the wall's start: in steps of 50 mm unless
 * free, never past either end. Returns the new positionOnWall.
 */
export function slideOpeningTo(opening: FloorMapShape, wall: FloorMapShape, startGapMM: number, free: boolean, face?: OpeningFace): number | null {
  const gaps = openingGaps(opening, wall, face);
  const whole = openingGaps(opening, wall);
  if (!gaps || !whole || whole.lengthMM <= 0) return null;
  const stepped = free ? startGapMM : Math.round(startGapMM / STEP_MM) * STEP_MM;
  const gap = Math.max(0, Math.min(Math.max(0, gaps.lengthMM - gaps.widthMM), stepped));
  return (gap + gaps.insetMM + gaps.widthMM / 2) / whole.lengthMM;
}

/**
 * The face an opening's gaps are read on in the plan (dom 3 dec § 2.4): the side a room lies on, as the wall's length
 * in the row; with rooms on both sides or none, the side the pointer is on.
 */
export function planFaceOf(
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null,
  pointer?: { x: number; y: number }
): OpeningFace {
  const walls = shapes.filter((s) => s.type === 'wall' && (!wall.planId || !s.planId || s.planId === wall.planId));
  const beside = roomsBesideWall(wall, shapes, planId);
  const side: WallSideKey =
    beside.front && !beside.back ? 'front' : beside.back && !beside.front ? 'back' : pointer ? sideSeenFrom(wall, pointer) : 'front';
  return { side, walls };
}

/** The plan's guides from the face's inside corners to the opening's edges, with the gap written on each. */
export function openingFaceGuides(
  opening: Pick<FloorMapShape, 'positionOnWall' | 'metadata'>,
  wall: FloorMapShape,
  face: OpeningFace
): { from: { x: number; y: number }; to: { x: number; y: number }; distanceLabel: string }[] {
  const placement = openingPlacement(opening, wall);
  const gaps = openingGaps(opening as FloorMapShape, wall, face);
  if (!placement || !gaps) return [];
  const { frame, edgeStart, edgeEnd } = placement;
  const u = { x: (frame.b.x - frame.a.x) / frame.length, y: (frame.b.y - frame.a.y) / frame.length };
  const along = (p: { x: number; y: number }, mm: number) => ({ x: p.x + u.x * mmToWorld(mm), y: p.y + u.y * mmToWorld(mm) });
  const endInset = gaps.lengthMM + gaps.insetMM;
  return [
    { from: along(frame.a, gaps.insetMM), to: edgeStart, distanceLabel: formatWorldAsMm(mmToWorld(gaps.startMM)) },
    { from: edgeEnd, to: along(frame.a, endInset), distanceLabel: formatWorldAsMm(mmToWorld(gaps.endMM)) },
  ];
}
