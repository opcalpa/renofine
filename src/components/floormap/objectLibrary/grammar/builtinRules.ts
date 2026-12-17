/**
 * A built-in bookcase against a wall (Platsbyggd bokhylla, Carl 16–17 dec): open boxes over an optional row of
 * cupboards, and openings round what it meets, read from the plan: a door it goes over, a TV, a desk ("flexibel i sig
 * själv, så att den gör en öppning automatiskt"). The width is cut into bands at the openings' sides; every stretch
 * of a band that is not an opening is boxes as near the chosen box as it allows. Plan, wall view and 3D from this.
 */
import { box, seg } from './prims';
import type { FurnitureSolid } from './furnitureRules';
import type { BuiltinHole, HoleKind, Prim } from './types';

export const BOARD_MM = 18;
export const BUILTIN_BOX_DEFAULT = { w: 400, h: 350 };
/** Narrower or lower than this, a stretch beside an opening is no box: the opening takes it. */
const SLIVER_MM = 120;

/** A box: its clear inside, mm from the left and from the floor. */
export interface Cell {
  x: number;
  w: number;
  z: number;
  h: number;
}

/** An opening as laid: its clear inside, widened to its band. */
export interface LaidHole {
  kind: HoleKind;
  x: number;
  w: number;
  z0: number;
  z1: number;
}

export interface BuiltinLayout {
  cells: Cell[];
  holes: LaidHole[];
  /** The cupboards under: their stretches (clear, between the boards), height, and whether they have doors. */
  base: { x: number; w: number }[];
  baseMM: number;
  baseDoors: boolean;
  /** The bands across the width, clear between their boards, each with its openings and its box columns. */
  bands: { x: number; w: number; holes: LaidHole[]; cols: number; segments: { z0: number; z1: number; rows: number }[] }[];
}

const T = BOARD_MM;

/** Openings that overlap across share a band; in it, those that overlap in height are one. */
function bandsOf(w: number, h: number, holes: BuiltinHole[]): { x: number; w: number; holes: { kind: HoleKind; z0: number; z1: number }[] }[] {
  const clamped = holes
    .map((o) => ({ ...o, x0: Math.max(T, Math.min(o.x0, o.x1)), x1: Math.min(w - T, Math.max(o.x0, o.x1)), z0: Math.max(0, Math.min(o.z0, o.z1)), z1: Math.min(h - T, Math.max(o.z0, o.z1)) }))
    .filter((o) => o.x1 - o.x0 > 40 && o.z1 - o.z0 > 40)
    .sort((a, b) => a.x0 - b.x0);
  const groups: { x0: number; x1: number; holes: { kind: HoleKind; z0: number; z1: number }[] }[] = [];
  for (const o of clamped) {
    const g = groups[groups.length - 1];
    // Too close to the last to leave a box between them (a board and a box): one band.
    if (g && o.x0 < g.x1 + 2 * T + SLIVER_MM) {
      g.x1 = Math.max(g.x1, o.x1);
      g.holes.push({ kind: o.kind, z0: o.z0, z1: o.z1 });
    } else groups.push({ x0: o.x0, x1: o.x1, holes: [{ kind: o.kind, z0: o.z0, z1: o.z1 }] });
  }
  // A sliver against the sides goes to the opening too.
  for (const g of groups) {
    if (g.x0 - T < T + SLIVER_MM) g.x0 = T;
    if (w - T - (g.x1 + T) < SLIVER_MM) g.x1 = w - T;
  }
  const out: { x: number; w: number; holes: { kind: HoleKind; z0: number; z1: number }[] }[] = [];
  let at = T;
  for (const g of groups) {
    if (g.x0 - T - at > 1) out.push({ x: at, w: g.x0 - T - at, holes: [] });
    // In height: overlapping (or nearly) openings are one, the kind of the one asked for first.
    const merged: { kind: HoleKind; z0: number; z1: number }[] = [];
    for (const o of g.holes.sort((a, b) => a.z0 - b.z0)) {
      const m = merged[merged.length - 1];
      if (m && o.z0 < m.z1 + 2 * T + SLIVER_MM) m.z1 = Math.max(m.z1, o.z1);
      else merged.push({ ...o });
    }
    for (const m of merged) {
      if (m.z0 < T + SLIVER_MM) m.z0 = 0;
      if (h - T - (m.z1 + T) < SLIVER_MM) m.z1 = h - T;
    }
    out.push({ x: g.x0, w: g.x1 - g.x0, holes: merged });
    at = g.x1 + T;
  }
  if (w - T - at > 1) out.push({ x: at, w: w - T - at, holes: [] });
  return out;
}

