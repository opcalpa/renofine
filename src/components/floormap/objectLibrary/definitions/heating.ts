/**
 * Heating — the panel radiator and the site-built cover that stands in front
 * of it. Drawn by the grammar (`../grammar/heatRules.ts`). Category 'hvac',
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

export const HEATING_OBJECTS: UnifiedObjectDefinition[] = [RADIATOR, RADIATOR_COVER];
