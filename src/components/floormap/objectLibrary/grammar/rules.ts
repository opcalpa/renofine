/**
 * The drawing rules: one spec + the instance's real size in, the plan and the
 * elevation out — both in mm. Everything that varies with size (door count,
 * bowl count, handle length) is decided here from the measurements, so a
 * resized object is redrawn, never stretched.
 *
 * The first prim of every result is the object's outline; the renderer keeps
 * only that one when the object is too small on screen for detail.
 */

import { bathElevation, bathPlan } from './bathRules';
import { furnitureElevation, furniturePlan } from './furnitureRules';
import { OBJECT_STYLE } from './objectStyle';
import { box, handlePrim, seg } from './prims';
import type { BoxMaterial, GrammarDims, GrammarSpec, HandleStyle, Prim } from './types';

const PLINTH = 150;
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
}

const FLOOR: GrammarContext = { bottomMM: 0 };

export const doorsFor = (w: number, doors?: number) => doors ?? Math.max(1, Math.ceil(w / MODULE - 0.01));
export const bowlsFor = (w: number, bowls?: number) => bowls ?? (w >= 1000 ? 2 : 1);
export const isOverhead = (ctx: GrammarContext) => ctx.bottomMM >= OBJECT_STYLE.overheadFromMM;


/** Objects whose doors carry a handle — the ones a handle style applies to. */
export const hasDoors = (spec?: GrammarSpec) =>
  spec?.kind === 'cabinet' || spec?.kind === 'wardrobe' || (spec?.kind === 'appliance' && spec.front === 'panel');

/** Wood grain: three hairlines of uneven length along the box's long side, clear of the centred label. */
function grain(w: number, h: number): Prim[] {
  const runs: [number, number, number][] = [[0.16, 0.08, 0.62], [0.3, 0.3, 0.92], [0.8, 0.12, 0.78]];
  return runs.map(([at, a, b]) => (w >= h ? seg(w * a, h * at, w * b, h * at) : seg(w * at, h * a, w * at, h * b)));
}

const woodBox = (w: number, h: number, ctx: GrammarContext): Prim[] =>
  ctx.material === 'wood' ? [box(w, h, { fill: 'wood' }), ...grain(w, h)] : [box(w, h)];

// ─── Plan ────────────────────────────────────────────────────────────────

export function planPrims(spec: GrammarSpec, { w, d }: GrammarDims, ctx: GrammarContext = FLOOR): Prim[] {
  // Above the cut plane (wall cabinets, hoods, a high shelf): dashed outline,
  // no tone, nothing inside but the code — the convention on every plan.
  if (isOverhead(ctx)) {
    const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'hidden' }];
    if (spec.kind === 'hood') out.push(seg(0, 0, w, d, 'hidden'), seg(w, 0, 0, d, 'hidden'));
    if ('code' in spec && spec.code) out.push({ t: 'code', x: w / 2, y: d / 2, code: spec.code });
    return out;
  }
  switch (spec.kind) {
    case 'cabinet': {
      const n = doorsFor(w, spec.doors);
      const out: Prim[] = [box(w, d)];
      for (let i = 1; i < n; i++) out.push(seg((w * i) / n, 0, (w * i) / n, d));
      if (spec.code) for (let i = 0; i < n; i++) out.push({ t: 'code', x: (w * (i + 0.5)) / n, y: d / 2, code: spec.code });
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
    case 'hob': {
      const big = Math.min(w, d) * 0.17;
      const small = Math.min(w, d) * 0.12;
      return [
        box(w, d, { r: 8 }),
        { t: 'circle', x: w * 0.28, y: d * 0.3, r: big, line: 'hair' },
        { t: 'circle', x: w * 0.72, y: d * 0.3, r: small, line: 'hair' },
        { t: 'circle', x: w * 0.28, y: d * 0.7, r: small, line: 'hair' },
        { t: 'circle', x: w * 0.72, y: d * 0.7, r: big, line: 'hair' },
      ];
    }
    case 'hood':
      return [box(w, d), seg(0, 0, w, d), seg(w, 0, 0, d)];
    case 'sink': {
      const n = bowlsFor(w, spec.bowls);
      const side = Math.min(60, w * 0.08);
      const back = Math.min(90, d * 0.2);
      const front = Math.min(50, d * 0.1);
      const gap = 40;
      const bw = (w - 2 * side - (n - 1) * gap) / n;
      const bh = d - back - front;
      const out: Prim[] = [box(w, d, { r: 6 })];
      for (let i = 0; i < n; i++) {
        const x = side + i * (bw + gap);
        out.push({ t: 'rect', x, y: back, w: bw, h: bh, r: Math.min(40, bw * 0.12), line: 'hair', fill: 'paper' });
        out.push({ t: 'circle', x: x + bw / 2, y: back + bh * 0.55, r: Math.min(22, bw * 0.06), line: 'hair' });
      }
      out.push({ t: 'circle', x: w / 2, y: back / 2, r: Math.min(16, back * 0.3), line: 'hair' });
      return out;
    }
    case 'box':
      return woodBox(w, d, ctx);
    case 'toilet':
    case 'basin':
    case 'bathtub':
    case 'shower':
    case 'drain':
      return bathPlan(spec.kind, { w, d });
    default:
      return furniturePlan(spec, { w, d });
  }
}

