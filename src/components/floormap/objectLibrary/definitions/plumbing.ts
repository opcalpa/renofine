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
  tags: ['handfat', 'tvättställ', 'ts', 'sink', 'badrum', 'vvs'],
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

// ─── Wet room, first batch through the intake flow (Jossi's bathroom, 2026-10-13) ───

export const WALL_HUNG_TOILET: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_toilet_wall_hung',
  name: 'Vägghängd WC',
  nameKey: 'objects.plumbing.toiletWallHung',
  category: 'plumbing',
  // Seat 420 above the floor: a 320 bowl hung 100 up.
  dimensions: { width: 360, height: 320, depth: 540 },
  grammar: { kind: 'toilet', wallHung: true },
  mount: { wall: 100 },
  tags: ['vägghängd', 'wc', 'toalett', 'toilet', 'wall hung', 'badrum', 'vvs'],
});

export const FLUSH_PLATE: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_flush_plate',
  name: 'Spolplatta',
  nameKey: 'objects.plumbing.flushPlate',
  category: 'plumbing',
  dimensions: { width: 250, height: 165, depth: 15 },
  grammar: { kind: 'flushPlate' },
  mount: { wall: 1000 },
  tags: ['spolplatta', 'spolknapp', 'flush plate', 'wc', 'badrum', 'vvs'],
});

export const BUILT_IN_BATHTUB: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_bathtub_built_in',
  name: 'Inbyggt badkar',
  nameKey: 'objects.plumbing.bathtubBuiltIn',
  category: 'plumbing',
  dimensions: { width: 1700, height: 580, depth: 750 },
  grammar: { kind: 'bathtub', builtIn: true },
  mount: 'floor',
  canFlip: true,
  tags: ['badkar', 'inbyggt', 'kakelfront', 'bathtub', 'built-in', 'badrum', 'vvs'],
});

export const TOWEL_RAIL: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_towel_rail',
  name: 'Handdukstork',
  nameKey: 'objects.plumbing.towelRail',
  category: 'plumbing',
  dimensions: { width: 500, height: 800, depth: 100 },
  grammar: { kind: 'towelRail' },
  mount: { wall: 300 },
  tags: ['handdukstork', 'handdukstork el', 'towel rail', 'towel warmer', 'badrum', 'vvs'],
});

export const SHOWER_SET: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_shower_set',
  name: 'Duschset',
  nameKey: 'objects.plumbing.showerSet',
  category: 'plumbing',
  // Mixer at ~1 000, the rail to ~2 050.
  dimensions: { width: 200, height: 1100, depth: 80 },
  grammar: { kind: 'showerSet' },
  mount: { wall: 950 },
  tags: ['duschset', 'duschstång', 'handdusch', 'blandare', 'shower set', 'badrum', 'vvs'],
});

export const RAIN_SHOWER: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_rain_shower',
  name: 'Takdusch',
  nameKey: 'objects.plumbing.rainShower',
  category: 'plumbing',
  // A Ø 300 head on a 400 arm from the wall, 2 100 up.
  dimensions: { width: 300, height: 100, depth: 400 },
  grammar: { kind: 'rainShower' },
  mount: { wall: 2100 },
  tags: ['takdusch', 'regndusch', 'duschhuvud', 'rain shower', 'badrum', 'vvs'],
});

export const MIRROR: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_mirror',
  name: 'Spegel',
  nameKey: 'objects.plumbing.mirror',
  category: 'plumbing',
  dimensions: { width: 600, height: 800, depth: 30 },
  grammar: { kind: 'mirror' },
  mount: { wall: 1100 },
  tags: ['spegel', 'mirror', 'badrum'],
});

export const LIT_MIRROR: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_mirror_lit',
  name: 'Spegel med belysning',
  nameKey: 'objects.plumbing.mirrorLit',
  category: 'plumbing',
  dimensions: { width: 800, height: 700, depth: 40 },
  grammar: { kind: 'mirror', lit: true },
  mount: { wall: 1150 },
  tags: ['spegel', 'belysning', 'led', 'mirror', 'lit mirror', 'badrum'],
});

export const PLUMBING_OBJECTS: UnifiedObjectDefinition[] = [
  TOILET,
  WALL_HUNG_TOILET,
  FLUSH_PLATE,
  BATHROOM_SINK,
  SHOWER,
  SHOWER_SET,
  RAIN_SHOWER,
  BATHTUB,
  BUILT_IN_BATHTUB,
  TOWEL_RAIL,
  MIRROR,
  LIT_MIRROR,
  WASHING_MACHINE,
  FLOOR_DRAIN,
];

export default PLUMBING_OBJECTS;
