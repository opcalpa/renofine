/**
 * The drawing grammar's vocabulary.
 *
 * An object is described by WHAT it is (a cabinet with doors, an integrated
 * dishwasher) and its real size in mm — never by a hand-drawn picture. Plan,
 * elevation and the library thumbnail are all generated from that one line,
 * so a 1 200 mm cabinet gets two 600 doors instead of two stretched handles,
 * and an agent can add an object without drawing anything.
 */

/** Standard object codes, read off the drawing by the trades (K, F, DM …). */
export type ObjectCode =
  | 'fridge'
  | 'freezer'
  | 'dishwasher'
  | 'oven'
  | 'microwave'
  | 'wardrobe'
  | 'washer'
  | 'dryer';

export type GrammarSpec =
  /** Carcass with doors. `doors` omitted = one door per ≤ 600 mm of width. */
  | { kind: 'cabinet'; doors?: number; plinth?: boolean; code?: ObjectCode }
  /** Appliance shown by its code; `front` decides how the face is drawn. */
  | { kind: 'appliance'; code: ObjectCode; front: 'panel' | 'oven' | 'tall' }
  | { kind: 'hob' }
  | { kind: 'hood' }
  /** Worktop sink. `bowls` omitted = two from 1 000 mm of width. */
  | { kind: 'sink'; bowls?: number }
  /** A plain box of the user's own size: board, shelf, bench. */
  | { kind: 'box' };

export type GrammarKind = GrammarSpec['kind'];

/** Real size of the instance being drawn (mm). */
export interface GrammarDims {
  w: number;
  /** Plan: depth from the wall. Elevation: height. */
  d: number;
}

/** Line weights — the whole style is three lines. */
export type LineWeight = 'outline' | 'hair' | 'hidden';

/** `tone` = fixed-furnishing tone (or the object's own colour); `paper` = white inset. */
export type Fill = 'tone' | 'paper';

/**
 * One drawn element in mm, origin at the top-left of the object's box.
 * In plan, y = 0 is the back (wall) edge; in elevation, y = 0 is the top.
 */
export type Prim =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; line: LineWeight; fill?: Fill }
  | { t: 'poly'; pts: number[]; closed?: boolean; line: LineWeight; fill?: Fill }
  | { t: 'circle'; x: number; y: number; r: number; line: LineWeight; fill?: Fill }
  | { t: 'code'; x: number; y: number; code: ObjectCode };
