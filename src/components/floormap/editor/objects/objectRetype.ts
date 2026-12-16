/**
 * Change what an object IS without moving it: an imported "Vitvara" becomes a
 * dishwasher, an oven, a fridge. The plan footprint (width, depth, place on
 * the wall) is the drawing's and stays; the height and the height above the
 * floor are the new type's, since an import never knows them.
 */
import type { FloorMapShape } from '../../types';
import { ELECTRICAL_OBJECTS, FURNITURE_OBJECTS, KITCHEN_OBJECTS, PLUMBING_OBJECTS, type UnifiedObjectDefinition } from '../../objectLibrary';
import { getObjectDef } from './objectModel';
import { objectSize } from './objectSize';
import { CHAIR_SEAT_MM } from '../../objectLibrary/grammar/furnitureRules';

/**
 * Electrical objects change within their own family: a socket becomes a double
 * or a USB socket, a switch a dimmer, a ceiling lamp a downlight. Never a
 * socket into a lamp: those are different points on the electrician's drawing.
 */
const ELECTRICAL_FAMILIES: string[][] = [
  ['single_outlet', 'double_outlet', 'usb_outlet', 'data_outlet', 'tv_outlet'],
  ['light_switch', 'dimmer_switch'],
  ['ceiling_lamp', 'pendant_lamp', 'wall_lamp', 'downlight', 'surface_spot', 'spotlight', 'spot_track'],
];

/** The types an object may become, grouped as the picker shows them. Empty = no type row. */
export function retypeChoices(shape: FloorMapShape): { group: 'kitchen' | 'plumbing' | 'furniture' | 'electrical'; defs: UnifiedObjectDefinition[] }[] {
  const def = getObjectDef(shape);
  if (!def) return [];
  if (def.category === 'electrical') {
    const family = ELECTRICAL_FAMILIES.find((f) => f.includes(def.id));
    const defs = family ? ELECTRICAL_OBJECTS.filter((d) => family.includes(d.id)) : [];
    return defs.length > 1 ? [{ group: 'electrical', defs }] : [];
  }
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
  // A chair without a back stays without one as a bar stool, as high as the new seat; anything else drops the choice.
  const backless = shape.metadata?.chairBack === 'none' && next.grammar?.kind === 'chair';
  const height = backless && next.grammar?.kind === 'chair' ? next.grammar.seatMM ?? CHAIR_SEAT_MM : next.dimensions.height;
  const bottom = next.wallBehavior.defaultElevationMM;
  const metadata: Record<string, unknown> = {
    ...shape.metadata,
    unifiedObjectId: next.id,
    customWidthMM: size.width,
    ...(size.depth != null ? { customDepthMM: size.depth } : {}),
    elevationHeight: height,
    elevationBottom: bottom,
  };
  // An electrical point is its symbol, not a drawn footprint: it takes the new type's own size.
  if (next.category === 'electrical') {
    delete metadata.customWidthMM;
    delete metadata.customDepthMM;
  }
  if (!backless) delete metadata.chairBack;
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
