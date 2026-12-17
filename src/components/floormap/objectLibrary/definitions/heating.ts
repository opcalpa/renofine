/**
 * Heating — the panel radiator and the site-built cover that stands in front
 * of it, the hot-water heater, and a sauna's stove and benches. Drawn by the grammar (`../grammar/heatRules.ts`). Category 'hvac',
 * the shelf ventilation objects join later (ventilation-sheet-and-objects).
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

export const RADIATOR: UnifiedObjectDefinition = grammarObject({
  id: 'hvac_radiator',
  name: 'Element',
  nameKey: 'objects.hvac.radiator',
  category: 'hvac',
  // A type 22 panel, 1 000 × 600, hung 150 above the floor.
  dimensions: { width: 1000, height: 600, depth: 100 },
  grammar: { kind: 'radiator' },
  mount: { wall: 150 },
  tags: ['element', 'radiator', 'värme', 'panelradiator', 'heating'],
});

export const RADIATOR_COVER: UnifiedObjectDefinition = grammarObject({
  id: 'hvac_radiator_cover',
  name: 'Elementskydd',
  nameKey: 'objects.hvac.radiatorCover',
  category: 'hvac',
  dimensions: { width: 1100, height: 850, depth: 200 },
  grammar: { kind: 'radiatorCover' },
  mount: 'floor',
  tags: ['elementskydd', 'elementskåp', 'radiator cover', 'platsbyggt', 'snickeri', 'värme'],
});

export const WATER_HEATER: UnifiedObjectDefinition = grammarObject({
  id: 'hvac_water_heater',
  name: 'Varmvattenberedare',
  nameKey: 'objects.hvac.waterHeater',
  category: 'hvac',
  // A 300 l tank: Ø 600, 1 800 high, on the floor by a wall (the pannrum).
  dimensions: { width: 600, height: 1800, depth: 600 },
  grammar: { kind: 'waterHeater' },
  mount: 'floor',
  tags: ['varmvattenberedare', 'vvb', 'beredare', 'varmvatten', 'pannrum', 'water heater', 'boiler'],
});

export const SAUNA_HEATER: UnifiedObjectDefinition = grammarObject({
  id: 'hvac_sauna_heater',
  name: 'Bastuaggregat',
  nameKey: 'objects.hvac.saunaHeater',
  category: 'hvac',
  dimensions: { width: 450, height: 700, depth: 400 },
  grammar: { kind: 'saunaHeater' },
  mount: 'floor',
  tags: ['bastuaggregat', 'aggregat', 'bastu', 'bastuugn', 'sauna heater', 'sauna stove'],
});

export const SAUNA_BENCH: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_sauna_bench',
  name: 'Bastulave',
  nameKey: 'objects.plumbing.saunaBench',
  category: 'plumbing',
  // Two levels along one wall: the upper 600 deep at 1 000, the step in front at 450.
  dimensions: { width: 1800, height: 1000, depth: 1100 },
  grammar: { kind: 'saunaBench' },
  mount: 'floor',
  roundsCorner: 'piece',
  tags: ['bastulave', 'lave', 'bastu', 'bastubänk', 'sauna bench', 'sauna'],
});

// The bench is listed here with the stove, but shown under Badrum & VVS by its category.
export const HEATING_OBJECTS: UnifiedObjectDefinition[] = [RADIATOR, RADIATOR_COVER, WATER_HEATER, SAUNA_HEATER, SAUNA_BENCH];
