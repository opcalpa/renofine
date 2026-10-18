/**
 * A shape's own outline in world units: a room's polygon, an object's
 * rotated box. What the import's questions mark on the plan, so an L-shaped
 * room is marked as an L and not as the rectangle around it.
 */

import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { isUnifiedObjectShape, objectPlacement, rectCornersMM } from '../objects/objectModel';
import { mmToWorld } from '../core/units';
import { shapeBounds } from './bounds';

type Point = { x: number; y: number };

export function shapeOutline(shape: FloorMapShape): Point[] | null {
  const points = (shape.coordinates as PolygonCoordinates)?.points;
  if (shape.type === 'room' && points?.length >= 3) return points;
  if (isUnifiedObjectShape(shape)) {
    const corners = rectCornersMM(shape);
    if (corners) {
      const { center, rotation } = objectPlacement(shape);
      const a = (rotation * Math.PI) / 180;
      const cos = Math.cos(a), sin = Math.sin(a);
      return corners.map((p) => {
        const x = mmToWorld(p.x), y = mmToWorld(p.y);
        return { x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos };
      });
    }
  }
  const b = shapeBounds(shape);
  if (!b) return null;
  return [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }];
}
