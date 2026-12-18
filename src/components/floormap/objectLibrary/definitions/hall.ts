/**
 * The hall and the drawers (Carl 17 dec: "bra hallmöbler, skohylla med hängrör för galgar ... hatthylla ovanpå,
 * sittbänk med skohylla under ... kroklister", "vi har inga nattduksbord heller"). Few cards, many models: Klädhängare
 * is Kroklist · Hatthylla · Klädställ · Hallställ, Skohylla is Öppen · Skoskåp (modelFamilies.ts). Sizes are what Swedish shops
 * sell most of; heights put a hat shelf's top at about 1 850 and a hook rail's hooks within reach.
 */

import type { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

/** A rail of double hooks on the wall, one per ~150 mm. */
export const HOOK_RAIL: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_hook_rail',
  name: 'Kroklist',
  nameKey: 'objects.furniture.hookRail',
  category: 'furniture',
  dimensions: { width: 800, height: 120, depth: 80 },
  grammar: { kind: 'coatRack', form: 'hooks' },
  mount: { wall: 1600 },
  tags: ['kroklist', 'krokar', 'krok', 'klädkrok', 'rockkrok', 'klädhängare', 'hook rail', 'coat hooks', 'hall', 'entré'],
});

/** The functionalist hat shelf: tubes on two brackets, a rail for hangers under it. */
export const HAT_SHELF: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_hat_shelf',
  name: 'Hatthylla',
  nameKey: 'objects.furniture.hatShelf',
  category: 'furniture',
  dimensions: { width: 900, height: 300, depth: 320 },
  grammar: { kind: 'coatRack', form: 'hatShelf' },
  mount: { wall: 1550 },
  tags: ['hatthylla', 'hattbricka', 'klädhängare', 'galgstång', 'hängrör', 'klädstång', 'rörstål', 'funkis', 'hat shelf', 'coat rack', 'hall', 'entré'],
});

/** A coat stand on the floor: a pole on a round foot, arms at the top. */
export const COAT_STAND: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_coat_stand',
  name: 'Klädställ',
  nameKey: 'objects.furniture.coatStand',
  category: 'furniture',
  dimensions: { width: 450, height: 1750, depth: 450 },
  grammar: { kind: 'coatRack', form: 'stand' },
  mount: 'loose',
  tags: ['klädställ', 'rockhängare', 'golvhängare', 'klädhängare', 'coat stand', 'hall', 'entré'],
});

/**
 * The hall in one piece on the floor (Carl 18 dec: "smarta hatthyllor som har stång för galgar under sig, kanske även
 * med några krokar på och ibland även multi funktion med sko hylla längst ned"): a hat shelf on two side frames, the
 * rail for hangers under it, hooks at its ends, and shoes on the floor between the frames.
 */
export const HALL_STAND: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_hall_stand',
  name: 'Hallställ',
  nameKey: 'objects.furniture.hallStand',
  category: 'furniture',
  dimensions: { width: 1000, height: 1900, depth: 400 },
  grammar: { kind: 'coatRack', form: 'hallStand' },
  mount: 'floor',
  tags: ['hallställ', 'hallmöbel', 'hallförvaring', 'klädhängare', 'galgstång', 'hängrör', 'klädstång', 'hatthylla', 'krokar', 'skohylla', 'hall stand', 'hall tree', 'hall', 'entré'],
});

/** Open sloping levels between two sides, a top to put things on. */
export const SHOE_RACK: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_shoe_rack',
  name: 'Skohylla',
  nameKey: 'objects.furniture.shoeRack',
  category: 'furniture',
  dimensions: { width: 800, height: 500, depth: 320 },
  grammar: { kind: 'shoeRack' },
  mount: 'floor',
  tags: ['skohylla', 'skoställ', 'skor', 'skoförvaring', 'shoe rack', 'hall', 'entré'],
});

/** A shallow cabinet with flaps that tilt out from their foot. */
export const SHOE_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_shoe_cabinet',
  name: 'Skoskåp',
  nameKey: 'objects.furniture.shoeCabinet',
  category: 'furniture',
  dimensions: { width: 600, height: 1100, depth: 240 },
  grammar: { kind: 'shoeRack', cabinet: true },
  mount: 'floor',
  tags: ['skoskåp', 'fällfack', 'skor', 'skoförvaring', 'shoe cabinet', 'hall', 'entré'],
});

/** A chest of drawers, as shallow as a hall allows or as deep as a bedroom's: the depth is the thing's. */
export const DRESSER: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_dresser',
  name: 'Byrå',
  nameKey: 'objects.furniture.dresser',
  category: 'furniture',
  dimensions: { width: 800, height: 800, depth: 400 },
  grammar: { kind: 'cabinet', front: 'drawers', plinth: false, loose: true },
  mount: 'floor',
  tags: ['byrå', 'hallbyrå', 'lådor', 'kommod', 'sideboard', 'skänk', 'dresser', 'chest of drawers', 'hall', 'sovrum', 'möbel'],
});

/** By the bed: drawers the bed's height. */
export const BEDSIDE_TABLE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bedside_table',
  name: 'Sängbord',
  nameKey: 'objects.furniture.bedsideTable',
  category: 'furniture',
  dimensions: { width: 450, height: 500, depth: 400 },
  grammar: { kind: 'cabinet', front: 'drawers', plinth: false, loose: true },
  mount: 'floor',
  tags: ['sängbord', 'nattduksbord', 'nattygsbord', 'nattbord', 'bedside table', 'nightstand', 'sovrum', 'möbel'],
});

export const HALL_OBJECTS: UnifiedObjectDefinition[] = [HAT_SHELF, HOOK_RAIL, COAT_STAND, HALL_STAND, SHOE_RACK, SHOE_CABINET, DRESSER, BEDSIDE_TABLE];
