/**
 * The drawing grammar's vocabulary.
 *
 * An object is described by WHAT it is (a cabinet with doors, an integrated
 * dishwasher) and its real size in mm — never by a hand-drawn picture. Plan,
 * elevation and the library thumbnail are all generated from that one line,
 * so a 1 200 mm cabinet gets two 600 doors instead of two stretched handles,
 * and an agent can add an object without drawing anything.
 */

import { SLAB_MATERIALS, type SlabMaterial } from '../../canvas/utils/slabMaterials';
import type { SlabLook } from '../../canvas/utils/slabPattern';

/** Standard object codes, read off the drawing by the trades (K, F, DM …). */
export type ObjectCode =
  | 'fridge'
  | 'freezer'
  | 'fridgeFreezer'
  | 'dishwasher'
  | 'oven'
  | 'microwave'
  | 'wardrobe'
  | 'washer'
  | 'dryer'
  // Cupboards as Swedish plans mark them (S, L, ST, SK, HS; Ekonomifokus' list of plan symbols, 19 okt).
  | 'cupboard'
  | 'linen'
  | 'cleaning'
  | 'pantry'
  | 'tall'
  | 'waterHeater'
  // Torkskåp (Carl 21 okt). Ekonomifokus reads TS as tvättställ; a basin is drawn as its symbol, never a code.
  | 'dryingCabinet';

