/**
 * Plumbing / bathroom objects — Swedish standard dimensions (mm).
 *
 * Drawn by the grammar (`../grammar/bathRules.ts`): porcelain in tone, the
 * shower floor left open, the washer by its code. The top edge (y = 0) is the
 * wall side, matching the kitchen.
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

export const TOILET: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_toilet',
  name: 'Toalett',
  nameKey: 'objects.plumbing.toilet',
  category: 'plumbing',
  dimensions: { width: 370, height: 800, depth: 650 },
  grammar: { kind: 'toilet' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['toalett', 'wc', 'toilet', 'badrum', 'vvs'],
});

export const BATHROOM_SINK: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_sink',
  name: 'Handfat',
  nameKey: 'objects.plumbing.sink',
  category: 'plumbing',
  dimensions: { width: 600, height: 200, depth: 450 },
  grammar: { kind: 'basin' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 850, side: 'interior', canFlip: false, canRotate: true },
  tags: ['handfat', 'tvättställ', 'sink', 'badrum', 'vvs'],
});

export const SHOWER: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_shower',
  name: 'Dusch',
  nameKey: 'objects.plumbing.shower',
  category: 'plumbing',
  dimensions: { width: 900, height: 2000, depth: 900 },
  grammar: { kind: 'shower' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: true, canRotate: true },
  tags: ['dusch', 'duschhörna', 'shower', 'badrum', 'vvs'],
});

export const BATHTUB: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_bathtub',
  name: 'Badkar',
  nameKey: 'objects.plumbing.bathtub',
  category: 'plumbing',
  dimensions: { width: 1700, height: 600, depth: 700 },
  grammar: { kind: 'bathtub' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: true, canRotate: true },
  tags: ['badkar', 'bathtub', 'kar', 'badrum', 'vvs'],
});

export const WASHING_MACHINE: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_washing_machine',
  name: 'Tvättmaskin',
  nameKey: 'objects.plumbing.washingMachine',
  category: 'plumbing',
  dimensions: { width: 600, height: 850, depth: 600 },
  grammar: { kind: 'appliance', code: 'washer', front: 'drum' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['tvättmaskin', 'washing machine', 'tvätt', 'vvs'],
});

export const FLOOR_DRAIN: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_floor_drain',
  name: 'Golvbrunn',
  nameKey: 'objects.plumbing.floorDrain',
  category: 'plumbing',
  dimensions: { width: 150, height: 50, depth: 150 },
  grammar: { kind: 'drain' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: false },
  tags: ['golvbrunn', 'brunn', 'drain', 'badrum', 'vvs'],
});

export const PLUMBING_OBJECTS: UnifiedObjectDefinition[] = [
  TOILET,
  BATHROOM_SINK,
  SHOWER,
  BATHTUB,
  WASHING_MACHINE,
  FLOOR_DRAIN,
];

export default PLUMBING_OBJECTS;
