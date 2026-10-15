/**
 * What a room type means — the only place that knows. Every rule names its
 * source; a rule without one does not belong here.
 *
 * A type gives defaults and explanations, never force: what someone drew or
 * chose wins over anything below.
 */

import type { RoomType } from './roomType';

/**
 * How the room counts in the home's areas.
 * - `boa` (boarea): living space inside the home.
 * - `bia` (biarea): a secondary space; SS 21054 counts a storage room outside
 *   the home here. Whether a storeroom is outside is told by the walls, so
 *   `planAreas` decides that for `storage` (`biaWhenDetached`).
 * - `outdoor`: a balcony, terrace or patio. SS 21054 measures only what lies
 *   inside the building's walls; an ad quotes it apart ("boarea 90 m²,
 *   balkong 6 m²").
 */
export type AreaKind = 'boa' | 'bia' | 'outdoor';

export interface RoomRules {
  area: AreaKind;
  /** SS 21054: a storeroom that shares no wall with the home's rooms is outside it → biarea. */
  biaWhenDetached: boolean;
}

const LIVING: RoomRules = { area: 'boa', biaWhenDetached: false };

const RULES: Record<RoomType, RoomRules> = {
  bedroom: LIVING,
  living: LIVING,
  kitchen: LIVING,
  bathroom: LIVING,
  wc: LIVING,
  laundry: LIVING,
  hall: LIVING,
  // SS 21054: a förråd inside the home is boarea, one outside it (cellar, attic) biarea.
  storage: { area: 'boa', biaWhenDetached: true },
  // SS 21054: balconies, terraces and patios are outside the measured area.
  balcony: { area: 'outdoor', biaWhenDetached: false },
  other: LIVING,
};

export function roomRules(type: RoomType): RoomRules {
  return RULES[type];
}