// ─── Elevation ───────────────────────────────────────────────────────────

/** Door fronts in a grid; handles at the meeting edge, where a hand reaches. */
function doorFronts(w: number, frontH: number, cols: number, ctx: GrammarContext): Prim[] {
  const out: Prim[] = [];
  const tall = frontH + (ctx.bottomMM < 50 ? PLINTH : 0) >= TALL_FROM;
  const rows = tall ? [0, frontH * 0.4, frontH] : [0, frontH];
  const dw = (w - GAP * (cols - 1)) / cols;
  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r] + (r > 0 ? GAP / 2 : 0);
    const rh = rows[r + 1] - rows[r] - (rows.length > 2 ? GAP / 2 : 0);
    // Wall cabinets and the upper row of a tall unit open from below; the rest from above.
    const handleLow = isOverhead(ctx) || (tall && r === 0);
    const hl = Math.min(128, rh * 0.3);
    const hy = handleLow ? y0 + rh - Math.min(120, rh * 0.2) - hl / 2 : y0 + Math.min(180, rh * 0.2) + hl / 2;
    for (let c = 0; c < cols; c++) {
      const x0 = c * (dw + GAP);
      out.push({ t: 'rect', x: x0, y: y0, w: dw, h: rh, line: 'outline', fill: 'tone' });
      const hx = c % 2 === 0 ? x0 + dw - Math.min(50, dw * 0.12) : x0 + Math.min(50, dw * 0.12);
      out.push(...handlePrim(ctx.handle, hx, hy, hl));
    }
  }
  return out;
}

function plinthPrims(w: number, h: number): Prim[] {
  const inset = Math.min(30, w * 0.05);
  return [{ t: 'rect', x: inset, y: h - PLINTH, w: w - 2 * inset, h: PLINTH, line: 'hair' }];
}

const hasPlinth = (h: number, ctx: GrammarContext, wanted = true) => wanted && ctx.bottomMM < 50 && h >= 500;

export function elevationPrims(spec: GrammarSpec, { w, d: h }: GrammarDims, ctx: GrammarContext = FLOOR): Prim[] {
  switch (spec.kind) {
    case 'cabinet': {
      const plinth = hasPlinth(h, ctx, spec.plinth ?? true);
      const frontH = h - (plinth ? PLINTH : 0);
      const doors = doorsFor(w, spec.doors);
      const out: Prim[] = [box(w, h, { fill: undefined }), ...doorFronts(w, frontH, doors, ctx)];
      if (plinth) out.push(...plinthPrims(w, h));
      if (spec.code) out.push({ t: 'code', x: w / doors / 2, y: frontH / 2, code: spec.code });
      return out;
    }
    case 'appliance': {
      if (spec.front === 'panel') {
        const plinth = hasPlinth(h, ctx);
        const frontH = h - (plinth ? PLINTH : 0);
        const out: Prim[] = [box(w, h, { fill: undefined }), ...doorFronts(w, frontH, 1, ctx)];
        if (plinth) out.push(...plinthPrims(w, h));
        out.push({ t: 'code', x: w / 2, y: frontH / 2, code: spec.code });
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
        return [
          box(w, h),
          seg(0, strip, w, strip),
          { t: 'rect', x: (w - hw) / 2, y: hy - 7, w: hw, h: 14, r: 7, line: 'outline', fill: 'paper' },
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
    case 'hood': {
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
      return woodBox(w, h, ctx);
    case 'toilet':
    case 'basin':
    case 'bathtub':
    case 'shower':
    case 'drain':
      return bathElevation(spec.kind, { w, d: h });
    default:
      return furnitureElevation(spec, { w, d: h }, ctx.handle);
  }
}
