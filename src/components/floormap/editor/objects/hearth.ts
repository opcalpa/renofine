/**
 * Golvskydd and Form on an open fireplace (dom 7 dec, docs/beslut-fable-2026-12-07-horn-spis-och-foto-till-platsbygge.md
 * § 1–2). The golvskydd is stored on the fireplace (`metadata.hearth`) and drawn with it; the form is which of the
 * two fireplace sorts it is, changed in place (the corner one is the same thing with its front cut at 45°).
 */
import type { FloorMapShape } from '../../types';
import type { FireplaceCorner, FireplaceLook, Hearth, HearthMaterial } from '../../objectLibrary/grammar/types';
import { BRICK_RAISED_MM, HEARTH_FRONT_MM, hearthAreaM2, hearthFrontAt, hearthGripAt, parseFireplaceLook, parseHearth } from '../../objectLibrary/grammar/buildingRules';
import { getObjectDef, objectDimensionsMM, objectPlacement } from './objectModel';
import { worldPerMm } from '../core/units';
import { retypeUpdates } from './objectRetype';
import { getUnifiedObjectById } from '../../objectLibrary';

export const FIREPLACE_ID = 'structure_fireplace';
export const FIREPLACE_CORNER_ID = 'structure_fireplace_corner';

export const isFireplace = (shape: FloorMapShape): boolean => getObjectDef(shape)?.grammar?.kind === 'fireplace';
export const isCornerFireplace = (shape: FloorMapShape): boolean => getObjectDef(shape)?.id === FIREPLACE_CORNER_ID;
/** A straight fireplace: its depth is how far it goes out into the room ("Går ut i rummet", dom 12 dec § 1.2). */
export const isStraightFireplace = (shape: FloorMapShape): boolean => isFireplace(shape) && !isCornerFireplace(shape);
/** Where it stands: straight, in a corner cut at 45° (true), or in a corner as a square block (Front Rak hörna). */
export const fireplaceCorner = (shape: FloorMapShape): FireplaceCorner =>
  isCornerFireplace(shape) ? (parseFireplaceLook(shape.metadata?.fireplace).front === 'square' ? 'square' : true) : false;

/** The golvskydd as stored, or undefined for none. */
export const hearthOf = (shape: FloorMapShape): Hearth | undefined => parseHearth(shape.metadata?.hearth);

/** The metadata for a new material: brick a course up, the others flush; the reach and the edge stay. */
export function hearthWithMaterial(shape: FloorMapShape, material: HearthMaterial | null): Record<string, unknown> {
  const meta = { ...shape.metadata };
  if (!material) {
    delete meta.hearth;
    return meta;
  }
  const was = hearthOf(shape);
  meta.hearth = {
    material,
    frontMM: was?.frontMM ?? HEARTH_FRONT_MM,
    raisedMM: material === 'brick' ? BRICK_RAISED_MM : 0,
    round: was?.round ?? false,
  };
  return meta;
}

/** The metadata with one part of the golvskydd changed. */
export function hearthWith(shape: FloorMapShape, change: Partial<Hearth>): Record<string, unknown> {
  const was = hearthOf(shape);
  if (!was) return { ...shape.metadata };
  return { ...shape.metadata, hearth: { ...was, ...change } };
}

/** The metadata with the breast's surface or shelf changed (dom 12 dec § 2); the rest of the look stays. */
export function fireplaceLookWith(shape: FloorMapShape, change: Partial<FireplaceLook>): Record<string, unknown> {
  return { ...shape.metadata, fireplace: { ...parseFireplaceLook(shape.metadata?.fireplace), ...change } };
}

/** Its area in m² (Mängder), 0 when it has none. */
export function hearthArea(shape: FloorMapShape): number {
  const hearth = hearthOf(shape);
  const dims = objectDimensionsMM(shape);
  if (!hearth || !dims || !isFireplace(shape)) return 0;
  return hearthAreaM2(fireplaceCorner(shape), { w: dims.width, d: dims.depth }, hearth);
}

/**
 * The updates that make a fireplace straight or a corner one, in place: the other sort with its own footprint
 * (a breast 800 × 350 is no corner fireplace), the golvskydd kept. Null when it already is.
 */
export function fireplaceFormUpdates(shape: FloorMapShape, toCorner: boolean): Partial<FloorMapShape> | null {
  if (!isFireplace(shape) || isCornerFireplace(shape) === toCorner) return null;
  const next = getUnifiedObjectById(toCorner ? FIREPLACE_CORNER_ID : FIREPLACE_ID);
  if (!next) return null;
  // The name follows the form when it was only the sort's own.
  const def = getObjectDef(shape);
  const named = shape.name && def && shape.name !== def.name ? undefined : next.name;
  const updates = retypeUpdates(shape, next, named);
  if (!updates?.metadata) return null;
  return { ...updates, metadata: { ...updates.metadata, customWidthMM: next.dimensions.width, customDepthMM: next.dimensions.depth } };
}

/** The footprint a fireplace has in the given form, mm. */
export function fireplaceFootprintMM(shape: FloorMapShape, corner: boolean): { width: number; depth: number } | null {
  if (isCornerFireplace(shape) === corner) return objectDimensionsMM(shape);
  const def = getUnifiedObjectById(corner ? FIREPLACE_CORNER_ID : FIREPLACE_ID);
  return def ? { width: def.dimensions.width, depth: def.dimensions.depth } : null;
}

/** The golvskydd's grip in the plan, in the object's centred frame (world units), or null when it has none. */
export function hearthGripLocal(shape: FloorMapShape): { x: number; y: number } | null {
  const hearth = hearthOf(shape);
  const dims = objectDimensionsMM(shape);
  if (!hearth || !dims || !isFireplace(shape)) return null;
  const g = hearthGripAt(fireplaceCorner(shape), { w: dims.width, d: dims.depth }, hearth);
  const ppm = worldPerMm();
  return { x: (g.x - dims.width / 2) * ppm, y: (g.y - dims.depth / 2) * ppm };
}

/** How far out the golvskydd goes with its grip at the world point `at`: 10 mm steps, `free` to the millimetre. */
export function hearthFrontFromWorld(shape: FloorMapShape, at: { x: number; y: number }, free = false): number | null {
  const hearth = hearthOf(shape);
  const dims = objectDimensionsMM(shape);
  if (!hearth || !dims) return null;
  const { center, rotation } = objectPlacement(shape);
  const r = (rotation * Math.PI) / 180;
  const ppm = worldPerMm();
  const vx = (at.x - center.x) / ppm, vy = (at.y - center.y) / ppm;
  const local = { x: vx * Math.cos(r) + vy * Math.sin(r) + dims.width / 2, y: -vx * Math.sin(r) + vy * Math.cos(r) + dims.depth / 2 };
  const f = hearthFrontAt(fireplaceCorner(shape), { w: dims.width, d: dims.depth }, hearth, local);
  return free ? Math.round(f) : Math.round(f / 10) * 10;
}
