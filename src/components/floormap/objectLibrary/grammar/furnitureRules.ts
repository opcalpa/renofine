/**
 * Furniture rules. Loose furniture is drawn on paper — outline only — so the
 * plan shows at a glance what is built in (toned) and what can be moved.
 * Wardrobes and shelving are built in and keep the tone. Pillow, seat, door
 * and shelf counts follow the real size, like the kitchen's doors.
 */

import { box, handlePrim, seg, sheet } from './prims';
import type { ArtMotif, BuiltinChoice, CornerJoin, DeskCorner, GrammarDims, GrammarSpec, HandleStyle, PlantKind, Prim, SofaShape } from './types';
import { CORNER_CUT_MM, cornerOf } from './builtinRules';
import { deskFits, deskPlan, deskSolids } from './deskRules';
import { deskBrackets, deskBracketElevation } from './fixingRules';
import { BUILTIN_BOX_DEFAULT, booksElevation, booksPlan, booksSolids, builtinElevation, builtinLayout, builtinPlan, builtinSolids, plantElevation, plantPlan, plantSolids, shelfBooksElevation, shelfBooksSolids, type ShelfRow } from './decorRules';
import { sofaElevation, sofaPlan, sofaShapeOf, sofaSolids } from './sofaRules';

export type FurnitureSpec = Extract<
  GrammarSpec,
  { kind: 'bed' | 'sofa' | 'table' | 'chair' | 'rug' | 'wardrobe' | 'shelf' | 'bench' | 'ottoman' | 'daybed' | 'tv' | 'artwork' | 'books' | 'plant' | 'builtin' }
>;

/**
 * The few colours a picture may have (Carl 30 nov: "häftiga abstrakta färger/linjer eller miljö"): muted Nordic
 * pigments, never a screen's saturation, so a painting on the wall reads as art and not as a warning.
 */
const ART = {
  ground: '#efe9df',
  terracotta: '#c4673f',
  ochre: '#d6a443',
  sage: '#8fa58b',
  moss: '#5f7b5c',
  dusk: '#5f7d95',
  sky: '#cddbe1',
  night: '#2c3a45',
  frame: '#2a2a2a',
  screen: '#15181b',
  bezel: '#2b2f33',
} as const;

/** The motif inside a painting's frame, in the inner box (x, y, w, h). */
function motifPrims(motif: ArtMotif, x: number, y: number, w: number, h: number): Prim[] {
  const r = (fx: number, fy: number, fw: number, fh: number, fill: `#${string}`): Prim => ({ t: 'rect', x: x + fx * w, y: y + fy * h, w: fw * w, h: fh * h, line: 'hair', fill });
  const poly = (pts: number[], fill: `#${string}`): Prim => ({
    t: 'poly',
    pts: pts.map((v, i) => (i % 2 === 0 ? x + v * w : y + v * h)),
    closed: true,
    line: 'hair',
    fill,
  });
  const m = Math.min(w, h);
  // A smooth open line through points given in the box's fractions (a one-line drawing).
  const line = (pts: number[], _ink: `#${string}`, closed = false, fill?: `#${string}`): Prim => ({
    t: 'poly',
    pts: pts.map((v, i) => (i % 2 === 0 ? x + v * w : y + v * h)),
    closed,
    line: 'outline',
    ...(fill ? { fill } : {}),
  });
  // A half disc (an arch) standing on (fx, fy) with this radius in the box's width, as many points as it needs.
  const arch = (fx: number, fy: number, fr: number, fill: `#${string}`): Prim => {
    const pts: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (i / 24) * Math.PI;
      pts.push(x + (fx + Math.cos(a) * fr) * w, y + fy * h + Math.sin(a) * fr * w);
    }
    return { t: 'poly', pts, closed: true, line: 'hair', fill };
  };
  switch (motif) {
    case 'arches':
      // Bågar: stacked arches in earth tones, the Scandinavian print every hallway has.
      return [
        r(0, 0, 1, 1, ART.ground),
        arch(0.5, 0.86, 0.42, ART.terracotta),
        arch(0.5, 0.86, 0.3, ART.ochre),
        arch(0.5, 0.86, 0.18, ART.sage),
        r(0, 0.86, 1, 0.14, ART.dusk),
      ];
    case 'portrait':
      // Profil: a head turned left in one flat colour on a pale ground, a band of shoulder under it.
      return [
        r(0, 0, 1, 1, ART.sky),
        poly([0.62, 0.95, 0.62, 0.78, 0.58, 0.7, 0.46, 0.66, 0.42, 0.6, 0.36, 0.56, 0.4, 0.52, 0.36, 0.46, 0.39, 0.4, 0.38, 0.33, 0.43, 0.22, 0.55, 0.16, 0.68, 0.2, 0.74, 0.32, 0.72, 0.48, 0.7, 0.6, 0.8, 0.72, 0.92, 0.8, 0.95, 0.95], ART.terracotta),
        poly([0.55, 0.16, 0.68, 0.2, 0.74, 0.32, 0.73, 0.42, 0.64, 0.3, 0.52, 0.26, 0.45, 0.24, 0.48, 0.19], ART.night),
      ];
    case 'botanical':
      // Natur: a single leafy branch on paper, the botanical print.
      return [
        r(0, 0, 1, 1, ART.ground),
        line([0.5, 0.92, 0.5, 0.62, 0.48, 0.38, 0.52, 0.12], ART.moss),
        ...[0.78, 0.62, 0.46, 0.3, 0.18].flatMap((fy, i) => {
          const side = i % 2 ? 1 : -1;
          const len = 0.26 - i * 0.03;
          return [poly([0.5, fy, 0.5 + side * len * 0.5, fy - 0.07, 0.5 + side * len, fy - 0.02, 0.5 + side * len * 0.5, fy + 0.03], i % 2 ? ART.sage : ART.moss)];
        }),
      ];
    case 'lineFace':
      // Svartvit: one unbroken line drawing a face, black on white.
      return [
        r(0, 0, 1, 1, '#f6f4f0'),
        line([0.3, 0.86, 0.34, 0.62, 0.3, 0.42, 0.36, 0.24, 0.52, 0.16, 0.66, 0.24, 0.7, 0.4, 0.64, 0.52, 0.58, 0.5, 0.62, 0.58, 0.56, 0.64, 0.6, 0.7, 0.54, 0.76, 0.6, 0.9], ART.night),
        line([0.42, 0.4, 0.48, 0.38, 0.5, 0.48, 0.46, 0.56, 0.52, 0.58], ART.night),
      ];
    case 'mountainBw':
      // Svartvit: a mountain photograph in greys, a pale sky over two ranges.
      return [
        r(0, 0, 1, 1, '#e4e4e2'),
        poly([0, 0.7, 0.18, 0.46, 0.3, 0.54, 0.5, 0.28, 0.64, 0.42, 0.78, 0.34, 1, 0.58, 1, 1, 0, 1], '#8c8c8a'),
        poly([0.42, 0.36, 0.5, 0.28, 0.56, 0.33, 0.52, 0.36, 0.47, 0.34], '#f4f4f2'),
        poly([0, 0.82, 0.3, 0.66, 0.55, 0.78, 0.8, 0.64, 1, 0.74, 1, 1, 0, 1], '#3a3a3a'),
      ];
    case 'lines':
      // Three bands of colour falling across the ground, and one dark line through them.
      return [
        r(0, 0, 1, 1, ART.ground),
        poly([0, 0.62, 1, 0.18, 1, 0.34, 0, 0.78], ART.ochre),
        poly([0, 0.8, 1, 0.36, 1, 0.48, 0, 0.92], ART.terracotta),
        poly([0, 0.94, 1, 0.5, 1, 0.56, 0, 1], ART.dusk),
        poly([0.18, 0, 0.22, 0, 0.42, 1, 0.38, 1], ART.night),
      ];
    case 'landscape':
      // Sky, a low sun, far and near hills, a still lake.
      return [
        r(0, 0, 1, 1, ART.sky),
        { t: 'circle', x: x + w * 0.68, y: y + h * 0.36, r: m * 0.12, line: 'hair', fill: ART.ochre },
        poly([0, 0.62, 0.22, 0.44, 0.45, 0.58, 0.7, 0.4, 1, 0.56, 1, 0.72, 0, 0.72], ART.sage),
        poly([0, 0.72, 0.3, 0.6, 0.62, 0.74, 1, 0.66, 1, 0.8, 0, 0.8], ART.moss),
        r(0, 0.8, 1, 0.2, ART.dusk),
      ];
    default:
      // Abstract: a big circle, a half moon, a block and a small dot, Bauhaus by way of Stockholm.
      return [
        r(0, 0, 1, 1, ART.ground),
        r(0.08, 0.52, 0.42, 0.4, ART.sage),
        { t: 'circle', x: x + w * 0.58, y: y + h * 0.42, r: m * 0.28, line: 'hair', fill: ART.terracotta },
        poly([0.62, 0.92, 0.62, 0.62, 0.7, 0.64, 0.78, 0.7, 0.83, 0.8, 0.85, 0.92], ART.ochre),
        { t: 'circle', x: x + w * 0.22, y: y + h * 0.26, r: m * 0.07, line: 'hair', fill: ART.dusk },
        { t: 'rect', x: x + w * 0.08, y: y + h * 0.18, w: w * 0.003 + 2, h: h * 0.74, line: 'hair', fill: ART.night },
      ];
  }
}

