/**
 * Furniture objects — Swedish standard dimensions (mm).
 *
 * Drawn by the grammar (`../grammar/furnitureRules.ts`): loose furniture as an
 * outline on paper, built-in storage in tone. Pillows, seats, doors and shelves
 * follow the real size. The top edge (y = 0) is the back/wall side.
 */

import { UnifiedObjectDefinition } from '../types';
import { grammarObject } from '../grammar/grammarObject';
import { HALL_OBJECTS } from './hall';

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
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, roundsCorner: 'form' },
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

/** Barstol (Carl 16 dec): a chair at the bar's height, a footrest under the seat. Rygg Med · Utan on the thing. */
export const BAR_STOOL: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bar_stool',
  name: 'Barstol',
  nameKey: 'objects.furniture.barStool',
  category: 'furniture',
  dimensions: { width: 420, height: 1050, depth: 420 },
  grammar: { kind: 'chair', seatMM: 750 },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['barstol', 'barpall', 'bar stool', 'stool', 'pall', 'köksö', 'bardisk', 'stol', 'möbel'],
});

/** A row of books (Carl 16 dec): stands on a shelf, put there one by one or by "Fyll med böcker" on the shelf. */
export const BOOKS: UnifiedObjectDefinition = grammarObject({
  id: 'decor_books',
  name: 'Böcker',
  nameKey: 'objects.furniture.books',
  category: 'furniture',
  dimensions: { width: 600, height: 240, depth: 200 },
  grammar: { kind: 'books' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['böcker', 'bok', 'books', 'bokrad', 'inredning', 'hylla'],
});

/** A plant in its pot (Carl 16 dec: "krukor med blommor i, växter"); the species is its Modell. */
export const PLANT: UnifiedObjectDefinition = grammarObject({
  id: 'decor_plant',
  name: 'Krukväxt',
  nameKey: 'objects.furniture.plant',
  category: 'furniture',
  dimensions: { width: 800, height: 1100, depth: 800 },
  grammar: { kind: 'plant' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['växt', 'krukväxt', 'kruka', 'blomma', 'blommor', 'grön', 'plant', 'monstera', 'fikus', 'svärmorstunga', 'palm', 'zamiokulkas', 'olivträd', 'inredning'],
});

/**
 * Platsbyggd bokhylla (Carl 16 dec): open boxes against the wall, over cupboards if one likes, wall to wall and over a door
 * frame by putting another above it. The boxes follow the size; Fack and Underskåp are on the thing.
 */
export const BUILTIN_SHELF: UnifiedObjectDefinition = grammarObject({
  id: 'builtin_bookcase',
  name: 'Platsbyggd bokhylla',
  nameKey: 'objects.furniture.builtinBookcase',
  category: 'furniture',
  dimensions: { width: 2400, height: 2400, depth: 350 },
  grammar: { kind: 'builtin' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, fillsWall: true, roundsCorner: 'piece' },
  tags: ['platsbyggd', 'platsbyggd bokhylla', 'bokhylla', 'bokhyllevägg', 'hyllvägg', 'hyllsystem', 'fack', 'boxar', 'snickeri', 'built-in', 'bookcase'],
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
  // Round a corner it is one corner desk, an L (Carl 17 dec: "skapa ett hörn skrivbord av ett vanligt skrivbord").
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, roundsCorner: 'form' },
  tags: ['skrivbord', 'hörnskrivbord', 'desk', 'corner desk', 'arbetsrum', 'möbel'],
});

export const TV_BENCH: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_tv_bench',
  name: 'TV-bänk',
  nameKey: 'objects.furniture.tvBench',
  category: 'furniture',
  dimensions: { width: 1600, height: 500, depth: 400 },
  // One length: its front is long drawers, so the plan draws no three compartments (the two disagreed).
  grammar: { kind: 'cabinet', plinth: false, doors: 1 },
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

/** The two-seater: the same sofa, its seats from its width (Carl 30 nov: "borde jag kunna ändra till 2-sits soffa?"). */
export const SOFA_2SEAT: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_sofa_2',
  name: '2-sits soffa',
  nameKey: 'objects.furniture.sofa2',
  category: 'furniture',
  dimensions: { width: 1600, height: 850, depth: 900 },
  grammar: { kind: 'sofa' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, roundsCorner: 'form' },
  tags: ['soffa', '2-sits', 'tvåsits', 'sofa', 'loveseat', 'vardagsrum', 'möbel'],
});

