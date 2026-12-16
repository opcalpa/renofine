/**
 * Where a wall is open to walk through (Carl 16 dec: a table should stand half in the kitchen and half in the living
 * room, through the opening between them). An opening without a leaf is air up to its height: things move and stand
 * through it, stopped by its sides and by the wall over it. A door keeps its wall whole: its leaf needs the place.
 */
import type { FloorMapShape } from '../../types';
import { goesToCeiling, openingHeights, openingPlacement, wallFrame, type Point } from './openingGeometry';
import { worldToMm } from '../core/units';

export interface WallPassage {
  edgeStart: Point;
  edgeEnd: Point;
  /** Open from the floor up to here (mm); Infinity when it goes all the way up. */
  topMM: number;
}

/** The openings to walk through in `wall`, on its line (world units). */
export function wallPassages(wall: FloorMapShape, shapes: FloorMapShape[]): WallPassage[] {
  return shapes.flatMap((o) => {
    if (o.type !== 'opening' || o.openingKind !== 'passage' || o.hidden || o.parentWallId !== wall.id) return [];
    const at = openingPlacement(o, wall);
    if (!at) return [];
    const { heightMM } = openingHeights(o);
    const open = goesToCeiling(o) || (wall.heightMM !== undefined && heightMM >= wall.heightMM);
    return [{ edgeStart: at.edgeStart, edgeEnd: at.edgeEnd, topMM: open ? Infinity : heightMM }];
  });
}

export interface WallPiece {
  /** Along the wall's axis (world units), from the lower to the higher coordinate. */
  from: number;
  to: number;
  /** mm above the floor where the piece starts: 0, or the top of the opening it lies over. */
  bottom: number;
}

/** A wall straight along `axis` as the pieces left standing: between its passages, and over each of them. */
export function wallPieces(wall: FloorMapShape, axis: 'x' | 'y', from: number, to: number, shapes: FloorMapShape[]): WallPiece[] {
  const gaps = wallPassages(wall, shapes)
    .map((p) => ({ from: Math.min(p.edgeStart[axis], p.edgeEnd[axis]), to: Math.max(p.edgeStart[axis], p.edgeEnd[axis]), topMM: p.topMM }))
    .sort((a, b) => a.from - b.from);
  const out: WallPiece[] = [];
  let at = from;
  for (const gap of gaps) {
    if (gap.from > at) out.push({ from: at, to: gap.from, bottom: 0 });
    if (Number.isFinite(gap.topMM)) out.push({ from: gap.from, to: gap.to, bottom: gap.topMM });
    at = Math.max(at, gap.to);
  }
  if (to > at) out.push({ from: at, to, bottom: 0 });
  return out;
}

/** A thing on the floor spanning `fromMM`–`toMM` along the wall, `topMM` high, stands wholly in front of a passage it fits through. */
export function inFrontOfPassage(wall: FloorMapShape, shapes: FloorMapShape[], fromMM: number, toMM: number, topMM: number): boolean {
  const start = wallFrame(wall)?.a;
  if (!start) return false;
  const along = (p: Point) => worldToMm(Math.hypot(p.x - start.x, p.y - start.y));
  return wallPassages(wall, shapes).some((p) => topMM <= p.topMM && along(p.edgeStart) <= fromMM + 1 && along(p.edgeEnd) >= toMM - 1);
}