export const pillowsFor = (w: number, pillows?: number) => pillows ?? (w >= 1200 ? 2 : 1);
const armFor = (w: number) => Math.min(180, w * 0.12);
export const seatsFor = (w: number, seats?: number) =>
  seats ?? Math.max(1, Math.round((w - 2 * armFor(w)) / 650));
export const shelvesFor = (h: number, shelves?: number) => shelves ?? Math.max(1, Math.round(h / 380) - 1);
/** A bookcase's shelves, mm up from its floor, top to bottom as the wall view draws them: where books stand. */
export const shelfLevels = (w: number, h: number, shelves?: number): number[] => {
  const side = Math.min(20, w * 0.04);
  const n = shelvesFor(h, shelves);
  return Array.from({ length: n }, (_, i) => h - (side + ((h - 2 * side) * (i + 1)) / (n + 1)));
};
/**
 * How tall the books in a space `space` mm high are (Carl 17 dec: "justera sig i höjd för att få plats på ett hyllplan
 * ... så bara inte en maxhöjd stoppar den"): the space less a little air for a hand, up to a large art book; a low shelf
 * gets low books, never none. The count follows the width (booksAlong fills it).
 */
const BOOK_MAX_MM = 320;
const booksTall = (space: number) => Math.min(BOOK_MAX_MM, space - Math.min(30, space * 0.15));
/** Below this a row is a gap, not a shelf for books, mm. */
const MIN_BOOK_TALL_MM = 60;
const MIN_BOOK_ROW_MM = 40;
const BOOK_DEPTH_MM = 200;

/**
 * Where a filled bookcase's books stand (Böcker, Carl 16–17 dec: "bokhylla med slutna kanter/boxar så kan böckerna
 * täppa hela planen"): a bookcase gets a row on its floor and on each shelf, side to side; a built-in bookcase fills its
 * boxes and leaves every third open, the way such walls are dressed. Empty when the bookcase is not filled.
 */
