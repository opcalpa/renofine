/**
 * The drawing rules: one spec + the instance's real size in, the plan and the
 * elevation out — both in mm. Everything that varies with size (door count,
 * bowl count, handle length) is decided here from the measurements, so a
 * resized object is redrawn, never stretched.
 *
 * The first prim of every result is the object's outline; the renderer keeps
 * only that one when the object is too small on screen for detail.
 */

import { bathElevation, bathOverheadPlan, bathPlan, isBathSpec } from './bathRules';
import { heatElevation, heatPlan, isHeatSpec } from './heatRules';
import { buildingElevation, buildingPlan, isBuildingSpec, withShapeForm } from './buildingRules';
import { isStairSpec, stairElevation, stairPlan } from './stairRules';
import { furnitureElevation, furniturePlan, furnitureSpecWith, type TableBase } from './furnitureRules';
import { shelfFixingElevation, type RailSpan, type ShelfFixing } from './fixingRules';
import { coldElevation, hingeIsChoice, isColdSpec, microwaveElevation, swingPrims, DEFAULT_HINGE, FULL_HEIGHT_FROM } from './applianceRules';
import { lightElevation, lightPlan } from './lightRules';
import { hoodStripPrims, platePrims, stoveElevation, stovePlan, HOOD_STRIP_MM } from './cookingRules';
import { OBJECT_STYLE } from './objectStyle';
import { slabLookOf } from '../../canvas/utils/slabPattern';
import { box, handlePrim, seg, sheet } from './prims';
import type { ArtMotif, BenchUnder, HatShelfUnder, BoxMaterial, BuiltinChoice, CornerJoin, DeskCorner, FireplaceLook, Hearth, LampShade, CabinetFront, FrontRow, GrammarDims, GrammarSpec, HandleStyle, Hinge, PillarForm, PlantKind, Prim, SofaShape } from './types';
import { macroRows, presetRows, resolveRows, type FrontSort } from './frontRows';
import { boardHolePrims, type BoardHole, type BoardMount } from '../boards';

/** Standard plinth height; a cabinet's own `plinthMM` overrides it (0 = legs, no plinth). */
export const PLINTH_MM = 150;
const GAP = 3;
const TALL_FROM = 1400;
const MODULE = 600;

