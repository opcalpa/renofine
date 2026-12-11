/**
 * "Dela här" on a thing that is material by the metre (Carl 11 dec: a board, a rod, a bench, a soffit; never a chair
 * or an appliance): two pieces where there was one, cut across its length where it was clicked, each piece an
 * ordinary thing of its own with its own size and material. The cut follows the shared size writer, so a piece on a
 * wall keeps its back to the wall and its far end where it was.
 */

import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { getObjectDef, objectPlacement } from './objectModel';
import { objectSize, objectSizeUpdates } from './objectSize';

/** What is bought or built by length: the cut makes two of the same, shorter. */
const BY_LENGTH = new Set(['box', 'rod', 'bench', 'saunaBench', 'loweredCeiling']);

/** No piece shorter than this, mm. */
export const MIN_SPLIT_PIECE_MM = 50;

/** Cuts land on whole centimetres. */
const STEP_MM = 10;

export function canSplitObject(shape: FloorMapShape): boolean {
  const kind = getObjectDef(shape)?.grammar?.kind;
  const width = objectSize(shape)?.width ?? 0;
  return !!kind && BY_LENGTH.has(kind) && width >= 2 * MIN_SPLIT_PIECE_MM && !shape.locked;
}

/** The thing's length axis in the plan, world units per unit: its own left to right. */
function axisOf(shape: FloorMapShape) {
  const rad = (objectPlacement(shape).rotation * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

/** Where a click on the plan (world units) falls along the thing, mm from its own left end, on a whole cm, inside it. */
export function splitAtFromPoint(shape: FloorMapShape, at: { x: number; y: number } | null): number | null {
  const width = objectSize(shape)?.width;
  if (!width) return null;
  let mm = width / 2;
  if (at) {
    const { center } = objectPlacement(shape);
    const u = axisOf(shape);
    mm = ((at.x - center.x) * u.x + (at.y - center.y) * u.y) / worldPerMm() + width / 2;
  }
  mm = Math.round(mm / STEP_MM) * STEP_MM;
  return Math.min(width - MIN_SPLIT_PIECE_MM, Math.max(MIN_SPLIT_PIECE_MM, mm));
}

/** Which end along its wall a piece keeps: the wall's start or end, as the thing's own left lies on it. */
function wallAnchors(shape: FloorMapShape, shapes: FloorMapShape[]): { left: 'start' | 'end'; right: 'start' | 'end' } | null {
  const rel = shape.wallRelative;
  if (!rel) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c || typeof c.x1 !== 'number') return null;
  const u = axisOf(shape);
  const same = (c.x2 - c.x1) * u.x + (c.y2 - c.y1) * u.y >= 0;
  return same ? { left: 'start', right: 'end' } : { left: 'end', right: 'start' };
}

/**
 * The two pieces of a cut `fromLeftMM` from the thing's own left end: the thing itself becomes the left piece, and a
 * new one (no id yet) the right piece. Null when the cut leaves a piece shorter than MIN_SPLIT_PIECE_MM.
 */
export function splitObjectAt(
  shape: FloorMapShape,
  shapes: FloorMapShape[],
  fromLeftMM: number
): { keep: Partial<FloorMapShape>; piece: Omit<FloorMapShape, 'id'> } | null {
  const width = objectSize(shape)?.width;
  if (!width || fromLeftMM < MIN_SPLIT_PIECE_MM || width - fromLeftMM < MIN_SPLIT_PIECE_MM) return null;
  const left = fromLeftMM, right = width - fromLeftMM;
  const { center } = objectPlacement(shape);
  const u = axisOf(shape);
  const k = worldPerMm();
  const centerAt = (mm: number) => ({ x: center.x + u.x * (mm - width / 2) * k, y: center.y + u.y * (mm - width / 2) * k });
  const along = wallAnchors(shape, shapes);
  const keep = objectSizeUpdates(shape, { width: left }, shapes, { along: along?.left, center: centerAt(left / 2) });
  const other = objectSizeUpdates(shape, { width: right }, shapes, { along: along?.right, center: centerAt(left + right / 2) });
  if (!keep || !other) return null;
  const { id: _id, ...rest } = shape;
  return { keep, piece: { ...rest, ...other } as Omit<FloorMapShape, 'id'> };
}
