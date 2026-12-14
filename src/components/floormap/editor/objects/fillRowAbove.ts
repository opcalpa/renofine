/**
 * "Överskåp över raden": wall cabinets over a run of base units in one step,
 * each as wide as the unit under it. Over the hob the place goes to the
 * extractor hood; over a tall unit (fridge, pantry) a top cabinet closes the
 * gap to the ceiling. A place that already has something up there is left
 * alone, so running it twice adds nothing.
 */
import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { execute } from '../core/commands';
import { getObjectDef, worldFromWallRelative } from './objectModel';
import { isSizedObject, objectSize, objectSizeUpdates } from './objectSize';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

const UPPER_FROM_MM = 1300;
const BASE_MAX_MM = 950;
const TALL_FROM_MM = 1400;
const MIN_TOP_CABINET_MM = 250;

interface Slot {
  defId: 'wall_cabinet' | 'range_hood';
  rel: WallRel;
  /** Along the wall: the unit's under it. */
  width: number;
  depth: number;
  height: number;
  bottom: number;
}

/** Where the cooking is: a hob set into the worktop or a free-standing stove (spis). */
export const isCooker = (s: FloorMapShape) => {
  const kind = getObjectDef(s)?.grammar?.kind;
  return kind === 'hob' || kind === 'stove';
};

const overlaps = (a: WallRel, s: number, e: number) =>
  a.distanceFromWallStart < e - 1 && a.distanceFromWallStart + a.width > s + 1;

/** The units this applies to: kitchen units standing on the floor against one wall. */
export function fillAboveUnits(objects: FloorMapShape[]): FloorMapShape[] {
  const units = objects.filter(
    (o) => isSizedObject(o) && o.wallRelative && getObjectDef(o)?.category === 'kitchen' && (objectSize(o)?.bottom ?? 0) < 50
  );
  const walls = new Set(units.map((u) => u.wallRelative!.wallId));
  return walls.size === 1 ? units : [];
}

/** Where the new upper units go. Pure, for the menu's "is there anything to do". */
export function fillAboveSlots(objects: FloorMapShape[], shapes: FloorMapShape[]): Slot[] {
  const units = fillAboveUnits(objects);
  if (!units.length) return [];
  const wallId = units[0].wallRelative!.wallId;
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const wallH = wall?.heightMM ?? 2400;
  const onWall = shapes.filter((s) => s.wallRelative?.wallId === wallId && isSizedObject(s));
  const upper = onWall.filter((s) => (objectSize(s)?.bottom ?? 0) >= UPPER_FROM_MM).map((s) => s.wallRelative!);
  // A hob in the worktop or a free-standing stove: the hood goes over either, never a wall cabinet.
  const hobs = onWall.filter((s) => isCooker(s)).map((s) => s.wallRelative!);
  const wallCab = getUnifiedObjectById('wall_cabinet')!;
  const hood = getUnifiedObjectById('range_hood')!;

  const slots: Slot[] = [];
  for (const u of units) {
    const rel = u.wallRelative!;
    const size = objectSize(u)!;
    const s = rel.distanceFromWallStart, e = s + rel.width;
    const top = size.bottom! + (size.height ?? 0);
    if (upper.some((r) => overlaps(r, s, e))) continue;
    // Keep the back against the wall: on the wall's − side the stored offset is the front edge.
    const placeAt = (depth: number): WallRel => {
      const minusSide = rel.perpendicularOffset + rel.depth / 2 < 0;
      return { ...rel, depth, perpendicularOffset: minusSide ? rel.perpendicularOffset + (rel.depth - depth) : rel.perpendicularOffset };
    };
    if ((size.height ?? 0) >= TALL_FROM_MM) {
      const h = wallH - top;
      if (h >= MIN_TOP_CABINET_MM) slots.push({ defId: 'wall_cabinet', rel: placeAt(rel.depth), width: size.width, depth: rel.depth, height: h, bottom: top });
      continue;
    }
    if ((size.height ?? 0) > BASE_MAX_MM) continue;
    if (hobs.some((r) => overlaps(r, s, e))) {
      const d = hood.dimensions.depth;
      slots.push({ defId: 'range_hood', rel: placeAt(d), width: size.width, depth: d, height: hood.dimensions.height, bottom: hood.wallBehavior.defaultElevationMM });
      continue;
    }
    const d = wallCab.dimensions.depth;
    const bottom = wallCab.wallBehavior.defaultElevationMM;
    slots.push({ defId: 'wall_cabinet', rel: placeAt(d), width: size.width, depth: d, height: Math.min(wallCab.dimensions.height, wallH - bottom), bottom });
  }
  return slots;
}

/** Place them (call inside a transaction). Returns the new shapes' ids. */
export function fillRowAbove(objects: FloorMapShape[], shapes: FloorMapShape[]): string[] {
  const wall = (id: string) => shapes.find((s) => s.id === id && s.type === 'wall');
  const ids: string[] = [];
  for (const slot of fillAboveSlots(objects, shapes)) {
    const host = wall(slot.rel.wallId);
    if (!host) continue;
    const rel: WallRel = { ...slot.rel, height: slot.height, elevationBottom: slot.bottom };
    const placed = worldFromWallRelative(rel, host);
    if (!placed) continue;
    const shape = execute('object.place', { definitionId: slot.defId, center: placed.center, rotation: placed.rotation, wallRelative: rel });
    if (!shape) continue;
    const updates = objectSizeUpdates(shape, { width: rel.width, depth: slot.depth, height: slot.height, bottom: slot.bottom }, shapes, { along: 'start' });
    if (updates) execute('shape.update', { id: shape.id, updates });
    ids.push(shape.id);
  }
  return ids;
}