export function shelfBookRows(spec: GrammarSpec, w: number, h: number): ShelfRow[] {
  let rows: ShelfRow[] = [];
  if (spec.kind === 'shelf' && spec.books) {
    const side = Math.min(20, w * 0.04);
    const floors = [side, ...shelfLevels(w, h, spec.shelves).slice().reverse()];
    rows = floors.map((z, i) => {
      const ceiling = i + 1 < floors.length ? floors[i + 1] - side / 2 : h - side;
      return { left: side, wide: w - 2 * side, z, tall: booksTall(ceiling - z) };
    });
  } else if (spec.kind === 'builtin' && spec.books) {
    const layout = layoutOf(spec, w, h);
    // Some boxes left open, scattered: by the box's column and row, never a whole row or column empty.
    const xs = [...new Set(layout.cells.map((c) => Math.round(c.x)))].sort((p, q) => p - q);
    const zs = [...new Set(layout.cells.map((c) => Math.round(c.z)))].sort((p, q) => p - q);
    layout.cells.forEach((c) => {
      if ((xs.indexOf(Math.round(c.x)) * 2 + zs.indexOf(Math.round(c.z)) + ((spec.seed ?? 0) % 3)) % 3 !== 2) rows.push({ left: c.x, wide: c.w, z: c.z, tall: booksTall(c.h) });
    });
  }
  return rows.filter((r) => r.wide >= MIN_BOOK_ROW_MM && r.tall >= MIN_BOOK_TALL_MM);
}

/**
 * The boards of something open to put things in (a bookcase, a built-in bookcase), without what stands in it: what a
 * thing set into it stands on and stops against, instead of one solid box (Carl 17 dec: "klicka med böckerna direkt på
 * ett hyllplan så landar dom där"). Null for everything else: it is its box.
 */
export function openFrame(spec: GrammarSpec, dims: { w: number; d: number; h: number }): FurnitureSolid[] | null {
  if (spec.kind !== 'shelf' && spec.kind !== 'builtin') return null;
  return furnitureSolids({ ...spec, books: false }, dims);
}

/** How deep the books are in a bookcase `d` mm deep, and how far from its back they stand. */
const booksDepth = (d: number) => ({ depth: Math.min(BOOK_DEPTH_MM, d - 20), back: 10 });

const wardrobeDoorsFor = (w: number, doors?: number) => doors ?? Math.max(1, Math.ceil(w / 600 - 0.01));

/** Below this an överskåp is not drawn: a 10 cm cupboard is a gap, not a door (the ceiling is too low). */
export const MIN_TOP_CABINET_MM = 150;

/**
 * A wardrobe from the front: its doors on a plinth, and with an överskåp (`top` mm) a row of small doors above, as
 * many as below, a thin line where the two meet and the handles at the bottom of the upper doors (Carl 15 dec: three
 * wardrobes with överskåp to the ceiling). The handles below meet in pairs at hand height on the wardrobe itself.
 */
function wardrobeElevation(n: number, w: number, h: number, handle: HandleStyle | undefined, topMM: number): Prim[] {
  const top = topMM >= MIN_TOP_CABINET_MM && topMM < h - MIN_TOP_CABINET_MM ? topMM : 0;
  const body = h - top;
  const plinth = Math.min(80, body * 0.05);
  const gap = 3;
  const dw = (w - gap * (n - 1)) / n;
  const hl = Math.min(300, body * 0.15);
  const out: Prim[] = [box(w, h, { fill: undefined })];
  for (let i = 0; i < n; i++) {
    const x0 = i * (dw + gap);
    const pull = i % 2 === 0 ? x0 + dw - Math.min(50, dw * 0.12) : x0 + Math.min(50, dw * 0.12);
    if (top > 0) {
      out.push({ t: 'rect', x: x0, y: 0, w: dw, h: top - gap, line: 'outline', fill: 'tone' });
      // A cupboard reached from below is opened at its bottom edge.
      out.push(...handlePrim(handle, pull, top - gap - Math.min(60, top * 0.25), Math.min(120, top * 0.3)));
    }
    out.push({ t: 'rect', x: x0, y: top, w: dw, h: h - top - plinth, line: 'outline', fill: 'tone' });
    out.push(...handlePrim(handle, pull, top + body * 0.45, hl));
  }
  if (top > 0) out.push(seg(0, top - gap / 2, w, top - gap / 2));
  out.push({ t: 'rect', x: 20, y: h - plinth, w: w - 40, h: plinth, line: 'hair' });
  out.push({ t: 'code', x: dw / 2, y: top + body * 0.25, code: 'wardrobe' });
  return out;
}

/** Evenly divided vertical lines across a span. */
const dividers = (n: number, x0: number, x1: number, y0: number, y1: number): Prim[] =>
  Array.from({ length: n - 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * (i + 1)) / n;
    return seg(x, y0, x, y1);
  });