export type GrammarSpec =
  /**
   * Carcass with doors. `doors` omitted = one door per ≤ 600 mm of width. `loose`: a piece of furniture that is moved,
   * not built in (Byrå, Sängbord), so drawn on paper like the other loose furniture.
   */
  | { kind: 'cabinet'; doors?: number; plinth?: boolean; code?: ObjectCode; front?: CabinetFront; loose?: boolean }
  /** Appliance shown by its code; `front` decides how the face is drawn. */
  | { kind: 'appliance'; code: ObjectCode; front: 'panel' | 'oven' | 'tall' | 'drum' | 'microwave' }
  | { kind: 'hob' }
  /**
   * A free-standing stove (spis) in the row: the hob on top, the oven under it, one box from the floor to the
   * worktop's top. The worktop stops at each side of it; it never runs over a stove.
   */
  | { kind: 'stove' }
  /** An extractor: on the wall with its own canopy, or built into a wall cabinet (`hoodInCabinet`). */
  | { kind: 'hood' }
  /** Worktop sink. `bowls` omitted = two from 1 000 mm of width. */
  | { kind: 'sink'; bowls?: number }
  /** A plain box of the user's own size: board, shelf, bench. */
  | { kind: 'box' }
  /** A stav (dom 8 dec § 5): a length with a cross-section; its form (Regel, Rundstav, Kvartsstav …) is on the thing. */
  | { kind: 'rod' }
  // Bathroom — porcelain carries the fixed-furnishing tone.
  /** `wallHung`: bowl on a frame, cistern hidden in the wall (the plan dashes it). */
  | { kind: 'toilet'; wallHung?: boolean }
  /** `inset`: set down into the top of a vanity, only its rim above it (nedsänkt tvättställ). */
  | { kind: 'basin'; inset?: boolean }
  /** `builtIn`: boxed in with a tiled front and an access hatch, not a free-standing tub. */
  | { kind: 'bathtub'; builtIn?: boolean }
  /** Shower area: the floor is not furniture, so no tone — glass screen at the front. */
  | { kind: 'shower' }
  | { kind: 'drain' }
  /** Heated towel rail: two stiles, a rung per ~120 mm of height. */
  | { kind: 'towelRail' }
  /** Riser rail with hand shower and mixer, on the wall. */
  | { kind: 'showerSet' }
  /** Overhead shower head on an arm from the wall. */
  | { kind: 'rainShower' }
  /** `lit`: a light strip along the top. */
  | { kind: 'mirror'; lit?: boolean }
  /** Flush plate on the wall above a wall-hung WC: two buttons. */
  | { kind: 'flushPlate' }
  // Heating — panel radiator and the site-built cover in front of it.
  | { kind: 'radiator' }
  /** Slatted front, closed top: a slat per ~40 mm of width. */
  | { kind: 'radiatorCover' }
  /** A hot-water heater (VVB): a round tank standing on the floor. */
  | { kind: 'waterHeater' }
  /** A sauna stove: the stone basket in a rail. */
  | { kind: 'saunaHeater' }
  /** A sauna's benches, two levels: the upper at the back (y = 0), the lower step in front. */
  | { kind: 'saunaBench' }
  // Furniture — loose, so drawn on paper (no tone): the plan reads what is built in.
  /** `pillows` omitted = two from 1 200 mm of width. */
  | { kind: 'bed'; pillows?: number }
  /**
   * `seats` omitted = one per ~650 mm between the arms. An armchair is one seat. `ends`: the card's own ends (Hörnsoffa);
   * the thing's own (`metadata.sofa`) win over them.
   */
  | { kind: 'sofa'; seats?: number; ends?: SofaShape }
  | { kind: 'table'; corner?: CornerJoin; l?: DeskCorner }
  /**
   * A chair: `seatMM` the seat's height when not the usual (a bar stool 750); `back: false` a stool without a back
   * (`metadata.chairBack` 'none', read through `furnitureSpecWith`).
   */
  | { kind: 'chair'; seatMM?: number; back?: boolean }
  /** A rug on the floor: a hairline with an inner border, under everything else that stands in the room. */
  | { kind: 'rug' }
  /** A bench to sit on: a seat on two ends (Sittbänk); what is under its seat is on the thing (`metadata.under`). */
  | { kind: 'bench'; under?: BenchUnder }
  /**
   * Where coats hang in a hall (Klädhängare, Carl 17 dec): a rail of hooks on the wall, a hat shelf on the wall with a
   * rail or hooks under it (`metadata.under`), or a stand on the floor. hallRules.ts.
   */
  | { kind: 'coatRack'; form: CoatRackForm; under?: HatShelfUnder }
  /** Shoes (Skohylla, Carl 17 dec): open sloping levels, or a shallow cabinet with tilt-out flaps. hallRules.ts. */
  | { kind: 'shoeRack'; cabinet?: boolean }
  /** A footstool with its cushion (Fotpall med plymå). */
  | { kind: 'ottoman' }
  /** A divan: a mattress on a frame, back cushions along the wall, no arms. */
  | { kind: 'daybed' }
  /** A flat TV, on the wall or on its bench. */
  | { kind: 'tv' }
  /** A painting on the wall, its motif set on the thing. */
  | { kind: 'artwork' }
  /** A row of books standing on a shelf (Carl 16 dec): covers in a few muted colours, as many as fill the width. */
  | { kind: 'books'; seed?: number }
  /** A plant in its pot (Carl 16 dec): the species is on the thing (`metadata.plant`, Modell). */
  | { kind: 'plant'; plant?: PlantKind }
  /**
   * A built-in bookcase against the wall (Platsbyggd bokhylla, Carl 16 dec): open boxes in a grid over an optional row
   * of cupboards. Box size and the base are on the thing (`metadata.builtin`), the count follows the size.
   */
  | ({ kind: 'builtin'; books?: boolean; seed?: number } & BuiltinChoice)
  /** Full-height doors, one code. `doors` omitted = one per ≤ 600 mm. */
  | { kind: 'wardrobe'; doors?: number }
  /** Open shelving. `shelves` omitted = one per ~380 mm of height; `books` = filled with books (`metadata.books`). */
  | { kind: 'shelf'; shelves?: number; books?: boolean; seed?: number }
  // Building parts — part of the house, not furnishing: drawn on the tone like built-ins.
  /** A column, round (Ø = the smaller side) or `half`: a half round with its flat side on the wall. */
  | { kind: 'pillar'; half?: boolean; form?: PillarForm }
  /**
   * Open fireplace: the hearth's opening at the front; `corner` stands in a corner, front cut at 45°, or with `square`
   * (Front Rak hörna, put in from `metadata.fireplace.front`) a square block opening round its outer corner.
   */
  | { kind: 'fireplace'; corner?: boolean; square?: boolean }
  /** A chimney breast without a hearth: masonry floor to ceiling, cut and filled like the walls, the flue in it. */
  | { kind: 'chimney' }
  /** A lowered ceiling (sänkt tak): hangs from the room's ceiling its height down; downlights in it hang from its underside. */
  | { kind: 'loweredCeiling' }
  /**
   * A stair, drawn from its size (stairRules.ts): the height is the storey, the run gives the going.
   * `turn`: where an L or U turns, a spiral's sense ('right' = clockwise from above). `landing`: an L's
   * quarter landing; without it the corner is three winders.
   */
  | { kind: 'stair'; form: 'straight' | 'l' | 'u' | 'spiral'; turn?: 'left' | 'right'; landing?: boolean }
  /**
   * A light fitting as a design object (lightRules.ts): its real size in hairline on the plan and in 3D,
   * the electrician's symbol only on El & tak. `form` decides the shape.
   */
  | { kind: 'light'; form: LightForm };