/** Where the object sits vertically — decides plinth, handle side and plan dashing. */
export interface GrammarContext {
  /** Bottom of the object above the floor (mm). */
  bottomMM: number;
  /** Door handles (wall view only). Default: a bar. */
  handle?: HandleStyle;
  /** A custom box's material. Default: a painted board. */
  material?: BoxMaterial;
  /** A base cabinet's face. Default: from its width (see `cabinetFront`). */
  front?: CabinetFront;
  /** The face as the user's own rows (frontRows.ts); wins over `front`. */
  frontRows?: FrontRow[];
  /** Plinth height under a floor unit, mm. Default PLINTH_MM; 0 = none. */
  plinthMM?: number;
  /**
   * Legs under a floor unit, mm: "Ben" picked since 2026-10-21 (plinthMM 0 AND
   * legsMM set). The body stands on legs as high as the plinth was, no plinth
   * drawn. plinthMM 0 WITHOUT legsMM is a row saved before: no plinth, no legs,
   * the body on the floor at its stored height (720), drawn as it always was.
   */
  legsMM?: number;
  /** A base unit that keeps doors by default: under the sink, in a corner (see cabinetDefaults). */
  keepsDoors?: boolean;
  /** A stair's turn, the instance's own choice (Objektdetaljer); default the catalog's. */
  turn?: 'left' | 'right';
  /** The instance's height, mm: a stair's storey, whether a door is full height. */
  heightMM?: number;
  /** The door's hinge side seen from the front (fridge, freezer, a one-door tall unit). */
  hinge?: Hinge;
  /** A fridge or freezer behind the kitchen's own fronts (else free-standing). */
  integrated?: boolean;
  /** A spot track's spots as set (`metadata.spots`). */
  spots?: number;
  /** How far a pendant hangs below the ceiling on its cord, mm. */
  pendantMM?: number;
  /**
   * Objects sitting in this one (an oven in its housing), in the elevation's
   * frame: mm from the left and from the top. The front is drawn around them.
   */
  cutouts?: Cutout[];
  /** A board's holes and how it lies (boards.ts): drawn through the face each view sees. */
  board?: { mount: BoardMount; holes: BoardHole[] };
  /** Form Rund (`metadata.form`): a table drawn as a circle or an oval inside its size. */
  round?: boolean;
  /** A chair or bar stool without a back (`metadata.chairBack` 'none'). */
  noBack?: boolean;
  /** A plant's species (`metadata.plant`). */
  plant?: PlantKind;
  /** A built-in bookcase's box size and base (`metadata.builtin`). */
  builtin?: BuiltinChoice;
  /** How it meets the piece round a corner (`metadata.corner`). */
  corner?: CornerJoin;
  /** A corner desk's L (`metadata.deskCorner`). */
  deskCorner?: DeskCorner;
  /** A shelf's Fäste (`metadata.fixing`): Dolda konsoler unless set (fixingRules.ts). */
  fixing?: ShelfFixing;
  /** Where the rails it shares reach from it (`metadata.rail`, railSpan.ts). */
  rail?: RailSpan;
  /** A bookcase's Böcker (`metadata.books`): books on its shelves, part of the bookcase. */
  books?: boolean;
  /** The thing's own mix of book covers (Carl 17 dec: "färgerna blir mer random mellan flera olika hyllplan"): from its id. */
  bookSeed?: number;
  /** A table's Ben (`metadata.tableBase`): Fyra ben when unset, Två pelare or En pelare. */
  tableBase?: TableBase;
  /** A sofa's ends (`metadata.sofa`), over the card's own. */
  sofa?: SofaShape;
  /** A pillar's form (`metadata.form`): Rund, Halvrund, Kvartsrund, Kantig. */
  pillarForm?: PillarForm;
  /** A painting's motif (`metadata.motif`). */
  motif?: ArtMotif;
  /** What is under a bench's seat or a hat shelf (`metadata.under`), checked against the thing's own list. */
  under?: BenchUnder | HatShelfUnder;
  /** A ceiling lamp's or pendant's shade (`metadata.lampShade`); a cone when unset. */
  lampShade?: LampShade;
  /** An extractor built into the wall cabinets (`metadata.hoodMount` 'cabinet'): a cabinet front with a fan strip. */
  hoodInCabinet?: boolean;
  /** Light under a wall cabinet (`metadata.underLight`): a lit strip under its bottom. */
  underLight?: boolean;
  /**
   * A wardrobe's överskåp (`metadata.topCabinet` 'ceiling'): how high the cupboard on top of it is, mm. The wardrobe
   * itself is the rest of the height; the two meet at a thin line (topCabinet.ts).
   */
  topCabinetMM?: number;
  /** Golvskydd in front of a fireplace (`metadata.hearth`). */
  hearth?: Hearth;
  /** An open fireplace's surface and shelf (`metadata.fireplace`), defaults filled in. */
  fireplace?: FireplaceLook;
  /** An open fireplace's back against a wall: that wall's thickness, mm, so the firebox goes into it (fireplaceRecess.ts). */
  wallBehindMM?: number;
}

