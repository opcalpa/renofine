/**
 * The catalog itself: every sort and the lookup by id. Its own module, free of components,
 * so the store's size guard (editor/objects/oneSize.ts) can read it without an import cycle.
 */
import { IMPORTED_FIXTURE } from './definitions/custom';

// Get all objects
import { ELECTRICAL_OBJECTS } from './definitions/electrical';
import { KITCHEN_OBJECTS } from './definitions/kitchen';
import { PLUMBING_OBJECTS } from './definitions/plumbing';
import { FURNITURE_OBJECTS } from './definitions/furniture';
import { HEATING_OBJECTS } from './definitions/heating';
import { BUILDING_OBJECTS } from './definitions/building';
import { CUSTOM_OBJECTS } from './definitions/custom';
import type { UnifiedObjectDefinition } from './types';

export const ALL_OBJECTS: UnifiedObjectDefinition[] = [
  ...ELECTRICAL_OBJECTS,
  ...KITCHEN_OBJECTS,
  ...PLUMBING_OBJECTS,
  ...FURNITURE_OBJECTS,
  ...HEATING_OBJECTS,
  ...BUILDING_OBJECTS,
  ...CUSTOM_OBJECTS,
];

/**
 * Get object definition by ID
 */
/** Ids of the old library that mean a card of this one: the old "Spis (4 plattor)" is the free-standing stove. */
const SAME_AS: Record<string, string> = { stove_4burner: 'stove' };

export function getUnifiedObjectById(id: string): UnifiedObjectDefinition | undefined {
  const own = SAME_AS[id] ?? id;
  // Imported fixtures resolve like any object but are never listed in the library.
  return ALL_OBJECTS.find(obj => obj.id === own) ?? (id === IMPORTED_FIXTURE.id ? IMPORTED_FIXTURE : undefined);
}