/** The fittings the library draws: Jossi's ceiling sheet (downlights, spots on a track) plus pendant and wall lamp. */
/** `strip`: a light bar on the wall, over or on a mirror (spegellampa). */
/** `surface`: Utanpåliggande, a low round body flat under the ceiling (a puck), where nothing can be recessed. */
export type LightForm = 'ceiling' | 'pendant' | 'downlight' | 'surface' | 'spot' | 'track' | 'wall' | 'strip';

/**
 * The shade of a ceiling lamp or a pendant (Carl 30 nov: "olika typiska modeller ... och för pendlar"), set on the
 * lamp (`metadata.lampShade`): a cone, an opal globe, a dome, a fabric drum, or a plafond flat under the ceiling.
 */
export type LampShade = 'cone' | 'globe' | 'dome' | 'drum' | 'plafond' | 'triangle' | 'bell' | 'saucer' | 'tube' | 'linear';
/**
 * Carl 16 dec ("3kantiga kåpor a la typiska restaurangpendlar ... ett par väldigt vanligt återkommande"): Trekant (a
 * pointed cone, a triangle seen from the side), Klocka (a deep enamel bell), Tallrik (a wide flat disc), Rör (a narrow
 * cylinder) and Linjär (a long bar over the table). Types, never a named design.
 */
export const LAMP_SHADES: LampShade[] = ['plafond', 'globe', 'dome', 'drum', 'cone', 'triangle', 'bell', 'saucer', 'tube', 'linear'];

/**
 * Golvskydd: the non-combustible floor in front of a fireplace (Carl 2026-12-07), set on the fireplace
 * (`metadata.hearth`). Brick lies a course up, the others flush with the floor; `round` gives the curved front.
 */
export type HearthMaterial = 'brick' | 'stone' | 'steel' | 'glass';
export const HEARTH_MATERIALS: HearthMaterial[] = ['brick', 'stone', 'steel', 'glass'];
export interface Hearth {
  material: HearthMaterial;
  /** How far it reaches out in front of the fireplace, mm. */
  frontMM: number;
  /** How high it lies above the floor, mm (0 = flush). */
  raisedMM: number;
  round: boolean;
}

/**
 * How an open fireplace's breast looks (dom 12 dec § 2, `metadata.fireplace`): its surface and the shelf on top.
 * Puts takes the object's own colour; the shelf is a slab 40 thick, 30 past every face that is not on a wall.
 */
export type FireplaceSurface = 'plaster' | 'brick' | 'stone' | 'concrete';
export const FIREPLACE_SURFACES: FireplaceSurface[] = ['plaster', 'brick', 'stone', 'concrete'];
export type FireplaceShelf = 'none' | 'stone' | 'wood';
export const FIREPLACE_SHELVES: FireplaceShelf[] = ['none', 'stone', 'wood'];
/** A corner fireplace's front (dom 12 dec § 1b, § 2): cut across the corner, or a square block (Rak hörna). */
export type FireplaceFront = 'cut' | 'square';
export const FIREPLACE_FRONTS: FireplaceFront[] = ['cut', 'square'];
export interface FireplaceLook {
  surface: FireplaceSurface;
  shelf: FireplaceShelf;
  front: FireplaceFront;
}
/** Where a fireplace stands: straight against a wall, in a corner cut at 45° (true), or in a corner as a square block. */
export type FireplaceCorner = boolean | 'square';

/**
 * Where an extractor sits (Carl 14 dec): on the wall, its own canopy and chimney, or built into the row of wall
 * cabinets, a cabinet like its neighbours with a thin fan strip under it. Set on the hood (`metadata.hoodMount`).
 */
export type HoodMount = 'wall' | 'cabinet';
export const HOOD_MOUNTS: HoodMount[] = ['wall', 'cabinet'];

/** Which side a door hangs on, seen from the front: the hinge (gångjärn) is on that side. */
export type Hinge = 'left' | 'right';
export const HINGES: Hinge[] = ['left', 'right'];

export type GrammarKind = GrammarSpec['kind'];

/** Real size of the instance being drawn (mm). */
export interface GrammarDims {
  w: number;
  /** Plan: depth from the wall. Elevation: height. */
  d: number;
}

/** Line weights — the whole style is three lines. */
/** `swing`: a door's sweep out into the room, dashed but in the full ink, as legible as a door's swing. */
export type LineWeight = 'outline' | 'hair' | 'hidden' | 'swing';

