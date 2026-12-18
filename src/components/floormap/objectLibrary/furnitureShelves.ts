/**
 * Möbler in shelves one recognises by a picture (Carl 16 dec: "möble browsing kanske dom borde sorteras i ikon
 * indikativa kategorier"). Each shelf's icon is our own hairline drawing of one of its things seen from the front, so the
 * icons speak the plan's language. A furniture card not listed here lands on Övrigt: a new card is never lost.
 * A card may stand on two shelves (Sittbänk under Sitta and Hall). A family's other models are listed with their
 * first so they have a shelf when searched; browsing shows the family once. Read by the library and by Typ in Detaljer.
 */
import type { UnifiedObjectDefinition } from './types';

export interface FurnitureShelf {
  id: string;
  name: string;
  nameKey: string;
  /** The thing whose front view is the shelf's icon. */
  iconDefId: string;
  ids: string[];
}

export const FURNITURE_SHELVES: FurnitureShelf[] = [
  {
    id: 'sit',
    name: 'Sitta',
    nameKey: 'objectLibrary.shelves.sit',
    iconDefId: 'furniture_sofa_2',
    ids: ['furniture_sofa_3', 'furniture_sofa_2', 'furniture_sofa_corner', 'furniture_armchair', 'furniture_chair', 'furniture_bar_stool', 'furniture_bench', 'furniture_ottoman'],
  },
  {
    id: 'sleep',
    name: 'Sova',
    nameKey: 'objectLibrary.shelves.sleep',
    iconDefId: 'furniture_bed_double',
    ids: ['furniture_bed_double', 'furniture_bed_single', 'furniture_daybed', 'furniture_bedside_table'],
  },
  {
    id: 'tables',
    name: 'Bord',
    nameKey: 'objectLibrary.shelves.tables',
    iconDefId: 'furniture_dining_table',
    ids: ['furniture_dining_table', 'furniture_coffee_table', 'furniture_desk'],
  },
  {
    id: 'storage',
    name: 'Förvara',
    nameKey: 'objectLibrary.shelves.storage',
    iconDefId: 'furniture_wardrobe',
    ids: ['furniture_wardrobe', 'furniture_dresser', 'furniture_bookshelf', 'builtin_bookcase', 'furniture_tv_bench', 'cupboard_tall', 'linen_cupboard', 'cleaning_cupboard', 'drying_cabinet'],
  },
  {
    // Carl 17 dec: what a hall is furnished with. The bench, the mirror and the dresser are on their own shelves too.
    id: 'hall',
    name: 'Hall',
    nameKey: 'objectLibrary.shelves.hall',
    iconDefId: 'furniture_hat_shelf',
    ids: ['furniture_hat_shelf', 'furniture_hook_rail', 'furniture_coat_stand', 'furniture_hall_stand', 'furniture_shoe_rack', 'furniture_shoe_cabinet', 'furniture_bench', 'plumbing_mirror', 'furniture_dresser'],
  },
  {
    id: 'decor',
    name: 'Inreda',
    nameKey: 'objectLibrary.shelves.decor',
    iconDefId: 'furniture_artwork',
    ids: ['decor_plant', 'furniture_artwork', 'plumbing_mirror', 'plumbing_mirror_full', 'plumbing_mirror_lit', 'decor_books', 'furniture_rug', 'furniture_tv'],
  },
];

export const OTHER_SHELF: FurnitureShelf = { id: 'other', name: 'Övrigt', nameKey: 'objectLibrary.shelves.other', iconDefId: '', ids: [] };

/** The given furniture on its shelves, in shelf order and each shelf's own order; empty shelves left out. */
export function onShelves<D extends UnifiedObjectDefinition>(defs: D[]): { shelf: FurnitureShelf; defs: D[] }[] {
  const listed = new Set(FURNITURE_SHELVES.flatMap((s) => s.ids));
  const byId = new Map(defs.map((d) => [d.id, d]));
  const out = FURNITURE_SHELVES.map((shelf) => ({ shelf, defs: shelf.ids.flatMap((id) => byId.get(id) ?? []) }));
  out.push({ shelf: OTHER_SHELF, defs: defs.filter((d) => !listed.has(d.id)) });
  return out.filter((s) => s.defs.length > 0);
}
