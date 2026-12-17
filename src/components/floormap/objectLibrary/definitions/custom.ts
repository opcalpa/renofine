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
import { grammarObject } from '../grammar/grammarObject';

export const CUSTOM_BOX: UnifiedObjectDefinition = grammarObject({
  id: 'custom_box',
  // A board: what is built on site is boards (boards.ts). The stored id stays.
  name: 'Skiva',
  nameKey: 'objects.custom.box',
  category: 'custom',
  // Born as a board, lying: 600 × 300 × 19 (Carl 8 dec; a 600 × 600 × 750 box read as a cube, ux-rond b-17).
  dimensions: { width: 600, height: 19, depth: 300 },
  // A plain box in the same line as the cabinets: a board, a shelf, a bench
  // reads as what it is, with its measurements written on it.
  grammar: { kind: 'box' },
  wallBehavior: {
    attachesToWall: true,
    penetratesWall: false,
    defaultElevationMM: 0,
    side: 'interior',
    canFlip: false,
    canRotate: true,
  },
  tags: ['eget', 'diy', 'platsbyggd', 'custom', 'bänk', 'garderob', 'möbel', 'skiss', 'skiva', 'plywood', 'plywoodskiva', 'mdf', 'spånskiva'],
  description: 'Rita in en egen möbel eller installation med dina egna mått',
});

/**
 * A fixture read out of an architect's drawing that has no better match (an
 * unnamed appliance, a built-in). Drawn as the same plain box; unlike a
 * custom box it carries no name or measurements, since it is existing, not
 * the user's idea. Not offered in the library.
 */
export const IMPORTED_FIXTURE: UnifiedObjectDefinition = {
  ...CUSTOM_BOX,
  id: 'imported_fixture',
  name: 'Inredning',
  nameKey: 'objects.custom.importedFixture',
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
  name: 'Skiva, rita formen',
  nameKey: 'objects.custom.draw',
  // A menu action, not a drawn object: its icon is an L-shape and a pen.
  grammar: undefined,
  floorPlanSymbol: {
    viewBox: '0 0 60 60',
    paths: [
      { d: 'M4,8 h52 v20 h-24 v28 h-28 z', fill: '#f1f0eb', stroke: '#1f2328', strokeWidth: 1.2 },
      { d: 'M36,52 L52,36 l4,4 L40,56 h-4 z', fill: 'none', stroke: '#1f2328', strokeWidth: 0.8 },
    ],
    defaultStroke: '#1f2328',
  },
  tags: ['rita', 'skissa', 'eget', 'diy', 'l-form', 'hörn', 'soffa', 'skrivbord', 'custom'],
  description: 'Dra upp en rektangel eller klicka ut en egen form, t.ex. en hörnsoffa',
};

/**
 * Hylla: the same board, on the wall at a height. Not a shelf object of its
 * own (diy-object-is-a-board): a board pre-filled to lie on the wall.
 */
export const BOARD_SHELF: UnifiedObjectDefinition = grammarObject({
  id: 'board_shelf',
  name: 'Hylla',
  nameKey: 'objects.custom.shelf',
  category: 'custom',
  dimensions: { width: 800, height: 18, depth: 250 },
  grammar: { kind: 'box' },
  wallBehavior: {
    attachesToWall: true,
    penetratesWall: false,
    defaultElevationMM: 1200,
    side: 'interior',
    canFlip: false,
    canRotate: true,
    roundsCorner: 'piece',
  },
  tags: ['hylla', 'skiva', 'vägghylla', 'platsbyggd', 'shelf', 'board', 'diy', 'plywood', 'mdf'],
  description: 'En skiva på väggen, på den höjd du väljer',
});

/**
 * Stav (domen 8 dec § 5): Platsbyggt's second card. A length with a cross-section, born as a regel 45 × 45 lying on
 * the floor; its Form (Kantig · Rund · Halvrund · Kvartsrund · Rör · Vinkel) is a row on the thing, and the cut list
 * names it as the builders' merchant does (rodForm.ts).
 */
export const ROD: UnifiedObjectDefinition = grammarObject({
  id: 'custom_rod',
  name: 'Stav',
  nameKey: 'objects.custom.rod',
  category: 'custom',
  dimensions: { width: 2100, height: 45, depth: 45 },
  grammar: { kind: 'rod' },
  wallBehavior: {
    attachesToWall: false,
    penetratesWall: false,
    defaultElevationMM: 0,
    side: 'interior',
    canFlip: false,
    canRotate: true,
  },
  tags: ['stav', 'regel', 'ribba', 'läkt', 'rundstav', 'halvrundstav', 'halvrundlist', 'kvartsstav', 'kvartsrundlist', 'rör', 'vinkellist', 'vinkelprofil', 'list', 'platsbyggd', 'diy', 'virke'],
  description: 'En regel, ribba, rundstav eller list med dina mått',
});

export const OWN_FURNITURE_ID = 'own_furniture';

/**
 * "Egen möbel" (beslut 2 dec): start a möbel from nothing. Placing it puts down an ordinary board and opens the
 * möbelvy on it (3D, only the möbel shown), so what is built there joins it. Like CUSTOM_DRAW a card, not a kind:
 * what lands in the plan is a CUSTOM_BOX in a group, the same thing one could draw by hand.
 */
export const OWN_FURNITURE: UnifiedObjectDefinition = {
  ...CUSTOM_BOX,
  id: OWN_FURNITURE_ID,
  name: 'Egen möbel',
  nameKey: 'objects.custom.ownFurniture',
  grammar: undefined,
  floorPlanSymbol: {
    viewBox: '0 0 60 60',
    paths: [
      { d: 'M12,6 h4 v48 h-4 z M44,6 h4 v48 h-4 z', fill: '#f1f0eb', stroke: '#1f2328', strokeWidth: 1.2 },
      { d: 'M16,20 h28 M16,36 h28', fill: 'none', stroke: '#1f2328', strokeWidth: 1.2 },
    ],
    defaultStroke: '#1f2328',
  },
  tags: ['egen möbel', 'möbel', 'bygg', 'bygga', 'snickra', 'platsbyggd', 'bokhylla', 'hylla', 'skåp', 'diy', 'custom', 'furniture', 'build'],
  description: 'Börja en möbel av skivor. Den öppnas för sig i 3D, rummet döljs medan du bygger.',
};

export const CUSTOM_OBJECTS: UnifiedObjectDefinition[] = [CUSTOM_BOX, ROD, OWN_FURNITURE, CUSTOM_DRAW, BOARD_SHELF];