/** `tone` = fixed-furnishing tone (or the object's own colour); `paper` = white inset. */
/** `cut`: masonry cut by the plan, filled like the walls (a chimney breast). */
/** A colour of its own (`#rrggbb`): only what is a picture, a painting's motif or a TV's screen. */
export type Fill = 'tone' | 'paper' | 'cut' | `#${string}`;

/** A painting's motif (Tavla): set on the thing (`metadata.motif`), not a card of its own. */
export type ArtMotif = 'abstract' | 'lines' | 'landscape' | 'arches' | 'portrait' | 'botanical' | 'lineFace' | 'mountainBw';
/** Abstrakt, Linjer, Bågar; Profil, Natur, Landskap; and two in black and white (Carl 16 dec: "kanske svartvitt"). */
export const ART_MOTIFS: ArtMotif[] = ['abstract', 'lines', 'arches', 'portrait', 'botanical', 'landscape', 'lineFace', 'mountainBw'];

/** A built-in bookcase's choices: the box it aims at (mm), the cupboards' height under it (0 = none), doors on them. */
export interface BuiltinChoice {
  box?: { w: number; h: number };
  baseMM?: number;
  baseDoors?: boolean;
  /**
   * What it opens round (Carl 17 dec: "flexibel i sig själv, så att den gör en öppning automatiskt"): read from the plan,
   * never chosen (builtinAround.ts): the doors in its wall and what stands against the same wall in it, a TV, a desk.
   */
  holes?: BuiltinHole[];
  /** Air round what it opens round, mm; round a door, its frame. */
  marginMM?: number;
  doorMarginMM?: number;
  /**
   * Columns given their own size (Carl 17 dec: "justera ALLA eller enstaka plan"): a box gone into and dragged. Kept
   * where they are when the bookcase is laid again round a new opening; the rest share what is left.
   */
  cols?: BuiltinColumn[];
  /**
   * The shelf lines over the whole bookcase, moved by hand (Carl 17 dec: "markera flertalet eller enskilda skivor och
   * justera dom mot resten"): each a board's underside, mm up. Omitted: even, from the box height.
   */
  lines?: number[];
  /** How it meets the piece round the corner (`metadata.corner`, CornerJoin). */
  corner?: CornerJoin;
}

/**
 * Two pieces round a corner (builtinCorner.ts, `metadata.corner`, Carl 17 dec): `into`, this one goes into the corner
 * at `side`; `onto`, it stands along the next wall at the first one's front. `mm`: the other one's depth. `wallEnd`: the
 * end on its wall at the corner. `look`: Öppet (one L-shaped box, the default), Dolt (each whole), Snett (a corner part
 * with a 45° front: the bookcase's own box, a desk's top filled across the inside corner).
 */
/**
 * A corner desk (Carl 17 dec: "skapa ett hörn skrivbord av ett vanligt skrivbord"): one desk, its top an L in its box.
 * The body along the back, `bodyMM` deep; the return on `side` (seen from its front), as wide as the body is deep,
 * reaching the whole depth. Snett (`look: 'diag'`): the inside corner cut at 45°, where one sits.
 */
export interface DeskCorner {
  side: 'left' | 'right';
  bodyMM: number;
  /** Snett: the inside corner cut at 45°. Tvärs: one straight front across the corner, from the body's front to the return's. */
  look?: 'diag' | 'across';
}

export interface CornerJoin {
  side: 'left' | 'right';
  role: 'into' | 'onto';
  mm: number;
  wallEnd: 'start' | 'end';
  look?: 'blind' | 'diag';
}

/** A column of its own: its clear inside, mm from the bookcase's left end, and its shelves' tops if moved, mm up. */
export interface BuiltinColumn {
  x0: number;
  x1: number;
  shelves?: number[];
}

