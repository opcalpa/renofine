/**
 * Custom/DIY objects — the user's own boxes with real dimensions.
 *
 * This is Renofine's "sketch your own idea" primitive: a platsbyggd bänk, a
 * skräddarsydd garderob, an arbetsbänk — placed at true scale so you can see
 * how YOUR measurements fit the actual room. Dimensions are per-instance
 * overrides (metadata.customWidthMM/customDepthMM, height in
 * metadata.elevationHeight + wallRelative.height, an optional non-rectangular
 * metadata.footprint); the catalog entry only provides the default footprint
 * and the sketch symbol.
 */

import { UnifiedObjectDefinition } from '../types';

export const CUSTOM_BOX: UnifiedObjectDefinition = {
  id: 'custom_box',
  name: 'Eget objekt',
  nameKey: 'objects.custom.box',
  category: 'custom',
  dimensions: { width: 600, height: 750, depth: 600 },
  floorPlanSymbol: {
    // Sketch look: solid outline + light diagonal cross, reads as "planned/DIY"
    viewBox: '0 0 60 60',
    paths: [
      { d: 'M1,1 h58 v58 h-58 z', fill: '#fefce8', stroke: '#a16207', strokeWidth: 1.5 },
      { d: 'M1,1 L59,59 M59,1 L1,59', fill: 'none', stroke: '#eab308', strokeWidth: 0.75 },
    ],
    defaultStroke: '#a16207',
  },
  elevationSymbol: {
    viewBox: '0 0 60 72',
    paths: [
      { d: 'M1,1 h58 v70 h-58 z', fill: '#fefce8', stroke: '#a16207', strokeWidth: 1.5 },
      { d: 'M1,1 L59,71 M59,1 L1,71', fill: 'none', stroke: '#eab308', strokeWidth: 0.75 },
    ],
    defaultStroke: '#a16207',
  },
  wallBehavior: {
    attachesToWall: true,
    penetratesWall: false,
    defaultElevationMM: 0,
    side: 'interior',
    canFlip: false,
    canRotate: true,
  },
  tags: ['eget', 'diy', 'platsbyggd', 'custom', 'bänk', 'garderob', 'möbel', 'skiss'],
  description: 'Rita in en egen möbel eller installation med dina egna mått',
};

/**
 * A fixture read out of an architect's drawing that has no better match (an
 * unnamed appliance, a built-in). It is EXISTING, not the user's idea, so it
 * draws neutral — the yellow sketch look of CUSTOM_BOX would read as a
 * warning across a whole imported kitchen. Not offered in the library.
 */
export const IMPORTED_FIXTURE: UnifiedObjectDefinition = {
  ...CUSTOM_BOX,
  id: 'imported_fixture',
  name: 'Inredning',
  nameKey: 'objects.custom.importedFixture',
  floorPlanSymbol: {
    viewBox: '0 0 60 60',
    paths: [{ d: 'M1,1 h58 v58 h-58 z', fill: '#f3f4f6', stroke: '#6b7280', strokeWidth: 1.2 }],
    defaultStroke: '#6b7280',
  },
  elevationSymbol: {
    viewBox: '0 0 60 72',
    paths: [{ d: 'M1,1 h58 v70 h-58 z', fill: '#f3f4f6', stroke: '#6b7280', strokeWidth: 1.2 }],
    defaultStroke: '#6b7280',
  },
  tags: ['inredning', 'import'],
  description: 'Inredning inläst ur en ritning',
};

/** Id of the "draw your own" entry — a menu action, never a stored object. */
export const CUSTOM_DRAW_ID = 'custom_draw';

/**
 * "Rita eget objekt": picking it arms the object tool in draw mode — drag a
 * rectangle or click a polygon (L-shaped sofa, corner desk). What it draws is
 * always stored as a CUSTOM_BOX (with a footprint when not rectangular), so a
 * row carrying this id (placed by an older surface) reads as a custom box.
 */
export const CUSTOM_DRAW: UnifiedObjectDefinition = {
  ...CUSTOM_BOX,
  id: CUSTOM_DRAW_ID,
  name: 'Rita eget objekt',
  nameKey: 'objects.custom.draw',
  floorPlanSymbol: {
    viewBox: '0 0 60 60',
    paths: [
      { d: 'M4,8 h52 v20 h-24 v28 h-28 z', fill: '#fefce8', stroke: '#a16207', strokeWidth: 1.5 },
      { d: 'M36,52 L52,36 l4,4 L40,56 h-4 z', fill: '#eab308', stroke: '#a16207', strokeWidth: 1 },
    ],
    defaultStroke: '#a16207',
  },
  tags: ['rita', 'skissa', 'eget', 'diy', 'l-form', 'hörn', 'soffa', 'skrivbord', 'custom'],
  description: 'Dra upp en rektangel eller klicka ut en egen form, t.ex. en hörnsoffa',
};

export const CUSTOM_OBJECTS: UnifiedObjectDefinition[] = [CUSTOM_BOX, CUSTOM_DRAW];
