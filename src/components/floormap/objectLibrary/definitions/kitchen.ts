/**
 * Kitchen Object Definitions
 *
 * Drawn by the drawing grammar (`../grammar`), not by hand: each entry says
 * what the object is, and plan, wall view and thumbnail are generated from
 * its real size — a 1 200 mm cabinet gets two doors, not two stretched ones.
 *
 * Standard Swedish/IKEA dimensions:
 * - Base cabinet width: 600mm (also 300, 400, 800, 900, 1000mm variants)
 * - Base cabinet height: 870mm (+ 20mm legs = 890mm)
 * - Base cabinet depth: 600mm
 * - Counter height: 900mm
 * - Wall cabinet height: 600-800mm
 * - Wall cabinet depth: 370mm
 * - Wall cabinet mounting: 1400mm from floor
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

const onWall = (defaultElevationMM: number, canFlip = true) => ({
  attachesToWall: true,
  penetratesWall: false,
  defaultElevationMM,
  side: 'interior' as const,
  canFlip,
  canRotate: true,
});

export const BASE_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'base_cabinet',
  name: 'Underskåp',
  nameKey: 'objects.kitchen.baseCabinet',
  category: 'kitchen',
  dimensions: { width: 600, height: 870, depth: 600 },
  grammar: { kind: 'cabinet' },
  wallBehavior: onWall(0),
  tags: ['kök', 'skåp', 'underskåp', 'köksskåp', 'cabinet', 'base cabinet', 'ikea'],
});

export const WALL_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'wall_cabinet',
  name: 'Överskåp',
  nameKey: 'objects.kitchen.wallCabinet',
  category: 'kitchen',
  dimensions: { width: 600, height: 700, depth: 370 },
  grammar: { kind: 'cabinet' },
  wallBehavior: onWall(1400),
  tags: ['kök', 'skåp', 'överskåp', 'väggskåp', 'wall cabinet', 'upper cabinet', 'ikea'],
});

export const TALL_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'tall_cabinet',
  name: 'Högskåp',
  nameKey: 'objects.kitchen.tallCabinet',
  category: 'kitchen',
  dimensions: { width: 600, height: 2200, depth: 600 },
  grammar: { kind: 'cabinet', code: 'tall' },
  wallBehavior: onWall(0),
  tags: ['kök', 'skåp', 'högskåp', 'hs', 'tall cabinet', 'ikea'],
});

/** The wall cabinet with the microwave already in it, flush under it (F111): no second trip for the microwave. */
export const WALL_MICROWAVE_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'wall_cabinet_microwave',
  name: 'Överskåp för mikro',
  nameKey: 'objects.kitchen.wallCabinetMicrowave',
  category: 'kitchen',
  dimensions: { width: 600, height: 700, depth: 370 },
  grammar: { kind: 'cabinet' },
  wallBehavior: onWall(1400),
  builtIn: { definitionId: 'microwave', bottomMM: 0 },
  tags: ['kök', 'skåp', 'överskåp', 'väggskåp', 'mikro', 'mikrovågsugn', 'inbyggd mikro', 'micro', 'microwave', 'built-in microwave', 'wall cabinet microwave'],
});

/** The tall unit with the oven already in it, at the height kitchens put it: the oven needs no second trip. */
export const TALL_OVEN_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'tall_cabinet_oven',
  name: 'Högskåp för inbyggd ugn',
  nameKey: 'objects.kitchen.tallCabinetOven',
  category: 'kitchen',
  dimensions: { width: 600, height: 2200, depth: 600 },
  grammar: { kind: 'cabinet', code: 'tall' },
  wallBehavior: onWall(0),
  builtIn: { definitionId: 'oven', bottomMM: 800 },
  tags: ['kök', 'skåp', 'högskåp', 'ugn', 'ugnsskåp', 'inbyggnadsugn', 'inbyggd ugn', 'högskåp ugn', 'oven', 'built-in oven', 'oven cabinet', 'oven housing', 'tall cabinet oven'],
});

export const PANTRY: UnifiedObjectDefinition = grammarObject({
  id: 'pantry_cabinet',
  name: 'Skafferi',
  nameKey: 'objects.kitchen.pantry',
  category: 'kitchen',
  dimensions: { width: 600, height: 2200, depth: 600 },
  grammar: { kind: 'cabinet', code: 'pantry' },
  wallBehavior: onWall(0),
  tags: ['kök', 'skafferi', 'sk', 'skåp', 'pantry', 'larder'],
});

export const REFRIGERATOR: UnifiedObjectDefinition = grammarObject({
  id: 'refrigerator',
  name: 'Kylskåp',
  nameKey: 'objects.kitchen.refrigerator',
  category: 'kitchen',
  dimensions: { width: 600, height: 1850, depth: 650 },
  grammar: { kind: 'appliance', code: 'fridge', front: 'tall' },
  wallBehavior: onWall(0),
  tags: ['kök', 'kyl', 'kylskåp', 'k', 'ks', 'k/s', 'refrigerator', 'fridge', 'vitvaror', 'appliance'],
});

export const FREEZER: UnifiedObjectDefinition = grammarObject({
  id: 'freezer',
  name: 'Frys',
  nameKey: 'objects.kitchen.freezer',
  category: 'kitchen',
  dimensions: { width: 600, height: 850, depth: 650 },
  grammar: { kind: 'appliance', code: 'freezer', front: 'tall' },
  wallBehavior: onWall(0),
  tags: ['kök', 'frys', 'frysskåp', 'hög frys', 'bänkfrys', 'freezer', 'vitvaror', 'appliance'],
});