/** An opening in a built-in bookcase, its clear inside (margin included), mm from its left end and its floor. */
export type HoleKind = 'desk' | 'tv' | 'pass' | 'thing';
export interface BuiltinHole {
  kind: HoleKind;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Klädhängare's models: Kroklist, Hatthylla, Klädställ, and Hallställ (hat shelf, rail, hooks and shoes on the floor). */
export type CoatRackForm = 'hooks' | 'hatShelf' | 'stand' | 'hallStand';
/** What hangs under a hat shelf (`metadata.under`): a rail for hangers, hooks, or nothing. A rail unless set. */
export const HAT_SHELF_UNDERS = ['rail', 'hooks', 'none'] as const;
export type HatShelfUnder = (typeof HAT_SHELF_UNDERS)[number];
/** What is under a bench's seat (`metadata.under`): nothing, a shoe shelf, or drawers. Nothing unless set. */
export const BENCH_UNDERS = ['none', 'shoes', 'drawers'] as const;
export type BenchUnder = (typeof BENCH_UNDERS)[number];

/** The plants homes have most (Carl 16 dec: "dom vanligast återkommande ... gröna växter"): species, never a brand. */
export type PlantKind = 'monstera' | 'ficus' | 'snake' | 'palm' | 'zz' | 'olive';
export const PLANT_KINDS: PlantKind[] = ['monstera', 'ficus', 'snake', 'palm', 'zz', 'olive'];

/** How a door is opened. Drawn only in the wall view — never in plan. */
export type HandleStyle = 'bar' | 'knob' | 'none';
export const HANDLE_STYLES: HandleStyle[] = ['bar', 'knob', 'none'];

/** A base cabinet's face: doors, a stack of drawers, or one drawer over doors. */
export type CabinetFront = 'doors' | 'drawers' | 'drawerDoors';
export const CABINET_FRONTS: CabinetFront[] = ['doors', 'drawers', 'drawerDoors'];

/**
 * A cabinet's face as rows from the top: a drawer, a row of doors, or open.
 * Every cabinet has one (base, wall, tall) and so has an integrated dishwasher
 * (dom 7 dec: the carcass is the object, the front is what you see).
 * The three fronts above are starting points that write rows; a row without
 * `heightMM` shares what the set rows leave, and `doors` missing = from the
 * width (one per 600). Stored as `metadata.front = { rows }`.
 */
export interface FrontRow {
  /** `open`: no front at all, the shelves show (dom 7 dec "Öppet"). */
  kind: 'drawer' | 'doors' | 'open';
  heightMM?: number;
  doors?: number;
}

/** What a custom box is made of — the worktop's vocabulary; a painted board by default. */
export type BoxMaterial = SlabMaterial;
export const BOX_MATERIALS: readonly BoxMaterial[] = SLAB_MATERIALS;

/**
 * One drawn element in mm, origin at the top-left of the object's box.
 * In plan, y = 0 is the back (wall) edge; in elevation, y = 0 is the top.
 */
export type Prim =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; line: LineWeight; fill?: Fill }
  | { t: 'poly'; pts: number[]; closed?: boolean; line: LineWeight; fill?: Fill; mark?: boolean }
  | { t: 'circle'; x: number; y: number; r: number; line: LineWeight; fill?: Fill }
  | { t: 'ellipse'; x: number; y: number; rx: number; ry: number; line: LineWeight; fill?: Fill }
  | { t: 'code'; x: number; y: number; code: ObjectCode }
  /** A measure written beside what it measures (a board's hole: "ø68"), left-aligned at x, centred on y; wall view only. */
  | { t: 'note'; x: number; y: number; text: string; mark?: boolean }
  /** A material's look (veins, speckles, grain) over a w × h area; `l` runs along w. */
  | { t: 'pattern'; x: number; y: number; w: number; h: number; look: SlabLook };

/** A pillar's cross-section (domen 8 dec § 5): Rund, Halvrund mot väggen, Kvartsrund i hörnet, Kantig. */
export const PILLAR_FORMS = ['round', 'half', 'quarter', 'square'] as const;
export type PillarForm = (typeof PILLAR_FORMS)[number];

/**
 * A sofa's two ends, chosen each for itself (sofa-ends-and-corner, Carl 16 dec: "göra ändar till schäslonger ... byta
 * vilken sida"): Rak, Schäslong (a long seat forward) or Hörn (the back turns the corner and goes on forward), and on
 * each end an armrest or none (Carl 16 dec: "bara hörn med ryggstöd"). Two ends forward make a U. Left and right as seen
 * from the front. Older values: 'arm' = Rak with its armrest, 'none' = Rak without.
 */
export const SOFA_ENDS = ['straight', 'chaise', 'corner'] as const;
export type SofaEnd = (typeof SOFA_ENDS)[number];
export interface SofaShape {
  left: SofaEnd;
  right: SofaEnd;
  /** An armrest at that end: on the outside of a straight end or a chaise, across the front of a corner. Default: yes. */
  leftArm?: boolean;
  rightArm?: boolean;
  /** How wide a forward end is along the sofa, mm. Default: the body's depth for a corner, 900 for a chaise. */
  leftMM?: number;
  rightMM?: number;
  /** How deep the straight part is from the back, mm; a forward end goes on to the full depth. Default 900. */
  bodyMM?: number;
}