export interface Cutout {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FLOOR: GrammarContext = { bottomMM: 0 };
/** How high the lit strip under a wall cabinet is drawn, mm. */
export const UNDER_LIGHT_STRIP_MM = 12;
/** How far its dashed rays reach down in the wall view, mm. */
const UNDER_LIGHT_RAY_MM = 140;

export const doorsFor = (w: number, doors?: number) => doors ?? Math.max(1, Math.ceil(w / MODULE - 0.01));
export const bowlsFor = (w: number, bowls?: number) => bowls ?? (w >= 1000 ? 2 : 1);

/**
 * Where a kitchen sink's bowls, drains and tap hole sit in its w × d (x from the left, y from the back), so the plan,
 * the worktop's cut-out and the 3D bowls are one drawing (3D-ronden 8 dec, D4).
 */
export function sinkLayout(w: number, d: number, bowls?: number) {
  const n = bowlsFor(w, bowls);
  const side = Math.min(60, w * 0.08);
  const back = Math.min(90, d * 0.2);
  const front = Math.min(50, d * 0.1);
  const gap = 40;
  const bw = (w - 2 * side - (n - 1) * gap) / n;
  const bh = d - back - front;
  return {
    bowls: Array.from({ length: n }, (_, i) => {
      const x = side + i * (bw + gap);
      return { x, y: back, w: bw, h: bh, r: Math.min(40, bw * 0.12), drainX: x + bw / 2, drainY: back + bh * 0.55, drainR: Math.min(22, bw * 0.06) };
    }),
    tap: { x: w / 2, y: back / 2, r: Math.min(16, back * 0.3) },
  };
}
export const isOverhead = (ctx: GrammarContext) => ctx.bottomMM >= OBJECT_STYLE.overheadFromMM;


/** Objects whose doors carry a handle — the ones a handle style applies to. */
export const hasDoors = (spec?: GrammarSpec) =>
  spec?.kind === 'cabinet' || spec?.kind === 'wardrobe' || (spec?.kind === 'appliance' && spec.front === 'panel');

/** A box in its material: the outline first, then the material's look over it (plain materials have none). */
function materialBox(w: number, h: number, ctx: GrammarContext, view: 'plan' | 'elevation'): Prim[] {
  const look = slabLookOf(ctx.material);
  const out: Prim[] = look === 'plain' ? [box(w, h)] : [box(w, h), { t: 'pattern', x: 0, y: 0, w, h, look }];
  // A board's holes and cut-outs (boards.ts), over its look so they read through it.
  if (ctx.board) out.push(...boardHolePrims(ctx.board.holes, ctx.board.mount, view, { w, h }));
  return out;
}

// ─── Plan ────────────────────────────────────────────────────────────────

export function planPrims(spec: GrammarSpec, { w, d }: GrammarDims, ctx: GrammarContext = FLOOR): Prim[] {
  // A light is drawn as the fitting it is, whatever height it hangs at (lightRules.ts).
  if (spec.kind === 'light') return lightPlan(spec, { w, d }, ctx);
  const own = ownPlanPrims(spec, { w, d }, ctx);
  // A full-height door swings out into the room: dashed, as on Jossi's plan (RF, F).
  return swingsInPlan(spec, w, ctx) ? [...own, ...swingPrims(w, d, ctx.hinge ?? DEFAULT_HINGE)] : own;
}

function swingsInPlan(spec: GrammarSpec, w: number, ctx: GrammarContext): boolean {
  const h = ctx.heightMM ?? 0;
  return h >= FULL_HEIGHT_FROM && hingeIsChoice(spec, w, h, ctx.bottomMM);
}

function ownPlanPrims(spec: GrammarSpec, { w, d }: GrammarDims, ctx: GrammarContext): Prim[] {
  // Above the cut plane (wall cabinets, hoods, a high shelf): dashed outline,
  // no tone, nothing inside but the code — the convention on every plan.
  if (isOverhead(ctx)) {
    const own = isBathSpec(spec) ? bathOverheadPlan(spec, { w, d }) : null;
    if (own) return own;
    const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'hidden' }];
    if (spec.kind === 'hood') out.push(seg(0, 0, w, d, 'hidden'), seg(w, 0, 0, d, 'hidden'));
    if ('code' in spec && spec.code) out.push({ t: 'code', x: w / 2, y: d / 2, code: spec.code });
    // A shelf's hole for a cable: dashed like the shelf it is in.
    if (spec.kind === 'box' && ctx.board) out.push(...boardHolePrims(ctx.board.holes, ctx.board.mount, 'plan', { w, h: d }, { hidden: true }));
    return out;
  }
  switch (spec.kind) {
    case 'cabinet': {
      const n = doorsFor(w, spec.doors);
      // A loose chest of drawers is a piece of furniture on paper: one top seen from above, no doors to divide it.
      if (spec.loose) return [sheet(w, d)];
      const out: Prim[] = [box(w, d)];
      for (let i = 1; i < n; i++) out.push(seg((w * i) / n, 0, (w * i) / n, d));
      // One code per cabinet, as a broker's plan writes it (a two-door ST read "ST ST", Gotlandsgatan 13 dec).
      if (spec.code) out.push({ t: 'code', x: w / 2, y: d / 2, code: spec.code });
      return out;
    }
    case 'appliance': {
      const m = Math.min(20, w * 0.04, d * 0.04);
      return [
        box(w, d),
        { t: 'rect', x: m, y: m, w: w - 2 * m, h: d - 2 * m, line: 'hair' },
        { t: 'code', x: w / 2, y: d / 2, code: spec.code },
      ];
    }
    case 'hob':
      return [box(w, d, { r: 8 }), ...platePrims(w, d)];
    case 'stove':
      return stovePlan(w, d);
    case 'hood':
      return [box(w, d), seg(0, 0, w, d), seg(w, 0, 0, d)];
    case 'sink': {
      const { bowls, tap } = sinkLayout(w, d, spec.bowls);
      const out: Prim[] = [box(w, d, { r: 6 })];
      for (const b of bowls) {
        out.push({ t: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, r: b.r, line: 'hair', fill: 'paper' });
        out.push({ t: 'circle', x: b.drainX, y: b.drainY, r: b.drainR, line: 'hair' });
      }
      out.push({ t: 'circle', x: tap.x, y: tap.y, r: tap.r, line: 'hair' });
      return out;
    }
    case 'box':
    case 'rod':
      return materialBox(w, d, ctx, 'plan');
    case 'light':
      return lightPlan(spec, { w, d }, ctx);
    default:
      if (isBathSpec(spec)) return bathPlan(spec, { w, d });
      if (isHeatSpec(spec)) return heatPlan(spec, { w, d });
      if (isBuildingSpec(spec)) return buildingPlan(withShapeForm(spec, ctx), { w, d }, ctx.hearth, ctx.wallBehindMM);
      if (isStairSpec(spec)) return stairPlan(spec, { w, d }, ctx);
      return furniturePlan(furnitureSpecWith(spec, ctx), { w, d }, ctx.round, ctx.sofa);
  }
}

