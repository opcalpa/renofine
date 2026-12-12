/**
 * Building parts — a column, an open fireplace and stairs. What an import cannot draw
 * as a wall (a half-round column at the end of a room, a chimney breast with
 * its hearth) is an object here, so it can be drawn by hand the same way
 * (CLAUDE.md: import builds only what you can draw yourself). Drawn by the
 * grammar (`../grammar/buildingRules.ts`).
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

export const PILLAR: UnifiedObjectDefinition = grammarObject({
  id: 'structure_pillar',
  name: 'Pelare',
  nameKey: 'objects.structure.pillar',
  category: 'structure',
  // Floor to a standard ceiling; Ø 300.
  dimensions: { width: 300, height: 2500, depth: 300 },
  grammar: { kind: 'pillar' },
  mount: 'loose',
  // The form is a row on the pillar (domen 8 dec § 5); these words find it and put it out in that form.
  tags: ['pelare', 'kolonn', 'rund', 'stolpe', 'column', 'pillar', 'byggdel', 'halvpelare', 'halvrund', 'pilaster', 'kvartsrund', 'kvartspelare', 'fyrkantig', 'kantig'],
});

export const PILLAR_HALF: UnifiedObjectDefinition = grammarObject({
  id: 'structure_pillar_half',
  name: 'Pelare, halvrund',
  nameKey: 'objects.structure.pillarHalf',
  category: 'structure',
  dimensions: { width: 600, height: 2500, depth: 300 },
  grammar: { kind: 'pillar', half: true },
  mount: 'floor',
  tags: ['pelare', 'halvrund', 'rundad', 'vägg', 'halvpelare', 'pilaster', 'column', 'byggdel'],
});

export const FIREPLACE: UnifiedObjectDefinition = grammarObject({
  id: 'structure_fireplace',
  name: 'Öppen spis',
  nameKey: 'objects.structure.fireplace',
  category: 'structure',
  // The breast in front of the wall with its hearth; the stack above is the wall's. 300 out, the firebox goes on into
  // the wall behind (dom 12 dec "Spisen sitter i väggen" § 1.2).
  dimensions: { width: 1200, height: 1300, depth: 300 },
  grammar: { kind: 'fireplace' },
  mount: 'floor',
  tags: ['öppen spis', 'eldstad', 'spis', 'kamin', 'skorsten', 'skorstensstock', 'fireplace', 'byggdel', 'hörnspis', 'hörn', 'corner'],
});

/** The corner form of the open fireplace (raden Form, or dragged into a corner); not its own card in the library (Carl 7 dec). */
export const FIREPLACE_CORNER: UnifiedObjectDefinition = grammarObject({
  id: 'structure_fireplace_corner',
  name: 'Öppen spis i hörn',
  nameKey: 'objects.structure.fireplaceCorner',
  category: 'structure',
  dimensions: { width: 900, height: 1300, depth: 900 },
  grammar: { kind: 'fireplace', corner: true },
  mount: 'floor',
  tags: ['öppen spis', 'hörnspis', 'eldstad', 'hörn', 'kamin', 'skorsten', 'fireplace', 'byggdel'],
});

/**
 * A lowered ceiling (sänkt tak) over a bath or along a kitchen: it hangs from
 * the room's ceiling its own height down, and the downlights placed in it hang
 * from its underside (editor/objects/ceilingHost.ts).
 */
export const LOWERED_CEILING: UnifiedObjectDefinition = grammarObject({
  id: 'structure_lowered_ceiling',
  name: 'Sänkt tak',
  nameKey: 'objects.structure.loweredCeiling',
  category: 'structure',
  dimensions: { width: 1200, height: 200, depth: 800 },
  grammar: { kind: 'loweredCeiling' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 2400, mount: 'ceiling', side: 'none', canFlip: false, canRotate: true },
  tags: ['sänkt tak', 'nedsänkt tak', 'undertak', 'inklädnad', 'innertak', 'lowered ceiling', 'drop ceiling', 'soffit', 'byggdel'],
});