export function furniturePlan(spec: FurnitureSpec, { w, d }: GrammarDims, round = false, sofa?: SofaShape): Prim[] {
  switch (spec.kind) {
    case 'bed': {
      const n = pillowsFor(w, spec.pillows);
      const m = Math.min(80, w * 0.06);
      const ph = Math.min(380, d * 0.18);
      const pw = (w - m * (n + 1)) / n;
      const fold = m + ph + Math.min(260, d * 0.12);
      const out: Prim[] = [sheet(w, d)];
      for (let i = 0; i < n; i++) {
        out.push({ t: 'rect', x: m + i * (pw + m), y: m, w: pw, h: ph, r: Math.min(60, ph * 0.25), line: 'hair' });
      }
      // The turned-down duvet: a fold line with its corner folded back.
      const c = Math.min(220, w * 0.18);
      out.push(seg(0, fold, w, fold), { t: 'poly', pts: [w - c, fold, w, fold + c], line: 'hair' });
      return out;
    }
    case 'sofa': {
      const ends = sofaShapeOf(spec.ends, sofa);
      if (ends) return sofaPlan(w, d, ends);
      const arm = armFor(w);
      const back = Math.min(220, d * 0.25);
      const n = seatsFor(w, spec.seats);
      return [
        sheet(w, d, { r: Math.min(40, arm * 0.3) }),
        seg(arm, back, w - arm, back),
        seg(arm, back, arm, d),
        seg(w - arm, back, w - arm, d),
        ...dividers(n, arm, w - arm, back, d),
      ];
    }
    case 'table': {
      // Rund: the same hairline, a circle or an oval in the size (lika mått = cirkel).
      if (round) return [{ t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' }];
      if (deskFits(spec.l, w, d)) return deskPlan(spec.l, w, d);
      const fill = deskCornerFill(spec.corner, w, d);
      return [sheet(w, d, { r: Math.min(10, w * 0.02) }), ...(fill ? [{ t: 'poly' as const, pts: fill.flat(), closed: true, line: 'outline' as const, fill: 'paper' as const }] : [])];
    }
    case 'rug': {
      // An outline with its border a hand inside it; a round rug is an ellipse in an ellipse.
      const b = Math.min(80, Math.min(w, d) * 0.08);
      if (round) {
        return [
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' },
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2 - b, ry: d / 2 - b, line: 'hair' },
        ];
      }
      return [sheet(w, d), { t: 'rect', x: b, y: b, w: w - 2 * b, h: d - 2 * b, line: 'hair' }];
    }
    case 'chair': {
      const back = Math.min(70, d * 0.16);
      if (round) {
        // Rund sits: a circle or an oval; the back is the chord across its rear.
        const seatOutline: Prim = { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' };
        if (spec.back === false) return [seatOutline];
        const half = (w / 2) * Math.sqrt(Math.max(0, 1 - ((back - d / 2) / (d / 2)) ** 2));
        return [seatOutline, seg(w / 2 - half, back, w / 2 + half, back)];
      }
      if (spec.back === false) return [sheet(w, d, { r: Math.min(30, w * 0.08) })];
      return [sheet(w, d, { r: Math.min(30, w * 0.08) }), seg(0, back, w, back)];
    }
    case 'bench': {
      // A seat of three slats from above.
      return [sheet(w, d, { r: Math.min(10, d * 0.04) }), seg(0, d / 3, w, d / 3), seg(0, (2 * d) / 3, w, (2 * d) / 3)];
    }
    case 'ottoman': {
      const b = Math.min(40, Math.min(w, d) * 0.08);
      if (round) {
        return [
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' },
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2 - b, ry: d / 2 - b, line: 'hair' },
        ];
      }
      return [sheet(w, d, { r: Math.min(40, Math.min(w, d) * 0.1) }), { t: 'rect', x: b, y: b, w: w - 2 * b, h: d - 2 * b, r: Math.min(60, Math.min(w, d) * 0.15), line: 'hair' }];
    }
    case 'daybed': {
      // The back cushions along the wall, the mattress in front of them.
      const back = Math.min(200, d * 0.25);
      const n = Math.max(1, Math.round(w / 650));
      return [sheet(w, d, { r: Math.min(30, d * 0.04) }), seg(0, back, w, back), ...dividers(n, 0, w, 0, back)];
    }
    case 'tv':
    case 'artwork':
      return [sheet(w, d)];
    case 'wardrobe': {
      const n = wardrobeDoorsFor(w, spec.doors);
      // The code sits on the first door, never on the seam between two.
      return [box(w, d), ...dividers(n, 0, w, 0, d), { t: 'code', x: w / n / 2, y: d / 2, code: 'wardrobe' }];
    }
    case 'shelf':
      return [box(w, d), seg(0, d - Math.min(20, d * 0.08), w, d - Math.min(20, d * 0.08))];
    case 'books':
      return booksPlan(w, d);
    case 'plant':
      return plantPlan(spec.plant ?? 'monstera', w, d);
    case 'builtin':
      // Seen from above the height is unknown; the boxes' dividers stand at the same places at any height.
      return builtinPlan(w, d, layoutOf(spec, w, 2400));
  }
}

export function furnitureElevation(
  spec: FurnitureSpec,
  { w, d: h }: GrammarDims,
  handle?: HandleStyle,
  round = false,
  motif: ArtMotif = 'abstract',
  topCabinetMM = 0,
  sofa?: SofaShape,
  base: TableBase = 'legs'
): Prim[] {
  switch (spec.kind) {
    case 'bed': {
      // Seen from the foot: frame, mattress line, legs.
      const leg = Math.min(120, h * 0.22);
      const top = h * 0.15;
      return [
        sheet(w, h - leg, { y: top, h: h - leg - top }),
        seg(0, top + (h - leg - top) * 0.55, w, top + (h - leg - top) * 0.55),
        { t: 'rect', x: 30, y: h - leg, w: 40, h: leg, line: 'hair' },
        { t: 'rect', x: w - 70, y: h - leg, w: 40, h: leg, line: 'hair' },
      ];
    }
    case 'sofa': {
      const ends = sofaShapeOf(spec.ends, sofa);
      if (ends) return sofaElevation(w, h, ends);
      const arm = armFor(w);
      const leg = Math.min(70, h * 0.09);
      const armTop = h * 0.32;
      const seat = h * 0.55;
      const out: Prim[] = [
        {
          t: 'poly',
          pts: [0, armTop, arm, armTop, arm, 0, w - arm, 0, w - arm, armTop, w, armTop, w, h - leg, 0, h - leg],
          closed: true, line: 'outline', fill: 'paper',
        },
        seg(arm, armTop, arm, h - leg),
        seg(w - arm, armTop, w - arm, h - leg),
        seg(arm, seat, w - arm, seat),
        ...dividers(seatsFor(w, spec.seats), arm, w - arm, 0, seat),
      ];
      out.push(
        { t: 'rect', x: arm * 0.4, y: h - leg, w: 30, h: leg, line: 'hair' },
        { t: 'rect', x: w - arm * 0.4 - 30, y: h - leg, w: 30, h: leg, line: 'hair' },
      );
      return out;
    }
    case 'table': {
      const top = Math.min(40, h * 0.06);
      const leg = Math.min(60, w * 0.05);
      const inset = Math.min(60, w * 0.05);
      if (base === 'builtIn') return [sheet(w, top)];
      if (onBrackets(base)) {
        // The legs where the solids stand them, so the wall view and 3D show the same desk, its corner form too. The
        // view has no depth; across the width a leg does not depend on it, given one deep enough for the corner form.
        const deep = (spec.kind === 'table' && spec.l ? spec.l.bodyMM : 0) + 1000;
        const legs = (furnitureSolids(spec, { w, d: deep, h }, round, undefined, base) ?? []).filter((b) => b.z === 0);
        return [
          sheet(w, top),
          ...deskBracketElevation(w, top),
          ...legs.map((b) => ({ t: 'rect' as const, x: b.x, y: top, w: b.w, h: h - top, line: 'outline' as const, fill: 'paper' as const })),
        ];
      }
      if (base === 'twin') {
        // Two pillars seen from the long side: each a post on a low foot, in from the ends.
        const { post, plate, at } = twinSizes(w, h, top);
        return [
          sheet(w, top),
          ...at.flatMap((x) => [
            { t: 'rect' as const, x: x - post / 2, y: top, w: post, h: h - top - plate, line: 'outline' as const, fill: 'paper' as const },
            { t: 'rect' as const, x: x - post, y: h - plate, w: post * 2, h: plate, line: 'outline' as const, fill: 'paper' as const },
          ]),
        ];
      }
      if (base === 'pedestal') {
        const { post, foot } = pedestalSizes(w, w);
        const plate = Math.min(30, h * 0.05);
        return [
          sheet(w, top),
          { t: 'rect', x: (w - post) / 2, y: top, w: post, h: h - top - plate, line: 'outline', fill: 'paper' },
          { t: 'rect', x: (w - foot) / 2, y: h - plate, w: foot, h: plate, line: 'outline', fill: 'paper' },
        ];
      }
      return [
        sheet(w, top),
        { t: 'rect', x: inset, y: top, w: leg, h: h - top, line: 'outline', fill: 'paper' },
        { t: 'rect', x: w - inset - leg, y: top, w: leg, h: h - top, line: 'outline', fill: 'paper' },
      ];
    }
    case 'rug':
      return [sheet(w, h)];
    case 'bench': {
      const seat = Math.min(40, h * 0.1);
      const end = Math.min(40, w * 0.05);
      return [
        sheet(w, seat),
        { t: 'rect', x: end, y: seat, w: end, h: h - seat, line: 'outline', fill: 'paper' },
        { t: 'rect', x: w - 2 * end, y: seat, w: end, h: h - seat, line: 'outline', fill: 'paper' },
      ];
    }
    case 'ottoman': {
      const leg = Math.min(60, h * 0.15);
      const cushion = h * 0.3;
      return [
        { t: 'rect', x: 10, y: 0, w: w - 20, h: cushion, r: Math.min(40, cushion * 0.4), line: 'outline', fill: 'paper' },
        { t: 'rect', x: 0, y: cushion, w, h: h - cushion - leg, r: 6, line: 'outline', fill: 'paper' },
        { t: 'rect', x: 30, y: h - leg, w: 30, h: leg, line: 'hair' },
        { t: 'rect', x: w - 60, y: h - leg, w: 30, h: leg, line: 'hair' },
      ];
    }
    case 'daybed': {
      const leg = Math.min(80, h * 0.12);
      const frameTop = h * 0.45;
      const mattress = h * 0.62;
      const n = Math.max(1, Math.round(w / 650));
      const gap = 10;
      const cw = (w - gap * (n - 1)) / n;
      const out: Prim[] = [
        { t: 'rect', x: 0, y: mattress, w, h: h - mattress - leg, line: 'outline', fill: 'paper' },
        { t: 'rect', x: 10, y: frameTop, w: w - 20, h: mattress - frameTop, r: 10, line: 'outline', fill: 'paper' },
        { t: 'rect', x: 40, y: h - leg, w: 30, h: leg, line: 'hair' },
        { t: 'rect', x: w - 70, y: h - leg, w: 30, h: leg, line: 'hair' },
      ];
      for (let i = 0; i < n; i++) out.push({ t: 'rect', x: i * (cw + gap), y: 0, w: cw, h: frameTop, r: Math.min(50, frameTop * 0.25), line: 'hair', fill: 'paper' });
      return out;
    }
    case 'tv': {
      // A thin bezel round a dark screen.
      const b = Math.min(14, Math.min(w, h) * 0.02);
      return [
        { t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: ART.bezel },
        { t: 'rect', x: b, y: b, w: w - 2 * b, h: h - 2 * b, line: 'hair', fill: ART.screen },
      ];
    }
    case 'artwork': {
      // A thin black frame, a white passe-partout, the motif inside.
      const f = Math.min(25, Math.min(w, h) * 0.04);
      const p = Math.min(60, Math.min(w, h) * 0.1);
      return [
        { t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: ART.frame },
        { t: 'rect', x: f, y: f, w: w - 2 * f, h: h - 2 * f, line: 'hair', fill: 'paper' },
        ...motifPrims(motif, f + p, f + p, w - 2 * (f + p), h - 2 * (f + p)),
      ];
    }
    case 'chair': {
      // Seen from the front; y down from the top. The same seat height and footrest as 3D (chairParts).
      const { seatTop, seat, leg, foot } = chairParts(spec, w, h);
      const seatY = h - seatTop;
      const out: Prim[] = [{ t: 'rect', x: 0, y: seatY, w, h: seat, line: 'outline', fill: 'paper' }];
      if (seatY > 0) out.push({ t: 'rect', x: leg, y: 0, w: w - 2 * leg, h: seatY, r: 8, line: 'hair', fill: 'paper' });
      out.push(
        { t: 'rect', x: leg, y: seatY + seat, w: leg, h: h - seatY - seat, line: 'hair' },
        { t: 'rect', x: w - 2 * leg, y: seatY + seat, w: leg, h: h - seatY - seat, line: 'hair' },
      );
      if (foot) out.push(seg(leg, h - foot, w - leg, h - foot));
      return out;
    }
    case 'wardrobe':
      return wardrobeElevation(wardrobeDoorsFor(w, spec.doors), w, h, handle, topCabinetMM);
    case 'shelf': {
      const side = Math.min(20, w * 0.04);
      const n = shelvesFor(h, spec.shelves);
      const out: Prim[] = [box(w, h), { t: 'rect', x: side, y: side, w: w - 2 * side, h: h - 2 * side, line: 'hair', fill: 'paper' }];
      for (let i = 1; i <= n; i++) {
        const y = side + ((h - 2 * side) * i) / (n + 1);
        out.push(seg(side, y, w - side, y));
      }
      return [...out, ...shelfBooksElevation(shelfBookRows(spec, w, h), h, spec.seed)];
    }
    case 'books':
      return booksElevation(w, h, spec.seed);
    case 'plant':
      return plantElevation(spec.plant ?? 'monstera', w, h);
    case 'builtin':
      return [...builtinElevation(w, h, layoutOf(spec, w, h)), ...shelfBooksElevation(shelfBookRows(spec, w, h), h, spec.seed)];
  }
}

/** One block of a piece of furniture in 3D: object-local mm, x along the width, y toward the front, z up from the floor. */
export interface FurnitureSolid {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Drawn as a cylinder (an oval one when w ≠ d) filling the block: a round top, a post, a foot. */
  round?: boolean;
  /** Drawn as a sphere (an ellipsoid when the sides differ) filling the block: a plant's leaves. */
  sphere?: boolean;
  /** Its own colour, over the object's (a book's cover, a leaf, a pot). */
  color?: `#${string}`;
  /** Keeps its colour when the object is painted: a book in a painted bookcase. */
  ownColor?: boolean;
  /** Its outline seen from above, when not square (a Snett corner's 45° part): x and y as the block's, z and h its height. */
  poly?: [number, number][];
}

/**
 * A table's Ben (`metadata.tableBase`, Carl 16 dec, card table-legs-choice): Fyra ben, the default whatever the size or
 * form; Två pelare, a post in from each short end on a low foot across the table (the corners free at a bench); En
 * pelare, one post in the middle on a round foot. Never chosen by the size: the most common table is the default.
 */
export const TABLE_BASES = ['legs', 'twin', 'pedestal'] as const;
/** `builtIn`: a desk in a built-in bookcase, its board between the bookcase's boards, no legs (builtinAround.ts). */
/**
 * A desk's own (Fäste, Carl 17 dec, fixingRules.ts): Konsoler under its back; Konsoler och två ben, a leg at each end
 * of the front so the place for the chair and the knees stays free; Konsoler och ett ben, one leg in the middle of the
 * front, for a top nobody sits at.
 */
export const DESK_BASES = ['brackets', 'bracketsTwo', 'bracketsLeg'] as const;
/** Whether the desk hangs on brackets (along its back, and the side wall under a corner desk's return). */
export const onBrackets = (base: TableBase): boolean => (DESK_BASES as readonly string[]).includes(base);
export type TableBase = (typeof TABLE_BASES)[number] | (typeof DESK_BASES)[number] | 'builtIn';

/** A pedestal's post and foot across, mm, from the smaller side of the top. */
const pedestalSizes = (w: number, d: number) => {
  const side = Math.min(w, d);
  return { post: Math.min(90, side * 0.12), foot: Math.min(side * 0.55, 480) };
};

/** Two pillars along the length: the post, the foot's height and where the posts stand (centres, mm from the left). */
const twinSizes = (w: number, h: number, top: number) => {
  const post = Math.min(80, w * 0.06);
  const plate = Math.min(40, (h - top) * 0.06);
  const inset = Math.max(post * 2, w * 0.2);
  return { post, plate, at: [inset, w - inset] };
};

const block = (x: number, y: number, z: number, w: number, d: number, h: number): FurnitureSolid => ({ x, y, z, w, d, h });

/** The usual chair seat, mm: a chair drawn at another height keeps its seat in proportion. */
export const CHAIR_SEAT_MM = 450;
/** A seat this high (a bar stool) has a footrest this far under it. */
const FOOTREST_BELOW_SEAT_MM = 450;

/**
 * A chair's parts up the height: the seat's top (the whole height when it has no back), the seat's thickness, the leg,
 * and the footrest's height from the floor (0 = none, only on a seat high enough to need one).
 */
function chairParts(spec: { seatMM?: number; back?: boolean }, w: number, h: number) {
  const seatTop = spec.back === false ? h : Math.min(h, spec.seatMM ?? h * (CHAIR_SEAT_MM / 850));
  const seat = Math.min(40, h * 0.05);
  const leg = Math.min(30, w * 0.07);
  const foot = seatTop >= 600 ? seatTop - FOOTREST_BELOW_SEAT_MM : 0;
  return { seatTop, seat, leg, foot };
}

/**
 * The thing's own choices into its spec, so every view draws the same: a chair without a back (`metadata.chairBack`), a
 * plant's species (`metadata.plant`), a built-in bookcase's boxes and base (`metadata.builtin`).
 */
/**
 * Snett hörn on a desk (Carl 17 dec): its top filled across the inside corner with a 45° edge, where one sits. On the
 * first desk, in front of it beside the second: x y from its back left, as its plan and solids.
 */
export function deskCornerFill(c: CornerJoin | undefined, w: number, d: number): [number, number][] | null {
  if (!c || c.look !== 'diag' || c.role !== 'into') return null;
  const x = c.side === 'right' ? w - c.mm : c.mm;
  const k = c.side === 'right' ? -1 : 1;
  return [
    [x + k * CORNER_CUT_MM, d],
    [x, d],
    [x, d + CORNER_CUT_MM],
  ];
}

export function furnitureSpecWith<S extends GrammarSpec>(
  spec: S,
  ctx: { noBack?: boolean; plant?: PlantKind; builtin?: BuiltinChoice; books?: boolean; bookSeed?: number; corner?: CornerJoin; deskCorner?: DeskCorner },
): S {
  const seed = ctx.bookSeed !== undefined ? { seed: ctx.bookSeed } : {};
  if (spec.kind === 'books') return { ...spec, ...seed };
  if (spec.kind === 'shelf' && ctx.books) return { ...spec, books: true, ...seed };
  if (spec.kind === 'builtin' && (ctx.builtin || ctx.books || ctx.corner)) return { ...spec, ...ctx.builtin, ...(ctx.books ? { books: true } : {}), ...(ctx.corner ? { corner: ctx.corner } : {}), ...seed };
  if (spec.kind === 'table' && (ctx.corner || ctx.deskCorner)) return { ...spec, ...(ctx.corner ? { corner: ctx.corner } : {}), ...(ctx.deskCorner ? { l: ctx.deskCorner } : {}) };
  if (spec.kind === 'chair' && ctx.noBack) return { ...spec, back: false };
  if (spec.kind === 'plant' && ctx.plant) return { ...spec, plant: ctx.plant };
  return spec;
}

export const layoutOf = (spec: BuiltinChoice, w: number, h: number) => {
  const corner = cornerOf(spec, w);
  return { ...builtinLayout(w, h, spec.box ?? BUILTIN_BOX_DEFAULT, spec.baseMM ?? 0, spec.baseDoors ?? true, corner.holes, corner.cols, spec.lines), openSide: corner.openSide, diag: corner.diag };
};

/** Four legs under a round top, on its diagonals inside the rim, up to `top`: front left, front right, back left, back right. */
const diagonalLegs = (w: number, d: number, leg: number, top: number): FurnitureSolid[] => {
  const at = (side: number, sign: number) => side / 2 + (sign * 0.7 * side) / (2 * Math.SQRT2) - leg / 2;
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => block(at(w, sx), at(d, sy), 0, leg, leg, top));
};

