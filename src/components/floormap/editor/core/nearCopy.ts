/**
 * The copy of loose objects lands within reach (Carl 30 nov): beside the originals in their own room, never past the
 * room's far wall. Cmd+V and Cmd+D share it; rooms and walls keep the old "beside, past everything" rule.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { shapeBounds, unionBounds, type Bounds } from '../geometry/bounds';
import { besideNearShift } from '../geometry/besideFree';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { isUnifiedObjectShape, liesOnFloor } from '../objects/objectModel';
import { mmToWorld } from './units';

const roomPoints = (s: FloorMapShape): { x: number; y: number }[] | null => {
  const c = s.coordinates as unknown as { points?: { x: number; y: number }[] };
  return s.type === 'room' && c?.points && c.points.length >= 3 ? c.points : null;
};

/** The shift for copies of `roots` among `shapes` (same plan), or null when they are not all loose objects or nothing near is free. */
export function nearCopyShift(roots: FloorMapShape[], shapes: FloorMapShape[]): { x: number; y: number } | null {
  const placed = roots.filter((s) => s.type !== 'opening');
  if (placed.length === 0 || !placed.every(isUnifiedObjectShape)) return null;
  const b: Bounds | null = unionBounds(placed);
  if (!b) return null;
  const centre = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const room = shapes.map(roomPoints).find((pts) => pts && pointInPolygon(centre, pts)) ?? null;
  // A rug is in the way only of another rug: a chair's copy may stand on it.
  const rugs = placed.every(liesOnFloor);
  const objects = shapes
    .filter((s) => isUnifiedObjectShape(s) && liesOnFloor(s) === rugs)
    .map(shapeBounds)
    .filter((x): x is Bounds => x !== null);
  const walls = shapes
    .filter((s) => s.type === 'wall')
    .map((s) => ({ ...(s.coordinates as LineCoordinates), half: mmToWorld((s.thicknessMM ?? 100) / 2) }));
  return besideNearShift(b, { objects, walls, room }, mmToWorld(100), pointInPolygon);
}