/** Fridge above, freezer below, one carcass: the make most kitchens get (Carl 2026-10-13). */
export const FRIDGE_FREEZER: UnifiedObjectDefinition = grammarObject({
  id: 'fridge_freezer',
  name: 'Kyl/frys',
  nameKey: 'objects.kitchen.fridgeFreezer',
  category: 'kitchen',
  dimensions: { width: 600, height: 1850, depth: 650 },
  grammar: { kind: 'appliance', code: 'fridgeFreezer', front: 'tall' },
  wallBehavior: onWall(0),
  tags: ['kök', 'kyl', 'frys', 'kyl/frys', 'kombi', 'kylfrys', 'fridge freezer', 'combi', 'vitvaror', 'appliance'],
});

export const DISHWASHER: UnifiedObjectDefinition = grammarObject({
  id: 'dishwasher',
  name: 'Diskmaskin',
  nameKey: 'objects.kitchen.dishwasher',
  category: 'kitchen',
  dimensions: { width: 600, height: 820, depth: 600 },
  grammar: { kind: 'appliance', code: 'dishwasher', front: 'panel' },
  wallBehavior: onWall(0, false),
  tags: ['kök', 'disk', 'diskmaskin', 'dishwasher', 'vitvaror', 'appliance'],
});

export const OVEN: UnifiedObjectDefinition = grammarObject({
  id: 'oven',
  name: 'Ugn',
  nameKey: 'objects.kitchen.oven',
  category: 'kitchen',
  dimensions: { width: 600, height: 600, depth: 550 },
  grammar: { kind: 'appliance', code: 'oven', front: 'oven' },
  wallBehavior: onWall(300, false),
  tags: ['kök', 'ugn', 'spis', 'inbyggnadsugn', 'oven', 'vitvaror', 'appliance'],
});

/** Built-in microwave, at the size that fits a wall cabinet (F111): its door takes its slot in the front. */
export const MICROWAVE: UnifiedObjectDefinition = grammarObject({
  id: 'microwave',
  name: 'Mikrovågsugn',
  nameKey: 'objects.kitchen.microwave',
  category: 'kitchen',
  dimensions: { width: 600, height: 380, depth: 350 },
  grammar: { kind: 'appliance', code: 'microwave', front: 'microwave' },
  wallBehavior: onWall(1450, false),
  tags: ['kök', 'mikro', 'mikrovågsugn', 'micro', 'microwave', 'inbyggnad', 'vitvaror', 'appliance'],
});

export const COOKTOP: UnifiedObjectDefinition = grammarObject({
  id: 'cooktop',
  name: 'Häll',
  nameKey: 'objects.kitchen.cooktop',
  category: 'kitchen',
  dimensions: { width: 600, height: 50, depth: 520 },
  grammar: { kind: 'hob' },
  wallBehavior: onWall(900, false),
  tags: ['kök', 'häll', 'spis', 'spishäll', 'spisplatta', 'elspis', 'induktion', 'cooktop', 'hob', 'stove', 'vitvaror'],
});

/**
 * A free-standing stove in the row (Carl 14 dec): the hob on top and the oven under it, one unit from the floor.
 * 900 high: a base unit's 870 and the worktop's 30, so its top lies level with the worktop beside it, which stops at
 * each side of it. A hob in the worktop with an oven under it is the other way; the photos' "stove_4burner" is this.
 */
export const STOVE: UnifiedObjectDefinition = grammarObject({
  id: 'stove',
  name: 'Spis',
  nameKey: 'objects.kitchen.stove',
  category: 'kitchen',
  dimensions: { width: 600, height: 900, depth: 600 },
  grammar: { kind: 'stove' },
  wallBehavior: onWall(0, false),
  tags: ['kök', 'spis', 'ugn', 'spis med ugn', 'fristående spis', 'elspis', 'gasspis', 'stove', 'range', 'cooker', 'freestanding cooker', 'vitvaror', 'appliance'],
});

export const RANGE_HOOD: UnifiedObjectDefinition = grammarObject({
  id: 'range_hood',
  name: 'Köksfläkt',
  nameKey: 'objects.kitchen.rangeHood',
  category: 'kitchen',
  dimensions: { width: 600, height: 400, depth: 500 },
  grammar: { kind: 'hood' },
  wallBehavior: onWall(1500, false),
  tags: ['kök', 'fläkt', 'köksfläkt', 'spisfläkt', 'range hood', 'extractor', 'ventilation'],
});

export const SINK: UnifiedObjectDefinition = grammarObject({
  id: 'kitchen_sink',
  name: 'Diskho',
  nameKey: 'objects.kitchen.sink',
  category: 'kitchen',
  // Goes in a 600 unit, the one it is put over: 800 stuck out over both neighbours.
  dimensions: { width: 560, height: 200, depth: 500 },
  grammar: { kind: 'sink' },
  wallBehavior: onWall(900),
  tags: ['kök', 'disk', 'diskho', 'vask', 'sink', 'kitchen sink', 'vatten'],
});

export const KITCHEN_OBJECTS: UnifiedObjectDefinition[] = [
  BASE_CABINET,
  WALL_CABINET,
  WALL_MICROWAVE_CABINET,
  TALL_CABINET,
  TALL_OVEN_CABINET,
  PANTRY,
  REFRIGERATOR,
  FREEZER,
  FRIDGE_FREEZER,
  DISHWASHER,
  STOVE,
  OVEN,
  MICROWAVE,
  COOKTOP,
  RANGE_HOOD,
  SINK,
];

export default KITCHEN_OBJECTS;
