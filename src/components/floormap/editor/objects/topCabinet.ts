/**
 * Överskåp on a wardrobe (Carl 15 dec: "3 identiska garderober med överskåp", platsbyggda hela vägen till taket).
 * A choice on the wardrobe, not a library card of its own: the sort is still a wardrobe, the cupboard on top is its
 * form (CLAUDE.md "Sorten bor i biblioteket, formen på saken").
 *
 * "Upp till taket" is a relation, not a number (as an opening's "Till taket"): `metadata.topCabinet` 'ceiling'. The
 * object's height is the whole, wardrobe + överskåp, so collisions and the measures see what stands there; the
 * wardrobe's own height is kept in `metadata.bodyMM`. The sync below keeps the whole at the ceiling when a wall's
 * height changes. A height written or dragged by hand is the wardrobe's own (objectVerticalUpdates): the överskåp
 * stays and the sync fills it up to the ceiling; only Inget takes it away.
 */

import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { makeUpdatePatch, type Patch } from '../core/patches';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { DEFAULT_WALL_TOP_MM, wallTopOf } from '../geometry/wallTop';
import { roomDrawnMetrics } from '../sync/roomDrawnMetrics';
import { worldPerMm } from '../core/units';
import { getObjectDef, objectDimensionsMM, objectElevationMM, objectHeightMM, objectPlacement, objectVerticalUpdates, topCabinetMM } from './objectModel';

export type TopCabinet = 'none' | 'ceiling';

/** A wardrobe can have an överskåp; nothing else is asked. */
export function hasTopCabinetChoice(shape: FloorMapShape): boolean {
  return getObjectDef(shape)?.grammar?.kind === 'wardrobe';
}

export function topCabinetOf(shape: FloorMapShape): TopCabinet {
  return hasTopCabinetChoice(shape) && shape.metadata?.topCabinet === 'ceiling' ? 'ceiling' : 'none';
}

/**
 * The ceiling over an object, mm from the floor: the top of the wall it stands against (its lowest point, for a
 * sloping top), else the ceiling of the room it stands in, else the default wall height.
 */
export function ceilingOverMM(shape: FloorMapShape, shapes: FloorMapShape[]): number {
  const wall = shape.wallRelative?.wallId ? shapes.find((s) => s.id === shape.wallRelative!.wallId && s.type === 'wall') : undefined;
  if (wall) {
    const top = wallTopOf(wall);
    // A sloping top: the ceiling over the object's own span along the wall, its lower end (review 15 dec).
    const c = wall.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
    const rel = shape.wallRelative!;
    const length = typeof c?.x1 === 'number' ? Math.hypot(c.x2! - c.x1, c.y2! - c.y1!) / worldPerMm() : 0;
    if (length <= 0 || Math.abs(top.start - top.end) < 1) return Math.min(top.start, top.end);
    const at = (mm: number) => top.start + (top.end - top.start) * Math.min(1, Math.max(0, mm / length));
    const width = objectDimensionsMM(shape)?.width ?? 0;
    return Math.min(at(rel.distanceFromWallStart), at(rel.distanceFromWallStart + width));
  }
  const at = objectPlacement(shape).center;
  const room = shapes.find((s) => {
    if (s.type !== 'room' || (shape.planId && s.planId && s.planId !== shape.planId)) return false;
    const pts = (s.coordinates as PolygonCoordinates | undefined)?.points;
    return !!pts && pts.length >= 3 && pointInPolygon(at, pts);
  });
  return (room && roomDrawnMetrics(room, shapes, DEFAULT_WALL_TOP_MM).ceilingHeightMm) || DEFAULT_WALL_TOP_MM;
}

/** The wardrobe's own height under its överskåp, mm (the whole when it has none; may stand above a low ceiling). */
export function wardrobeBodyMM(shape: FloorMapShape): number {
  const own = shape.metadata?.bodyMM;
  if (topCabinetOf(shape) === 'ceiling' && typeof own === 'number' && own > 0) return own;
  return (objectHeightMM(shape) ?? 0) - topCabinetMM(shape);
}

/** The updates that give a wardrobe its överskåp to the ceiling, or take it away. Null when nothing changes. */
export function topCabinetUpdates(shape: FloorMapShape, next: TopCabinet, shapes: FloorMapShape[]): Partial<FloorMapShape> | null {
  if (!hasTopCabinetChoice(shape) || topCabinetOf(shape) === next) return null;
  const body = wardrobeBodyMM(shape);
  if (next === 'none') {
    const updates = objectVerticalUpdates(shape, { heightMM: body }, true);
    const { topCabinet: _top, bodyMM: _body, ...metadata } = updates.metadata ?? {};
    return { ...updates, metadata };
  }
  const whole = Math.max(body, ceilingOverMM(shape, shapes) - (objectElevationMM(shape) ?? 0));
  const updates = objectVerticalUpdates(shape, { heightMM: whole }, true);
  return { ...updates, metadata: { ...updates.metadata, topCabinet: 'ceiling', bodyMM: body } };
}

/** Wardrobes with an överskåp to the ceiling, and what was dragged "Till taket", follow it: a higher or lower wall takes the top along. */
export function buildTopCabinetSyncPatches(shapes: FloorMapShape[]): Patch[] {
  const patches: Patch[] = [];
  for (const shape of shapes) {
    if (shape.metadata?.topCabinet !== 'ceiling' || !hasTopCabinetChoice(shape)) continue;
    const body = wardrobeBodyMM(shape);
    const whole = Math.round(Math.max(body, ceilingOverMM(shape, shapes) - (objectElevationMM(shape) ?? 0)));
    if (whole === objectHeightMM(shape)) continue;
    patches.push(makeUpdatePatch(shape, objectVerticalUpdates(shape, { heightMM: whole }, true)));
  }
  // Whatever was dragged "Till taket" (heightsTogether) keeps its top there: a higher wall, a lifted cabinet.
  for (const shape of shapes) {
    if (shape.metadata?.toCeiling !== true || topCabinetOf(shape) === 'ceiling' || shape.locked) continue;
    const whole = Math.round(ceilingOverMM(shape, shapes) - (objectElevationMM(shape) ?? 0));
    if (whole < 1 || whole === objectHeightMM(shape)) continue;
    patches.push(makeUpdatePatch(shape, objectVerticalUpdates(shape, { heightMM: whole }, true)));
  }
  return patches;
}
