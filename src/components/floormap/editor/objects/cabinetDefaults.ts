/**
 * Which base units keep doors when the rest get drawers. In today's Nordic
 * kitchens (IKEA METOD, Marbodal, Vedum, Ballingslöv) drawers are the norm in
 * a base unit from 600 mm (Carl 2026-10-13); the exceptions are the unit under
 * the sink (the trap and the bin need a door) and the corner unit (its door
 * opens into the corner). An oven unit is the oven object itself.
 *
 * Read from the plan, never stored: move the sink and the unit under it gets
 * drawers. A front picked by hand (`metadata.front`) always wins.
 */

import type { FloorMapShape } from '../../types';
import { isUnifiedObjectShape, objectBounds, objectPlacement } from './objectModel';
import { worldPerMm } from '../core/units';

const CORNER_TOUCH_MM = 30;

const idOf = (s: FloorMapShape) => s.metadata?.unifiedObjectId as string | undefined;
const isBaseUnit = (s: FloorMapShape) => idOf(s) === 'base_cabinet';

export function keepsDoors(shape: FloorMapShape, shapes: FloorMapShape[]): boolean {
  if (!isBaseUnit(shape)) return false;
  const b = objectBounds(shape);
  if (!b) return false;
  const others = shapes.filter((s) => s.id !== shape.id && isUnifiedObjectShape(s) && (!shape.planId || !s.planId || s.planId === shape.planId));

  // A sink standing over this unit.
  const underSink = others.some((s) => {
    if (idOf(s) !== 'kitchen_sink') return false;
    const { center } = objectPlacement(s);
    return center.x > b.minX && center.x < b.maxX && center.y > b.minY && center.y < b.maxY;
  });
  if (underSink) return true;

  // A base unit at right angles touching this one: the two meet in a corner.
  const tol = CORNER_TOUCH_MM * worldPerMm();
  const turn = objectPlacement(shape).rotation;
  return others.some((s) => {
    if (!isBaseUnit(s)) return false;
    const d = (((objectPlacement(s).rotation - turn) % 180) + 180) % 180;
    if (Math.abs(d - 90) > 5) return false;
    const o = objectBounds(s);
    return !!o && o.minX <= b.maxX + tol && o.maxX >= b.minX - tol && o.minY <= b.maxY + tol && o.maxY >= b.minY - tol;
  });
}