/** The boxes as near the chosen box as the size allows, round the openings: the count follows the size. */
export function builtinLayout(w: number, h: number, boxMM = BUILTIN_BOX_DEFAULT, baseMM = 0, baseDoors = true, holes: BuiltinHole[] = []): BuiltinLayout {
  const base = Math.max(0, Math.min(baseMM, h - 200));
  const cells: Cell[] = [];
  const laid: LaidHole[] = [];
  const baseRuns: { x: number; w: number }[] = [];
  const bands = bandsOf(w, h, holes).map((b) => {
    const toFloor = b.holes.some((o) => o.z0 <= 0);
    const bottom = toFloor || !base ? 0 : base;
    if (base && !toFloor) baseRuns.push({ x: b.x, w: b.w });
    const cols = Math.max(1, Math.round((b.w + T) / (boxMM.w + T)));
    const cw = (b.w - (cols - 1) * T) / cols;
    // The stretches of the band that are boxes: between the floor (or the base), the openings and the top.
    const segments: { z0: number; z1: number; rows: number }[] = [];
    let z = bottom + T;
    for (const o of b.holes) {
      // Too low a stretch under it for a box (over the base, over the last opening): the opening takes it.
      const z0 = o.z0 - T - z < SLIVER_MM ? Math.min(o.z0, z) : o.z0;
      if (z0 - T - z > 1) segments.push({ z0: z, z1: z0 - T, rows: 0 });
      laid.push({ kind: o.kind, x: b.x, w: b.w, z0, z1: o.z1 });
      z = o.z1 + T;
    }
    if (h - T - z > 1) segments.push({ z0: z, z1: h - T, rows: 0 });
    for (const s of segments) {
      const rows = Math.max(1, Math.round((s.z1 - s.z0 + T) / (boxMM.h + T)));
      s.rows = rows;
      const rh = (s.z1 - s.z0 - (rows - 1) * T) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: b.x + c * (cw + T), w: cw, z: s.z0 + r * (rh + T), h: rh });
    }
    return { x: b.x, w: b.w, holes: laid.filter((o) => o.x === b.x), cols, segments };
  });
  return { cells, holes: laid, base: baseRuns, baseMM: base, baseDoors, bands };
}

export function builtinPlan(w: number, d: number, layout: BuiltinLayout): Prim[] {
  const out: Prim[] = [box(w, d)];
  for (const b of layout.bands.slice(1)) out.push(seg(b.x - T / 2, 0, b.x - T / 2, d));
  return out;
}

