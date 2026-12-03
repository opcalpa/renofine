/**
 * Width of a wall opening from a drag on one of its ends (BACKLOG
 * planner-polish-after-import-2026-10-19 punkt 1–2): the other end stays,
 * or with Shift the middle stays and both ends move alike.
 */

import { FloorMapShape } from '../../types';
import { worldToMm } from '../core/units';
import { openingPlacement, wallFrame } from './openingGeometry';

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
export function openingGaps(opening: FloorMapShape, wall: FloorMapShape): { startMM: number; endMM: number; widthMM: number; lengthMM: number } | null {
  const frame = wallFrame(wall);
  const placement = openingPlacement(opening, wall);
  if (!frame || !placement) return null;
  const lengthMM = worldToMm(frame.length);
  const widthMM = worldToMm(placement.widthWorld);
  const centre = worldToMm(Math.hypot(placement.center.x - frame.a.x, placement.center.y - frame.a.y));
  return { startMM: centre - widthMM / 2, endMM: lengthMM - centre - widthMM / 2, widthMM, lengthMM };
}

/**
 * An opening slid along its wall so its start side is `startGapMM` from the wall's start: in steps of 50 mm unless
 * free, never past either end. Returns the new positionOnWall.
 */
export function slideOpeningTo(opening: FloorMapShape, wall: FloorMapShape, startGapMM: number, free: boolean): number | null {
  const gaps = openingGaps(opening, wall);
  if (!gaps || gaps.lengthMM <= 0) return null;
  const stepped = free ? startGapMM : Math.round(startGapMM / STEP_MM) * STEP_MM;
  const gap = Math.max(0, Math.min(gaps.lengthMM - gaps.widthMM, stepped));
  return (gap + gaps.widthMM / 2) / gaps.lengthMM;
}
