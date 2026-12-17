/**
 * The library's line style (Carl 2026-10-12: style B — the architect's line
 * plus a faint tone on fixed furnishings, Swedish codes). Widths are SCREEN
 * pixels: lines never fatten or vanish with zoom, the way walls already behave.
 */

import type { Fill, GrammarSpec, LineWeight, ObjectCode } from './types';

export const OBJECT_STYLE = {
  ink: '#1f2328',
  hiddenInk: '#9a9ea3',
  /** Fixed furnishings (cabinets, appliances, porcelain). Never rooms or floors. */
  tone: '#f1f0eb',
  paper: '#ffffff',
  /** Cut masonry: the walls' own fill (WallsLayer), so a chimney reads as part of the building. */
  cut: '#4b5563',
  linePx: { outline: 1.15, hair: 0.6, hidden: 0.7, swing: 1 } satisfies Record<LineWeight, number>,
  hiddenDashPx: [4, 2.5],
  codeFontPx: 10,
  /** A measure written beside what it measures (a hole's ø68): the plan's dimension text. */
  noteFontPx: 9,
  noteInk: '#6b7280',
  /** Below this on-screen size an object is drawn as its outline only. */
  detailMinPx: 22,
  /** In plan, anything hanging higher than this is above the cut plane: dashed. */
  overheadFromMM: 1000,
} as const;

/** Swedish code as fallback; English and others come from i18n `objects.codes.*`. */
export const CODE_FALLBACK: Record<ObjectCode, string> = {
  fridge: 'K',
  freezer: 'F',
  fridgeFreezer: 'K/F',
  dishwasher: 'DM',
  oven: 'U',
  microwave: 'MV',
  wardrobe: 'G',
  washer: 'TM',
  dryer: 'TT',
  cupboard: 'S',
  linen: 'L',
  cleaning: 'ST',
  pantry: 'SK',
  tall: 'HS',
  waterHeater: 'VVB',
  dryingCabinet: 'TS',
};

export const codeKey = (code: ObjectCode) => `objects.codes.${code}`;

/** The ink a line is drawn in: grey for what is hidden, the full ink for the rest (a swing too). */
export const lineInk = (line: LineWeight) => (line === 'hidden' ? OBJECT_STYLE.hiddenInk : OBJECT_STYLE.ink);
/** Whether a line is dashed: what is hidden, and a door's swing. */
export const lineDashed = (line: LineWeight) => line === 'hidden' || line === 'swing';

/** Loose furniture is drawn on paper; everything built in carries the tone. A stair too is paper: it is walked on, and a light: it is a fitting, not a cabinet. */
const LOOSE: ReadonlySet<GrammarSpec['kind']> = new Set(['bed', 'sofa', 'table', 'chair', 'rug', 'stair', 'light', 'bench', 'ottoman', 'daybed', 'tv', 'artwork', 'books', 'plant', 'coatRack', 'shoeRack']);
export const surfaceOf = (spec?: GrammarSpec): Fill => (spec && (LOOSE.has(spec.kind) || (spec.kind === 'cabinet' && spec.loose)) ? 'paper' : 'tone');
