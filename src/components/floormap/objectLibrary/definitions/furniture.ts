/**
 * Furniture objects — Swedish standard dimensions (mm).
 *
 * Drawn by the grammar (`../grammar/furnitureRules.ts`): loose furniture as an
 * outline on paper, built-in storage in tone. Pillows, seats, doors and shelves
 * follow the real size. The top edge (y = 0) is the back/wall side.
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

export const BED_DOUBLE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bed_double',
  name: 'Dubbelsäng',
  nameKey: 'objects.furniture.bedDouble',
  category: 'furniture',
  dimensions: { width: 1600, height: 550, depth: 2000 },
  grammar: { kind: 'bed' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['säng', 'dubbelsäng', 'bed', 'sovrum', 'möbel'],
});

export const BED_SINGLE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bed_single',
  name: 'Enkelsäng',
  nameKey: 'objects.furniture.bedSingle',
  category: 'furniture',
  dimensions: { width: 900, height: 550, depth: 2000 },
  grammar: { kind: 'bed' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['säng', 'enkelsäng', 'bed', 'sovrum', 'möbel'],
});

export const SOFA_3SEAT: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_sofa_3',
  name: '3-sits soffa',
  nameKey: 'objects.furniture.sofa3',
  category: 'furniture',
  dimensions: { width: 2100, height: 850, depth: 900 },
  grammar: { kind: 'sofa' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['soffa', 'sofa', 'vardagsrum', 'möbel'],
});

export const ARMCHAIR: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_armchair',
  name: 'Fåtölj',
  nameKey: 'objects.furniture.armchair',
  category: 'furniture',
  dimensions: { width: 850, height: 800, depth: 850 },
  grammar: { kind: 'sofa', seats: 1 },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['fåtölj', 'armchair', 'vardagsrum', 'möbel'],
});

export const DINING_TABLE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_dining_table',
  name: 'Matbord',
  nameKey: 'objects.furniture.diningTable',
  category: 'furniture',
  dimensions: { width: 1400, height: 740, depth: 900 },
  grammar: { kind: 'table' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['matbord', 'bord', 'table', 'kök', 'matplats', 'möbel', 'runt bord', 'runt matbord', 'ovalt bord', 'round table', 'rund', 'oval'],
});

/** A rug lies under the furniture: Kantig or Rund like a table, the handles give its size (Carl 30 nov: "inga mattor?!"). */
export const RUG: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_rug',
  name: 'Matta',
  nameKey: 'objects.furniture.rug',
  category: 'furniture',
  dimensions: { width: 2400, height: 10, depth: 1700 },
  grammar: { kind: 'rug' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['matta', 'mattor', 'rug', 'carpet', 'gångmatta', 'hallmatta', 'rund matta', 'ryamatta', 'vardagsrum', 'möbel', 'rund', 'oval'],
});

export const CHAIR: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_chair',
  name: 'Stol',
  nameKey: 'objects.furniture.chair',
  category: 'furniture',
  dimensions: { width: 450, height: 850, depth: 450 },
  grammar: { kind: 'chair' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['stol', 'chair', 'möbel'],
});

export const COFFEE_TABLE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_coffee_table',
  name: 'Soffbord',
  nameKey: 'objects.furniture.coffeeTable',
  category: 'furniture',
  dimensions: { width: 1100, height: 450, depth: 600 },
  grammar: { kind: 'table' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['soffbord', 'coffee table', 'vardagsrum', 'möbel', 'runt soffbord', 'rund', 'oval'],
});

export const WARDROBE: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_wardrobe',
  name: 'Garderob',
  nameKey: 'objects.furniture.wardrobe',
  category: 'furniture',
  dimensions: { width: 1000, height: 2100, depth: 600 },
  grammar: { kind: 'wardrobe' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['garderob', 'wardrobe', 'förvaring', 'sovrum', 'möbel'],
});

/** A full-height cupboard marked the way Swedish plans mark it, against a wall like a wardrobe. */
const cupboard = (id: string, name: string, nameKey: string, code: 'cupboard' | 'linen' | 'cleaning', tags: string[]) =>
  grammarObject({
    id,
    name,
    nameKey,
    category: 'furniture',
    dimensions: { width: 600, height: 2100, depth: 600 },
    grammar: { kind: 'cabinet', code },
    wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
    tags: [...tags, 'skåp', 'förvaring'],
  });

export const CUPBOARD = cupboard('cupboard_tall', 'Skåp', 'objects.furniture.cupboard', 'cupboard', ['s', 'skåp', 'cupboard']);
export const LINEN_CUPBOARD = cupboard('linen_cupboard', 'Linneskåp', 'objects.furniture.linen', 'linen', ['l', 'linneskåp', 'linen']);
export const CLEANING_CUPBOARD = cupboard('cleaning_cupboard', 'Städskåp', 'objects.furniture.cleaning', 'cleaning', ['st', 'städskåp', 'städ', 'broom cupboard']);

export const DESK: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_desk',
  name: 'Skrivbord',
  nameKey: 'objects.furniture.desk',
  category: 'furniture',
  dimensions: { width: 1200, height: 740, depth: 600 },
  grammar: { kind: 'table' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['skrivbord', 'desk', 'arbetsrum', 'möbel'],
});

export const TV_BENCH: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_tv_bench',
  name: 'TV-bänk',
  nameKey: 'objects.furniture.tvBench',
  category: 'furniture',
  dimensions: { width: 1600, height: 500, depth: 400 },
  grammar: { kind: 'cabinet', plinth: false },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['tv-bänk', 'tv', 'mediabänk', 'vardagsrum', 'möbel'],
});

export const BOOKSHELF: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bookshelf',
  name: 'Bokhylla',
  nameKey: 'objects.furniture.bookshelf',
  category: 'furniture',
  dimensions: { width: 800, height: 2000, depth: 300 },
  grammar: { kind: 'shelf' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['bokhylla', 'hylla', 'bookshelf', 'förvaring', 'möbel'],
});

/** A drying cabinet in the laundry, marked TS on Swedish plans; a tall unit against the wall. */
export const DRYING_CABINET: UnifiedObjectDefinition = grammarObject({
  id: 'drying_cabinet',
  name: 'Torkskåp',
  nameKey: 'objects.furniture.dryingCabinet',
  category: 'furniture',
  dimensions: { width: 600, height: 1850, depth: 600 },
  grammar: { kind: 'cabinet', code: 'dryingCabinet' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['ts', 'torkskåp', 'tork', 'tvättstuga', 'drying cabinet', 'skåp'],
});

export const FURNITURE_OBJECTS: UnifiedObjectDefinition[] = [
  CUPBOARD,
  LINEN_CUPBOARD,
  CLEANING_CUPBOARD,
  BED_DOUBLE,
  BED_SINGLE,
  SOFA_3SEAT,
  ARMCHAIR,
  DINING_TABLE,
  CHAIR,
  COFFEE_TABLE,
  RUG,
  WARDROBE,
  DESK,
  TV_BENCH,
  BOOKSHELF,
  DRYING_CABINET,
];

export default FURNITURE_OBJECTS;