/** Four legs inset from the corners, from the floor up to `top`. */
const fourLegs = (w: number, d: number, leg: number, inset: number, top: number): FurnitureSolid[] =>
  [
    [inset, inset],
    [w - inset - leg, inset],
    [inset, d - inset - leg],
    [w - inset - leg, d - inset - leg],
  ].map(([x, y]) => block(x, y, 0, leg, leg, top));

/**
 * Loose furniture in 3D as its silhouette in a handful of blocks (Carl 30 nov: a sofa and a table read as boxes),
 * never a model: the same counts as the plan (seats, pillows) from the same sizes, so a three-seater in the plan is
 * three cushions in 3D. Everything stays inside w × d × h, so selection and handles keep working on the outer box.
 * Null for what has no figure yet: it stays a box.
 */
export function furnitureSolids(
  spec: GrammarSpec,
  { w, d, h }: { w: number; d: number; h: number },
  round = false,
  sofa?: SofaShape,
  base: TableBase = 'legs',
): FurnitureSolid[] | null {
  if (spec.kind === 'table' && !round && deskFits(spec.l, w, d)) return deskSolids(spec.l, w, d, h, base);
  const fill = spec.kind === 'table' ? deskCornerFill(spec.corner, w, d) : null;
  if (fill) {
    const own = furnitureSolids({ kind: 'table' }, { w, d, h }, round, sofa, base) ?? [];
    const top = Math.min(40, h * 0.06);
    const xs = fill.map((p) => p[0]);
    return [...own, { x: Math.min(...xs), y: d, z: h - top, w: CORNER_CUT_MM, d: CORNER_CUT_MM, h: top, poly: fill }];
  }
  switch (spec.kind) {
    case 'table': {
      const top = Math.min(40, h * 0.06);
      const leg = Math.min(60, w * 0.05, d * 0.1);
      const inset = Math.min(60, w * 0.05, d * 0.08);
      const board = round ? { ...block(0, 0, h - top, w, d, top), round: true } : block(0, 0, h - top, w, d, top);
      if (base === 'builtIn') return [board];
      if (onBrackets(base)) {
        const front = d - inset - leg;
        const legs = base === 'bracketsTwo' ? [block(inset, front, 0, leg, leg, h - top), block(w - inset - leg, front, 0, leg, leg, h - top)] : base === 'bracketsLeg' ? [block((w - leg) / 2, front, 0, leg, leg, h - top)] : [];
        return [board, ...deskBrackets(w, d, h - top), ...legs];
      }
      if (base === 'twin') {
        // Två pelare: a post in from each end, each on a low foot across most of the depth.
        const { post, plate, at } = twinSizes(w, h, top);
        const foot = d * 0.7;
        return [
          board,
          ...at.flatMap((x) => [
            block(x - post / 2, (d - post) / 2, plate, post, post, h - top - plate),
            block(x - post, (d - foot) / 2, 0, post * 2, foot, plate),
          ]),
        ];
      }
      if (base === 'pedestal') {
        // En pelare: one post in the middle on a round foot, under a round top or a square one.
        const { post, foot } = pedestalSizes(w, d);
        const plate = Math.min(30, h * 0.05);
        return [
          board,
          { ...block((w - post) / 2, (d - post) / 2, plate, post, post, h - top - plate), round: true },
          { ...block((w - foot) / 2, (d - foot) / 2, 0, foot, foot, plate), round: true },
        ];
      }
      if (round) {
        const disc = board;
        // Four legs under the round top: on its diagonals, inside the rim.
        return [disc, ...diagonalLegs(w, d, leg, h - top)];
      }
      return [board, ...fourLegs(w, d, leg, inset, h - top)];
    }
    case 'rug':
      return [round ? { ...block(0, 0, 0, w, d, h), round: true } : block(0, 0, 0, w, d, h)];
    case 'chair': {
      const { seatTop, seat, leg, foot } = chairParts(spec, w, h);
      const back = Math.min(40, d * 0.1);
      const rail = Math.min(20, leg);
      if (round) {
        // Rund sits: a disc on legs on the diagonals inside the rim; a bar stool's footrest runs between them.
        const legs = diagonalLegs(w, d, leg, seatTop - seat);
        const [fl, fr, bl] = legs;
        const span = fr.x + leg - fl.x;
        return [
          { ...block(0, 0, seatTop - seat, w, d, seat), round: true },
          ...(seatTop < h ? [block(w * 0.2, d * 0.02, seatTop, w * 0.6, back, h - seatTop)] : []),
          ...legs,
          ...(foot ? [block(fl.x, fl.y, foot - rail, span, rail, rail), block(bl.x, bl.y + leg - rail, foot - rail, span, rail, rail)] : []),
        ];
      }
      return [
        block(0, 0, seatTop - seat, w, d, seat),
        ...(seatTop < h ? [block(0, 0, seatTop, w, back, h - seatTop)] : []),
        ...fourLegs(w, d, leg, 0, seatTop - seat),
        // A bar stool's footrest: a rail between the front legs and one between the back legs.
        ...(foot ? [block(leg, 0, foot - rail, w - 2 * leg, rail, rail), block(leg, d - rail, foot - rail, w - 2 * leg, rail, rail)] : []),
      ];
    }
    case 'sofa': {
      const ends = sofaShapeOf(spec.ends, sofa);
      if (ends) return sofaSolids(w, d, h, ends);
      const arm = armFor(w);
      const back = Math.min(220, d * 0.25);
      const leg = Math.min(70, h * 0.09);
      const base = h * 0.32;
      const seatTop = h * 0.5;
      const armTop = h * 0.72;
      const n = seatsFor(w, spec.seats);
      const gap = Math.min(12, (w - 2 * arm) * 0.01);
      const cw = (w - 2 * arm - gap * (n - 1)) / n;
      return [
        block(0, 0, leg, arm, d, armTop - leg),
        block(w - arm, 0, leg, arm, d, armTop - leg),
        block(arm, 0, leg, w - 2 * arm, back, h - leg),
        block(arm, back, leg, w - 2 * arm, d - back, base - leg),
        ...Array.from({ length: n }, (_, i) => block(arm + i * (cw + gap), back, base, cw, d - back, seatTop - base)),
        ...fourLegs(w, d, Math.min(40, arm * 0.4), Math.min(30, arm * 0.2), leg),
      ];
    }
    case 'bench': {
      const seat = Math.min(40, h * 0.1);
      const end = Math.min(40, w * 0.05);
      return [block(0, 0, h - seat, w, d, seat), block(end, 0, 0, end, d, h - seat), block(w - 2 * end, 0, 0, end, d, h - seat)];
    }
    case 'ottoman': {
      const leg = Math.min(60, h * 0.15);
      const cushionAt = h * 0.7;
      if (round) {
        return [
          { ...block(0, 0, leg, w, d, cushionAt - leg), round: true },
          { ...block(10, 10, cushionAt, w - 20, d - 20, h - cushionAt), round: true },
          ...diagonalLegs(w, d, 30, leg),
        ];
      }
      return [
        block(0, 0, leg, w, d, cushionAt - leg),
        block(10, 10, cushionAt, w - 20, d - 20, h - cushionAt),
        ...fourLegs(w, d, 30, 30, leg),
      ];
    }
    case 'daybed': {
      const leg = Math.min(80, h * 0.12);
      const back = Math.min(200, d * 0.25);
      const frameTop = h * 0.38;
      const mattressTop = h * 0.55;
      const n = Math.max(1, Math.round(w / 650));
      const gap = 10;
      const cw = (w - gap * (n - 1)) / n;
      return [
        block(0, 0, leg, w, d, frameTop - leg),
        block(10, back, frameTop, w - 20, d - back - 10, mattressTop - frameTop),
        ...Array.from({ length: n }, (_, i) => block(i * (cw + gap), 0, frameTop, cw, back, h - frameTop)),
        ...fourLegs(w, d, 40, 40, leg),
      ];
    }
    case 'bed': {
      const leg = Math.min(120, h * 0.22);
      const head = Math.min(60, d * 0.04);
      const frameTop = h * 0.5;
      const mattressTop = h * 0.82;
      const m = Math.min(30, w * 0.02);
      const n = pillowsFor(w, spec.pillows);
      const pm = Math.min(80, w * 0.06);
      const ph = Math.min(380, d * 0.18);
      const pw = (w - pm * (n + 1)) / n;
      return [
        block(0, 0, 0, w, head, h),
        block(0, head, leg, w, d - head, frameTop - leg),
        block(m, head + m, frameTop, w - 2 * m, d - head - 2 * m, mattressTop - frameTop),
        ...Array.from({ length: n }, (_, i) => block(pm + i * (pw + pm), head + pm, mattressTop, pw, ph, h - mattressTop)),
        ...fourLegs(w, d, Math.min(60, w * 0.05), Math.min(40, w * 0.03), leg),
      ];
    }
    case 'shelf': {
      // Open boards, the shelves at the wall view's heights (shelfLevels), so books stand in it.
      const side = Math.min(20, w * 0.04);
      const out: FurnitureSolid[] = [block(0, 0, 0, side, d, h), block(w - side, 0, 0, side, d, h), block(side, 0, h - side, w - 2 * side, d, side), block(side, 0, 0, w - 2 * side, d, side), block(side, 0, side, w - 2 * side, 8, h - 2 * side)];
      for (const z of shelfLevels(w, h, spec.shelves)) out.push(block(side, 0, z - side / 2, w - 2 * side, d, side / 2 + 2));
      const { depth, back } = booksDepth(d);
      return [...out, ...shelfBooksSolids(shelfBookRows(spec, w, h), depth, back, spec.seed)];
    }
    case 'books':
      return booksSolids(w, d, h, spec.seed);
    case 'plant':
      return plantSolids(spec.plant ?? 'monstera', w, d, h);
    case 'builtin': {
      const { depth, back } = booksDepth(d);
      return [...builtinSolids(w, d, h, layoutOf(spec, w, h)), ...shelfBooksSolids(shelfBookRows(spec, w, h), depth, back, spec.seed)];
    }
    default:
      return null;
  }
}