// ─── Elevation ───────────────────────────────────────────────────────────

/** Door fronts in a grid; handles at the meeting edge, where a hand reaches. */
function doorFronts(w: number, frontH: number, cols: number, ctx: GrammarContext, opensFromBelow = false, split = true): Prim[] {
  const out: Prim[] = [];
  // A tall door is split on its height unless the rows already say how (the front's own rows never split again).
  const tall = split && !opensFromBelow && frontH + (ctx.bottomMM < 50 ? plinthOf(ctx) : 0) >= TALL_FROM;
  const rows = tall ? [0, frontH * 0.4, frontH] : [0, frontH];
  const dw = (w - GAP * (cols - 1)) / cols;
  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r] + (r > 0 ? GAP / 2 : 0);
    const rh = rows[r + 1] - rows[r] - (rows.length > 2 ? GAP / 2 : 0);
    // Wall cabinets and the upper row of a tall unit open from below; the rest from above.
    const handleLow = opensFromBelow || isOverhead(ctx) || (tall && r === 0);
    const hl = Math.min(128, rh * 0.3);
    const hy = handleLow ? y0 + rh - Math.min(120, rh * 0.2) - hl / 2 : y0 + Math.min(180, rh * 0.2) + hl / 2;
    for (let c = 0; c < cols; c++) {
      const x0 = c * (dw + GAP);
      out.push({ t: 'rect', x: x0, y: y0, w: dw, h: rh, line: 'outline', fill: 'tone' });
      // A single door hung on the right opens from its left edge.
      const handleRight = cols === 1 ? ctx.hinge !== 'right' : c % 2 === 0;
      const hx = handleRight ? x0 + dw - Math.min(50, dw * 0.12) : x0 + Math.min(50, dw * 0.12);
      out.push(...handlePrim(ctx.handle, hx, hy, hl));
    }
  }
  return out;
}

/** Under this height a band between built-in objects is a filler strip, not a door. */
const FILLER_UNDER_MM = 120;
/** A base unit's band under a built-in object up to this height is a drawer, not a door. */
const DRAWER_UNDER_MM = 400;

/**
 * Doors around the objects built into the unit: the oven takes its slot and
 * the doors fill the bands above and under it (Jossi's AA). A band above the
 * topmost object opens from below, like the top row of a tall unit; a band too
 * thin for a door is a filler strip; beside a narrower object, filler panels.
 */
function frontsAround(w: number, frontH: number, cols: number, ctx: GrammarContext, cutouts: Cutout[], baseUnit = false): Prim[] {
  const spans = cutouts
    .map((c) => ({ ...c, top: Math.max(0, c.y), bottom: Math.min(frontH, c.y + c.h) }))
    .filter((c) => c.bottom - c.top > GAP)
    .sort((a, b) => a.top - b.top);
  const out: Prim[] = [];
  const band = (y0: number, y1: number, opensFromBelow: boolean) => {
    const top = y0 + (y0 > 0 ? GAP / 2 : 0);
    const h = y1 - top - (y1 < frontH ? GAP / 2 : 0);
    if (h <= GAP) return;
    if (h < FILLER_UNDER_MM) out.push({ t: 'rect', x: 0, y: top, w, h, line: 'outline', fill: 'tone' });
    // Under the oven in a base unit: one drawer across, as Jossi's AA draws it.
    else if (baseUnit && y0 > 0 && h <= DRAWER_UNDER_MM) out.push(...rowFronts(w, h, [{ kind: 'drawer' }], ctx, cols).map((p) => shiftY(p, top)));
    else out.push(...doorFronts(w, h, cols, ctx, opensFromBelow).map((p) => shiftY(p, top)));
  };
  let y = 0;
  spans.forEach((c, i) => {
    if (c.top > y) band(y, c.top, i === 0);
    const left = Math.max(0, c.x);
    const right = Math.min(w, c.x + c.w);
    if (left > GAP) out.push({ t: 'rect', x: 0, y: c.top, w: left - GAP / 2, h: c.bottom - c.top, line: 'outline', fill: 'tone' });
    if (w - right > GAP) out.push({ t: 'rect', x: right + GAP / 2, y: c.top, w: w - right - GAP / 2, h: c.bottom - c.top, line: 'outline', fill: 'tone' });
    y = Math.max(y, c.bottom);
  });
  if (y < frontH) band(y, frontH, false);
  return out;
}

