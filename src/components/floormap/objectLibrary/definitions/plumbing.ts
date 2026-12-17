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
  // Its flush plate on the wall over it, 1 000 up, comes with it (and goes with it).
  builtIn: { definitionId: 'plumbing_flush_plate', bottomMM: 900, atWall: true },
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
  tags: ['spegel', 'väggspegel', 'mirror', 'badrum', 'hall'],
});

/** A full-length mirror on the wall (Helfigur, Carl 17 dec): from just above the floor to above one's head. */
export const FULL_MIRROR: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_mirror_full',
  name: 'Helfigursspegel',
  nameKey: 'objects.plumbing.mirrorFull',
  category: 'plumbing',
  dimensions: { width: 500, height: 1600, depth: 30 },
  grammar: { kind: 'mirror' },
  mount: { wall: 250 },
  tags: ['spegel', 'helfigur', 'helfigursspegel', 'helkropp', 'hallspegel', 'golvspegel', 'full length mirror', 'mirror', 'hall', 'sovrum'],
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

// ─── The vanity and its basins (object-host-ceiling-and-bath step 2, Jossi's bathroom) ───

/** Set down into a vanity's top: the bowl under the top, only the rim and the tap above it. */
export const INSET_BASIN: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_basin_inset',
  name: 'Nedsänkt tvättställ',
  nameKey: 'objects.plumbing.basinInset',
  category: 'plumbing',
  // The box is the room above the top the tap needs; the bowl goes down into the vanity.
  dimensions: { width: 480, height: 200, depth: 380 },
  grammar: { kind: 'basin', inset: true },
  mount: { wall: 850 },
  tags: ['tvättställ', 'nedsänkt', 'infällt', 'handfat', 'ts', 'kommod', 'inset basin', 'badrum', 'vvs'],
});

/** A wall-hung vanity with drawers, its basin already set into the top (top at 850). */
export const VANITY: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_vanity',
  name: 'Kommod med tvättställ',
  nameKey: 'objects.plumbing.vanity',
  category: 'plumbing',
  dimensions: { width: 600, height: 450, depth: 460 },
  grammar: { kind: 'cabinet', front: 'drawers' },
  mount: { wall: 400 },
  builtIn: { definitionId: 'plumbing_basin_inset', bottomMM: 450, frontSetbackMM: 40 },
  tags: ['kommod', 'badrumskommod', 'tvättställsskåp', 'tvättställ', 'handfat', 'vanity', 'badrum', 'vvs'],
});

/** The double vanity: two basins in one top, one over each half. */
export const VANITY_DOUBLE: UnifiedObjectDefinition = grammarObject({
  id: 'plumbing_vanity_double',
  name: 'Dubbel kommod med två tvättställ',
  nameKey: 'objects.plumbing.vanityDouble',
  category: 'plumbing',
  dimensions: { width: 1200, height: 450, depth: 460 },
  grammar: { kind: 'cabinet', front: 'drawers' },
  mount: { wall: 400 },
  builtIn: { definitionId: 'plumbing_basin_inset', bottomMM: 450, count: 2, frontSetbackMM: 40 },
  tags: ['kommod', 'dubbel', 'dubbelkommod', 'två tvättställ', 'badrumskommod', 'tvättställ', 'vanity', 'double vanity', 'badrum', 'vvs'],
});

export const PLUMBING_OBJECTS: UnifiedObjectDefinition[] = [
  VANITY,
  VANITY_DOUBLE,
  INSET_BASIN,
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
  FULL_MIRROR,
  LIT_MIRROR,
  WASHING_MACHINE,
  FLOOR_DRAIN,
];

export default PLUMBING_OBJECTS;