export function builtinElevation(w: number, h: number, layout: BuiltinLayout): Prim[] {
  const y = (z: number) => h - z;
  const passes = layout.holes.filter((o) => o.kind === 'pass');
  // The body in tone; where a passage goes through it, the wall and its door show.
  const out: Prim[] = passes.length ? [{ t: 'rect', x: 0, y: 0, w, h, line: 'outline' }] : [box(w, h)];
  if (passes.length) {
    let from = 0;
    for (const p of [...passes].sort((a, b) => a.x - b.x)) {
      if (p.x - T - from > 0) out.push({ t: 'rect', x: from, y: 0, w: p.x - T - from + T, h, line: 'hair', fill: 'tone' });
      out.push({ t: 'rect', x: p.x - T, y: 0, w: p.w + 2 * T, h: y(p.z1), line: 'hair', fill: 'tone' });
      from = p.x + p.w;
    }
    if (w - from > 0) out.push({ t: 'rect', x: from, y: 0, w: w - from, h, line: 'hair', fill: 'tone' });
  }
  for (const r of layout.base) {
    if (layout.baseDoors) {
      const doors = Math.max(1, Math.round(r.w / 500));
      out.push({ t: 'rect', x: r.x, y: y(layout.baseMM), w: r.w, h: layout.baseMM, line: 'outline', fill: 'tone' });
      for (let i = 1; i < doors; i++) out.push(seg(r.x + (r.w * i) / doors, y(layout.baseMM), r.x + (r.w * i) / doors, h));
    } else {
      out.push({ t: 'rect', x: r.x, y: y(layout.baseMM - T), w: r.w, h: layout.baseMM - 2 * T, line: 'hair', fill: 'paper' });
      out.push(seg(r.x, y(layout.baseMM / 2), r.x + r.w, y(layout.baseMM / 2)));
    }
  }
  for (const c of layout.cells) out.push({ t: 'rect', x: c.x, y: y(c.z + c.h), w: c.w, h: c.h, line: 'hair', fill: 'paper' });
  for (const o of layout.holes) out.push({ t: 'rect', x: o.x, y: y(o.z1), w: o.w, h: o.z1 - o.z0, line: 'hair', ...(o.kind === 'pass' ? {} : { fill: 'paper' as const }) });
  return out;
}

/** The boards: two sides, the top, the back, the bands' boards and dividers; the base a closed body. Books go in the boxes. */
export function builtinSolids(w: number, d: number, h: number, layout: BuiltinLayout): FurnitureSolid[] {
  const block = (x: number, yy: number, z: number, bw: number, bd: number, bh: number): FurnitureSolid => ({ x, y: yy, z, w: bw, d: bd, h: bh });
  const out: FurnitureSolid[] = [block(0, 0, 0, T, d, h), block(w - T, 0, 0, T, d, h), block(T, 0, h - T, w - 2 * T, d, T)];
  // The back, open where a passage or a thing on the wall is: the wall shows there.
  const open = layout.holes.filter((o) => o.kind === 'pass' || o.kind === 'tv' || o.kind === 'thing');
  for (const b of layout.bands) {
    const gaps = open.filter((o) => o.x === b.x).sort((a, c) => a.z0 - c.z0);
    let z = 0;
    for (const g of gaps) {
      if (g.z0 - z > 1) out.push(block(b.x, 0, z, b.w, T, g.z0 - z));
      z = g.z1;
    }
    if (h - T - z > 1) out.push(block(b.x, 0, z, b.w, T, h - T - z));
  }
  layout.bands.forEach((b, i) => {
    // The board between this band and the one before: the side of an opening, or a divider, floor to top.
    if (i > 0) out.push(block(b.x - T, 0, 0, T, d, h - T));
    const toFloor = b.holes.some((o) => o.z0 <= 0);
    if (layout.baseMM > 0 && !toFloor) {
      if (layout.baseDoors) out.push(block(b.x, 0, 0, b.w, d, layout.baseMM));
      else out.push(block(b.x, 0, 0, b.w, d, T), block(b.x, 0, layout.baseMM / 2 - T / 2, b.w, d, T));
    }
    const cw = (b.w - (b.cols - 1) * T) / b.cols;
    for (const s of b.segments) {
      // The board under the stretch (the floor's, the base's top, or an opening's ceiling) and between its rows.
      out.push(block(b.x, 0, s.z0 - T, b.w, d, T));
      const rh = (s.z1 - s.z0 - (s.rows - 1) * T) / s.rows;
      for (let r = 1; r < s.rows; r++) out.push(block(b.x, 0, s.z0 + r * (rh + T) - T, b.w, d, T));
      for (let c = 1; c < b.cols; c++) out.push(block(b.x + c * (cw + T) - T, 0, s.z0, T, d, s.z1 - s.z0));
    }
    // An opening up in the band stands on a board of its own.
    for (const o of b.holes) if (o.z0 > T && !b.segments.some((s) => Math.abs(s.z1 - (o.z0 - T)) < 1)) out.push(block(b.x, 0, o.z0 - T, b.w, d, T));
  });
  return out;
}