export const CHIMNEY: UnifiedObjectDefinition = grammarObject({
  id: 'structure_chimney',
  name: 'Murstock',
  nameKey: 'objects.structure.chimney',
  category: 'structure',
  // A breast without a hearth on this floor (Killinge's living room): floor to a standard ceiling.
  dimensions: { width: 600, height: 2500, depth: 600 },
  grammar: { kind: 'chimney' },
  mount: 'floor',
  tags: ['murstock', 'skorsten', 'skorstensstock', 'rökkanal', 'chimney', 'chimney breast', 'byggdel'],
});

// Stairs (beslut A, 19 okt): the height is the storey, floor to floor; the steps and their rise follow from it.
const STAIR_TAGS = ['trappa', 'trappor', 'trapphus', 'stair', 'stairs', 'staircase', 'byggdel'];

export const STAIR_STRAIGHT: UnifiedObjectDefinition = grammarObject({
  id: 'structure_stair_straight',
  name: 'Rak trappa',
  nameKey: 'objects.structure.stairStraight',
  category: 'structure',
  dimensions: { width: 1000, height: 2700, depth: 4050 },
  grammar: { kind: 'stair', form: 'straight' },
  mount: 'loose',
  tags: [...STAIR_TAGS, 'rak'],
});

// An L's box gives 270 mm treads at 15 rises: 1 000 for the turn plus half the straight treads per side
// (2 350 gave 193 mm, which the panel hid behind the walk across the landing until 21 okt).
export const STAIR_L_LANDING: UnifiedObjectDefinition = grammarObject({
  id: 'structure_stair_l_landing',
  name: 'L-trappa, vilplan',
  nameKey: 'objects.structure.stairLLanding',
  category: 'structure',
  dimensions: { width: 2750, height: 2700, depth: 2750 },
  grammar: { kind: 'stair', form: 'l', landing: true },
  mount: 'loose',
  tags: [...STAIR_TAGS, 'l-trappa', 'vinkeltrappa', 'vilplan', 'kvartsvarv'],
});

export const STAIR_L_WINDERS: UnifiedObjectDefinition = grammarObject({
  id: 'structure_stair_l_winders',
  name: 'L-trappa, svängd',
  nameKey: 'objects.structure.stairLWinders',
  category: 'structure',
  dimensions: { width: 2500, height: 2700, depth: 2500 },
  grammar: { kind: 'stair', form: 'l' },
  mount: 'loose',
  tags: [...STAIR_TAGS, 'l-trappa', 'vinkeltrappa', 'kilsteg', 'svängd', 'kvartsvarv'],
});

export const STAIR_U: UnifiedObjectDefinition = grammarObject({
  id: 'structure_stair_u',
  name: 'U-trappa',
  nameKey: 'objects.structure.stairU',
  category: 'structure',
  dimensions: { width: 2050, height: 2700, depth: 2900 },
  grammar: { kind: 'stair', form: 'u' },
  mount: 'loose',
  tags: [...STAIR_TAGS, 'u-trappa', 'halvsvängd', 'vilplan', 'halvvarv'],
});

export const STAIR_SPIRAL: UnifiedObjectDefinition = grammarObject({
  id: 'structure_stair_spiral',
  name: 'Spiraltrappa',
  nameKey: 'objects.structure.stairSpiral',
  category: 'structure',
  dimensions: { width: 1400, height: 2700, depth: 1400 },
  grammar: { kind: 'stair', form: 'spiral' },
  mount: 'loose',
  tags: [...STAIR_TAGS, 'spiral', 'spiraltrappa', 'vindeltrappa', 'svängd'],
});

export const BUILDING_OBJECTS: UnifiedObjectDefinition[] = [
  PILLAR,
  PILLAR_HALF,
  FIREPLACE,
  FIREPLACE_CORNER,
  CHIMNEY,
  LOWERED_CEILING,
  STAIR_STRAIGHT,
  STAIR_L_LANDING,
  STAIR_L_WINDERS,
  STAIR_U,
  STAIR_SPIRAL,
];

/** What the library shows: one open fireplace, its corner form is chosen on the thing (Carl 7 dec). */
// The corner fireplace and the half-round pillar are forms on their cards; saved drawings still read them.
export const BUILDING_LIBRARY: UnifiedObjectDefinition[] = BUILDING_OBJECTS.filter((d) => d !== FIREPLACE_CORNER && d !== PILLAR_HALF);