/**
 * Hörnsoffa (sofa-ends-and-corner, Carl 16 dec): set out ready, an arm on the left and the corner on the right. Each end
 * is chosen on the thing (Rak · Schäslong · Hörn), so a three-seater with a Schäslong is a divansoffa and two
 * ends forward a U: no card of their own. The armrests are a choice of their own (Armstöd: Båda · Vänster · Höger · Inga). Default sizes judged, not measured.
 */
export const SOFA_CORNER: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_sofa_corner',
  name: 'Hörnsoffa',
  nameKey: 'objects.furniture.sofaCorner',
  category: 'furniture',
  dimensions: { width: 2700, height: 850, depth: 2300 },
  grammar: { kind: 'sofa', ends: { left: 'straight', right: 'corner' } },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, roundsCorner: 'form' },
  tags: ['hörnsoffa', 'soffa', 'divansoffa', 'divan soffa', 'schäslong', 'schäslongsoffa', 'l-soffa', 'u-soffa', 'corner sofa', 'chaise', 'sofa', 'vardagsrum', 'möbel'],
});

/** Carl 30 nov: "sittbänk, fotpall (med plymå), divan, TV, tv-bänk, tavla". */
export const BENCH: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_bench',
  name: 'Sittbänk',
  nameKey: 'objects.furniture.bench',
  category: 'furniture',
  dimensions: { width: 1200, height: 450, depth: 380 },
  grammar: { kind: 'bench' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true, roundsCorner: 'piece' },
  tags: ['sittbänk', 'bänk', 'bench', 'hall', 'hallbänk', 'möbel'],
});

export const OTTOMAN: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_ottoman',
  name: 'Fotpall',
  nameKey: 'objects.furniture.ottoman',
  category: 'furniture',
  dimensions: { width: 600, height: 420, depth: 450 },
  grammar: { kind: 'ottoman' },
  wallBehavior: { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip: false, canRotate: true },
  tags: ['fotpall', 'pall', 'puff', 'plymå', 'ottoman', 'footstool', 'pouf', 'vardagsrum', 'möbel'],
});

export const DAYBED: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_daybed',
  name: 'Divan',
  nameKey: 'objects.furniture.daybed',
  category: 'furniture',
  dimensions: { width: 2000, height: 750, depth: 900 },
  grammar: { kind: 'daybed' },
  wallBehavior: { attachesToWall: true, penetratesWall: false, defaultElevationMM: 0, side: 'interior', canFlip: false, canRotate: true },
  tags: ['divan', 'dagbädd', 'daybed', 'bäddsoffa', 'kökssoffa', 'vardagsrum', 'möbel'],
});

/** A 55-inch TV on the wall, its underside at 800; set on the bench, it is lowered with the arrow. */
export const TV: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_tv',
  name: 'TV',
  nameKey: 'objects.furniture.tv',
  category: 'furniture',
  dimensions: { width: 1230, height: 710, depth: 60 },
  grammar: { kind: 'tv' },
  mount: { wall: 800 },
  tags: ['tv', 'teve', 'television', 'skärm', 'screen', 'vardagsrum'],
});

/** A painting: its motif (abstract, lines, landscape) is set on the thing, its middle at eye height. */
export const ARTWORK: UnifiedObjectDefinition = grammarObject({
  id: 'furniture_artwork',
  name: 'Tavla',
  nameKey: 'objects.furniture.artwork',
  category: 'furniture',
  dimensions: { width: 700, height: 500, depth: 30 },
  grammar: { kind: 'artwork' },
  mount: { wall: 1300 },
  tags: ['tavla', 'tavlor', 'konst', 'poster', 'affisch', 'målning', 'bild', 'art', 'painting', 'print', 'vägg'],
});

export const FURNITURE_OBJECTS: UnifiedObjectDefinition[] = [
  // What a home is furnished with first, so the shelf opens on things one recognises; the coded cupboards last.
  SOFA_3SEAT,
  SOFA_2SEAT,
  SOFA_CORNER,
  BED_DOUBLE,
  BED_SINGLE,
  DAYBED,
  ARMCHAIR,
  OTTOMAN,
  BENCH,
  DINING_TABLE,
  CHAIR,
  BAR_STOOL,
  COFFEE_TABLE,
  RUG,
  WARDROBE,
  DESK,
  TV_BENCH,
  TV,
  ARTWORK,
  ...HALL_OBJECTS,
  BOOKSHELF,
  BUILTIN_SHELF,
  BOOKS,
  PLANT,
  CUPBOARD,
  LINEN_CUPBOARD,
  CLEANING_CUPBOARD,
  DRYING_CABINET,
];

export default FURNITURE_OBJECTS;