/**
 * From this width a base cabinet's default face is drawers — the Nordic norm
 * (Carl 2026-10-13) — unless it is a unit that keeps doors (sink, corner).
 */
const DRAWERS_FROM = 600;

/**
 * Which front pictures an object offers (dom 7 dec: the carcass is the object,
 * its front is chosen): a base unit (on the floor, or a vanity hung below a
 * metre), a wall unit, a tall unit, or a dishwasher behind the kitchen's fronts.
 * A type with a fixed door count, and everything else, has none.
 */
export function frontSortOf(spec: GrammarSpec | undefined, { d: h }: GrammarDims, ctx: GrammarContext): FrontSort | null {
  if (spec?.kind === 'appliance') return spec.front === 'panel' ? 'panel' : null;
  if (spec?.kind !== 'cabinet' || spec.doors !== undefined) return null;
  if (isOverhead(ctx)) return 'wall';
  return h < TALL_FROM ? 'base' : 'tall';
}

/** Whether the object's front is a choice at all. */
export function frontIsChoice(spec: GrammarSpec | undefined, dims: GrammarDims, ctx: GrammarContext): boolean {
  return frontSortOf(spec, dims, ctx) !== null;
}

/** The face a base cabinet gets: the user's pick, else drawers from 600 mm on the floor unless it keeps doors. */
export function cabinetFront(spec: GrammarSpec | undefined, dims: GrammarDims, ctx: GrammarContext): CabinetFront {
  if (frontSortOf(spec, dims, ctx) !== 'base') return 'doors';
  // A type can say its own face (a bathroom vanity is drawers, hung or not).
  const own = spec?.kind === 'cabinet' ? spec.front : undefined;
  return ctx.front ?? own ?? (ctx.bottomMM < 50 && dims.w >= DRAWERS_FROM && !ctx.keepsDoors ? 'drawers' : 'doors');
}

/** The rows a base cabinet's face has: the user's own, else its chip's. */
export function frontRowsOf(spec: GrammarSpec | undefined, dims: GrammarDims, ctx: GrammarContext, frontH: number): FrontRow[] {
  const sort = frontSortOf(spec, dims, ctx);
  if (sort && ctx.frontRows?.length) return ctx.frontRows;
  // A tall unit's door has always been split on its height; a dishwasher has one front.
  if (sort === 'tall') return presetRows('split', frontH);
  if (sort === 'panel') return presetRows('front1', frontH);
  return macroRows(cabinetFront(spec, dims, ctx), frontH);
}

/**
 * The face row by row, as Jossi draws it: a drawer is a band across the full
 * width with its handle lying across the middle top, a row of doors stands
 * with handles at the meeting edge.
 */
function rowFronts(w: number, frontH: number, rows: FrontRow[], ctx: GrammarContext, cols: number): Prim[] {
  const out: Prim[] = [];
  const placed = resolveRows(rows, frontH);
  const tall = frontH + (ctx.bottomMM < 50 ? plinthOf(ctx) : 0) >= TALL_FROM;
  placed.forEach((r, i) => {
    if (r.kind === 'open') {
      // No front: the shelves show, as the wall view's open shelf draws them.
      out.push({ t: 'rect', x: 0, y: r.y, w, h: r.h, line: 'hair', fill: 'paper' });
      const shelves = Math.max(1, Math.round(r.h / 350) - 1);
      for (let k = 1; k <= shelves; k++) out.push(seg(0, r.y + (r.h * k) / (shelves + 1), w, r.y + (r.h * k) / (shelves + 1), 'hair'));
    } else if (r.kind === 'drawer') {
      out.push({ t: 'rect', x: 0, y: r.y, w, h: r.h, line: 'outline', fill: 'tone' });
      out.push(...handlePrim(ctx.handle, w / 2, r.y + Math.min(60, r.h * 0.25), Math.min(320, w * 0.4), true));
    } else {
      // In a tall unit a door with more under it opens from below, where the hand reaches.
      const fromBelow = tall && i < placed.length - 1;
      out.push(...doorFronts(w, r.h, r.doors ?? cols, ctx, fromBelow, false).map((p) => shiftY(p, r.y)));
    }
  });
  return out;
}

