/**
 * Building parts — a column and an open fireplace. What an import cannot draw
 * as a wall (a half-round column at the end of a room, a chimney breast with
 * its hearth) is an object here, so it can be drawn by hand the same way
 * (CLAUDE.md: import builds only what you can draw yourself). Drawn by the
 * grammar (`../grammar/buildingRules.ts`).
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';

export const PILLAR: UnifiedObjectDefinition = grammarObject({
  id: 'structure_pillar',
  name: 'Pelare, rund',
  nameKey: 'objects.structure.pillar',
  category: 'structure',
  // Floor to a standard ceiling; Ø 300.
  dimensions: { width: 300, height: 2500, depth: 300 },
  grammar: { kind: 'pillar' },
  mount: 'loose',
  tags: ['pelare', 'kolonn', 'rund', 'stolpe', 'column', 'pillar', 'byggdel'],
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
  // The breast in front of the wall with its hearth; the stack above is the wall's.
  dimensions: { width: 1200, height: 1300, depth: 600 },
  grammar: { kind: 'fireplace' },
  mount: 'floor',
  tags: ['öppen spis', 'eldstad', 'spis', 'kamin', 'skorsten', 'skorstensstock', 'fireplace', 'byggdel'],
});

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

export const BUILDING_OBJECTS: UnifiedObjectDefinition[] = [PILLAR, PILLAR_HALF, FIREPLACE, FIREPLACE_CORNER];
