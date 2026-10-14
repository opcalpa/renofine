/**
 * Change what an object IS without moving it: an imported "Vitvara" becomes a
 * dishwasher, an oven, a fridge. The plan footprint (width, depth, place on
 * the wall) is the drawing's and stays; the height and the height above the
 * floor are the new type's, since an import never knows them.
 */
import type { FloorMapShape } from '../../types';
import { FURNITURE_OBJECTS, KITCHEN_OBJECTS, PLUMBING_OBJECTS, type UnifiedObjectDefinition } from '../../objectLibrary';
import { getObjectDef } from './objectModel';
import { objectSize } from './objectSize';

/** The types an object may become, grouped as the picker shows them. Empty = no type row. */
export function retypeChoices(shape: FloorMapShape): { group: 'kitchen' | 'plumbing' | 'furniture'; defs: UnifiedObjectDefinition[] }[] {
  const def = getObjectDef(shape);
  if (!def) return [];
  if (def.category === 'furniture') return [{ group: 'furniture', defs: FURNITURE_OBJECTS }];
  if (['kitchen', 'appliances', 'plumbing', 'custom'].includes(def.category)) {
    return [
      { group: 'kitchen', defs: KITCHEN_OBJECTS },
      { group: 'plumbing', defs: PLUMBING_OBJECTS },
    ];
  }
  return [];
}

/**
 * Shape updates that turn the object into `next`. `name` replaces the shown
 * name (pass it when the old one was only the type's default), else it stays.
 */
export function retypeUpdates(shape: FloorMapShape, next: UnifiedObjectDefinition, name?: string): Partial<FloorMapShape> | null {
  const size = objectSize(shape);
  if (!size || shape.metadata?.unifiedObjectId === next.id) return null;
  const height = next.dimensions.height;
  const bottom = next.wallBehavior.defaultElevationMM;
  const metadata: Record<string, unknown> = {
    ...shape.metadata,
    unifiedObjectId: next.id,
    customWidthMM: size.width,
    ...(size.depth != null ? { customDepthMM: size.depth } : {}),
    elevationHeight: height,
    elevationBottom: bottom,
  };
  // A drawn outline (an L-shaped bench) belongs to the old object, not to a cabinet.
  delete metadata.footprint;
  delete metadata.cornerRadiiMM;
  return {
    metadata,
    objectCategory: next.category as FloorMapShape['objectCategory'],
    ...(name !== undefined ? { name } : {}),
    ...(shape.wallRelative ? { wallRelative: { ...shape.wallRelative, height, elevationBottom: bottom } } : {}),
  };
}