const plinthOf = (ctx: GrammarContext) => Math.max(0, ctx.plinthMM ?? PLINTH_MM);

/** Plinth heights offered for a floor unit, mm (0 = on legs). */
export const PLINTH_CHOICES = [0, 100, 150, 200] as const;

/** Whether the unit stands on a plinth that can be chosen: a cabinet or integrated appliance on the floor. */
export function plinthIsChoice(spec: GrammarSpec | undefined, heightMM: number, bottomMM: number): boolean {
  const unit = (spec?.kind === 'cabinet' && spec.plinth !== false) || (spec?.kind === 'appliance' && spec.front === 'panel');
  return unit && bottomMM < 50 && heightMM >= 500;
}

/** The plinth height the unit has now. */
export const plinthHeight = (ctx: GrammarContext) => plinthOf(ctx);

function plinthPrims(w: number, h: number, ctx: GrammarContext): Prim[] {
  const inset = Math.min(30, w * 0.05);
  const p = plinthOf(ctx);
  return [{ t: 'rect', x: inset, y: h - p, w: w - 2 * inset, h: p, line: 'hair' }];
}

/** A prim moved down by `dy` (the doors under a top drawer). */
function shiftY(p: Prim, dy: number): Prim {
  return 'y' in p ? { ...p, y: p.y + dy } : p;
}

const hasPlinth = (h: number, ctx: GrammarContext, wanted = true) => wanted && plinthOf(ctx) > 0 && ctx.bottomMM < 50 && h >= 500;

/** The height the fronts share: the cabinet less its plinth or its legs. */
export function frontHeightOf(spec: GrammarSpec | undefined, h: number, ctx: GrammarContext): number {
  if (spec?.kind !== 'cabinet' && !(spec?.kind === 'appliance' && spec.front === 'panel')) return h;
  return h - standUnderMM(spec, h, ctx);
}

/** A unit that stands on a plinth or on legs: a cabinet (not one without a plinth) or a panelled appliance, on the floor. */
const standsOnFloor = (spec: GrammarSpec | undefined, h: number, ctx: GrammarContext) =>
  ctx.bottomMM < 50 && h >= 500 && ((spec?.kind === 'cabinet' && (spec.plinth ?? true)) || (spec?.kind === 'appliance' && spec.front === 'panel'));

/**
 * The legs the unit stands on, mm (0 = none): only where "Ben" was picked
 * (plinthMM 0 and legsMM set). The stored height is body + legs, as with a plinth.
 */
export function legsUnderMM(spec: GrammarSpec | undefined, h: number, ctx: GrammarContext): number {
  if (ctx.plinthMM !== 0 || !ctx.legsMM || ctx.legsMM <= 0) return 0;
  return standsOnFloor(spec, h, ctx) && ctx.legsMM < h ? ctx.legsMM : 0;
}

/** What the body stands on, mm: its plinth or its legs. */
export function standUnderMM(spec: GrammarSpec | undefined, h: number, ctx: GrammarContext): number {
  return plinthUnderMM(spec, h, ctx) || legsUnderMM(spec, h, ctx);
}

/** Legs in the wall view: one at each end of the unit, set in a little, under the body. */
function legPrims(w: number, h: number, legs: number): Prim[] {
  const leg = Math.min(40, w / 6);
  const inset = Math.min(50, w / 8);
  return [inset, w - inset - leg].map((x) => ({ t: 'rect', x, y: h - legs, w: leg, h: legs, line: 'hair', fill: 'tone' }) as Prim);
}

/**
 * The plinth the unit stands on, mm (0 = none): the body stands ON it (Carl
 * 2026-10-21, "9,9 fall av 10"), so a unit's stored height is body + plinth
 * and its top (the worktop's underside) moves with the plinth. A cabinet on
 * the floor from 500 mm, an integrated fridge, an integrated dishwasher.
 */
export function plinthUnderMM(spec: GrammarSpec | undefined, h: number, ctx: GrammarContext): number {
  if (spec?.kind === 'cabinet') return hasPlinth(h, ctx, spec.plinth ?? true) ? plinthOf(ctx) : 0;
  if (spec?.kind !== 'appliance') return 0;
  if (isColdSpec(spec)) return ctx.integrated && hasPlinth(h, ctx) ? plinthOf(ctx) : 0;
  return spec.front === 'panel' && hasPlinth(h, ctx) ? plinthOf(ctx) : 0;
}

export function elevationPrims(spec: GrammarSpec, { w, d: h }: GrammarDims, ctx: GrammarContext = FLOOR): Prim[] {
  switch (spec.kind) {
    case 'cabinet': {
      const plinth = plinthUnderMM(spec, h, ctx) > 0;
      const legs = legsUnderMM(spec, h, ctx);
      const frontH = h - standUnderMM(spec, h, ctx);
      const doors = doorsFor(w, spec.doors);
      // On legs the body ends above the floor: open space under it, the legs in it.
      const out: Prim[] = [box(w, h - legs, { fill: undefined })];
      if (legs) out.push(...legPrims(w, h, legs));
      if (ctx.cutouts?.length) out.push(...frontsAround(w, frontH, doors, ctx, ctx.cutouts, h < TALL_FROM && !isOverhead(ctx)));
      else out.push(...rowFronts(w, frontH, frontRowsOf(spec, { w, d: h }, ctx, frontH), ctx, doors));
      if (plinth) out.push(...plinthPrims(w, h, ctx));
      if (spec.code && !ctx.cutouts?.length) out.push({ t: 'code', x: w / doors / 2, y: frontH / 2, code: spec.code });
      // A loose chest of drawers is on paper, its fronts too, like the other loose furniture.
      if (spec.loose) return out.map((p) => ('fill' in p && p.fill === 'tone' ? { ...p, fill: 'paper' as const } : p));
      // Light under a wall cabinet: the lit strip just under its bottom, set in from the sides.
      if (ctx.underLight && isOverhead(ctx)) {
        out.push({ t: 'rect', x: w * 0.04, y: h, w: w * 0.92, h: UNDER_LIGHT_STRIP_MM, line: 'hair', fill: 'paper' });
        // Its light falling on the worktop: short dashed rays down from the strip, one per 200 mm.
        const rays = Math.max(2, Math.round(w / 200));
        for (let i = 0; i < rays; i++) {
          const x = w * 0.04 + (w * 0.92 * (i + 0.5)) / rays;
          out.push(seg(x, h + UNDER_LIGHT_STRIP_MM + 15, x, h + UNDER_LIGHT_STRIP_MM + UNDER_LIGHT_RAY_MM, 'hidden'));
        }
      }
      return out;
    }
    case 'appliance': {
      if (isColdSpec(spec)) {
        return coldElevation(spec, w, h, { hinge: ctx.hinge, integrated: ctx.integrated, handle: ctx.handle, plinthMM: plinthUnderMM(spec, h, ctx) });
      }
      if (spec.front === 'microwave') return microwaveElevation(w, h);
      if (spec.front === 'panel') {
        const plinth = plinthUnderMM(spec, h, ctx) > 0;
        const legs = legsUnderMM(spec, h, ctx);
        const frontH = h - standUnderMM(spec, h, ctx);
        const rows = frontRowsOf(spec, { w, d: h }, ctx, frontH);
        const out: Prim[] = [box(w, h - legs, { fill: undefined }), ...rowFronts(w, frontH, rows, ctx, 1), ...(legs ? legPrims(w, h, legs) : [])];
        if (plinth) out.push(...plinthPrims(w, h, ctx));
        // The code sits in the middle of the lowest front, never on a joint between two.
        const last = resolveRows(rows, frontH).at(-1);
        out.push({ t: 'code', x: w / 2, y: last ? last.y + last.h / 2 : frontH / 2, code: spec.code });
        return out;
      }
      if (spec.front === 'drum') {
        // Washer / dryer: control strip, round door with its glass.
        const strip = Math.min(120, h * 0.15);
        const r = Math.min(w * 0.32, (h - strip) * 0.36);
        const cy = strip + (h - strip) * 0.47;
        return [
          box(w, h),
          seg(0, strip, w, strip),
          { t: 'rect', x: w * 0.08, y: strip * 0.3, w: w * 0.3, h: strip * 0.4, line: 'hair', fill: 'paper' },
          { t: 'circle', x: w / 2, y: cy, r, line: 'outline' },
          { t: 'circle', x: w / 2, y: cy, r: r * 0.72, line: 'hair', fill: 'paper' },
          { t: 'code', x: w / 2, y: cy, code: spec.code },
        ];
      }
      if (spec.front === 'oven') {
        // Same face as the other appliances — box, handle, code — plus the
        // control strip that tells it apart from a drawer.
        const strip = Math.min(100, h * 0.17);
        const hy = strip + Math.min(60, h * 0.1);
        const hw = w * 0.7;
        // Its window under the handle, as the stove's door has it: what tells an oven from a drawer front in 3D.
        const side = Math.min(70, w * 0.12);
        const winTop = hy + Math.min(40, h * 0.07);
        const winBottom = h - Math.min(60, h * 0.1);
        return [
          box(w, h),
          seg(0, strip, w, strip),
          { t: 'rect', x: (w - hw) / 2, y: hy - 7, w: hw, h: 14, r: 7, line: 'outline', fill: 'paper' },
          ...(winBottom - winTop > 60 ? [{ t: 'rect', x: side, y: winTop, w: w - 2 * side, h: winBottom - winTop, r: 6, line: 'hair', fill: 'paper' } as Prim] : []),
          { t: 'code', x: w / 2, y: strip + (h - strip) / 2, code: spec.code },
        ];
      }
      const hl = Math.min(600, h * 0.3);
      return [
        box(w, h),
        ...handlePrim('bar', w - Math.min(60, w * 0.1), h / 2, hl),
        { t: 'code', x: w / 2, y: h / 2, code: spec.code },
      ];
    }
    case 'hob':
      // Built into the worktop: from the front only its glass edge shows.
      return [box(w, Math.min(h, 8), { y: h - Math.min(h, 8) })];
    case 'stove':
      return stoveElevation(w, h);
    case 'hood': {
      // Built into the wall cabinets: a cabinet's doors, opening from below, over the fan strip.
      if (ctx.hoodInCabinet) {
        const frontH = Math.max(0, h - HOOD_STRIP_MM);
        return [box(w, h, { fill: undefined }), ...doorFronts(w, frontH, doorsFor(w), ctx, true, false), ...hoodStripPrims(w, h)];
      }
      const canopy = Math.min(h * 0.35, 160);
      const lip = Math.min(40, canopy * 0.3);
      const cw = Math.min(w * 0.4, 300);
      const cx = (w - cw) / 2;
      return [
        { t: 'poly', pts: [cx, 0, cx + cw, 0, cx + cw, h - canopy, w, h - lip, w, h, 0, h, 0, h - lip, cx, h - canopy], closed: true, line: 'outline', fill: 'tone' },
        seg(0, h - lip, w, h - lip),
        seg(cx, h - canopy, cx + cw, h - canopy),
      ];
    }
    case 'sink': {
      // Set into the worktop: only a thin rim shows above it.
      const rim = Math.min(8, h * 0.15);
      const tx = w / 2;
      const top = h * 0.15;
      const reach = Math.min(120, w * 0.15);
      return [
        box(w, rim, { y: h - rim }),
        { t: 'poly', pts: [tx, h - rim, tx, top, tx + reach, top, tx + reach, top + Math.min(50, h * 0.2)], line: 'outline' },
        { t: 'rect', x: tx - 25, y: h - rim - 30, w: 50, h: 30, line: 'hair' },
      ];
    }
    case 'box':
      // A shelf on visible brackets or rails: they hang under it (fixingRules.ts).
      if (ctx.fixing && ctx.fixing !== 'hidden') return shelfFixingElevation(ctx.fixing, w, h, ctx.rail);
      return materialBox(w, h, ctx, 'elevation');
    case 'rod':
      return materialBox(w, h, ctx, 'elevation');
    case 'light':
      return lightElevation(spec, { w, d: h }, ctx);
    default:
      if (isBathSpec(spec)) return bathElevation(spec, { w, d: h });
      if (isHeatSpec(spec)) return heatElevation(spec, { w, d: h });
      if (isBuildingSpec(spec)) return buildingElevation(withShapeForm(spec, ctx), { w, d: h }, ctx.hearth, ctx.fireplace);
      if (isStairSpec(spec)) return stairElevation({ w, d: h });
      return furnitureElevation(furnitureSpecWith(spec, ctx), { w, d: h }, ctx.handle, ctx.round, ctx.motif, ctx.topCabinetMM, ctx.sofa, ctx.tableBase);
  }
}
