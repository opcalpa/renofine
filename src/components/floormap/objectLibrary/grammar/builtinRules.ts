/**
 * A built-in bookcase against a wall (Platsbyggd bokhylla, Carl 16–17 dec): open boxes over an optional row of
 * cupboards, and openings round what it meets, read from the plan: a door it goes over, a TV, a desk ("flexibel i sig
 * själv, så att den gör en öppning automatiskt"). The width is cut into bands at the openings' sides; every stretch
 * of a band that is not an opening is boxes as near the chosen box as it allows. Plan, wall view and 3D from this.
 */
import { box, seg } from './prims';
import type { FurnitureSolid } from './furnitureRules';
import type { BuiltinChoice, BuiltinColumn, BuiltinHole, HoleKind, Prim } from './types';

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

/** A column of a band: its clear inside, and whether it has a size of its own (and which). */
export interface Column {
  x: number;
  w: number;
  own?: BuiltinColumn;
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
  bands: { x: number; w: number; holes: LaidHole[]; columns: Column[]; segments: { z0: number; z1: number }[] }[];
  /** The box height it aims at, mm. */
  boxH: number;
  /** The bookcase's rows from floor to top, as its lines lay them: compartments and boards are both built from these. */
  grid: { z: number; h: number }[];
  /** The shelf lines over the whole bookcase: each board's underside, mm up, bottom to top. */
  lines: number[];
  /** Where the lines live: over the base (or the floor) to under the top board, mm. */
  linesFrom: number;
  linesTo: number;
  /** The end with no side board: there it opens into the piece round the corner (BuiltinChoice.corner, role onto). */
  openSide?: 'left' | 'right';
  /** Snett hörn: its box at the corner end has a 45° front reaching `reach` along the next wall (role into). */
  diag?: { side: 'left' | 'right'; depth: number; reach: number };
}

/** How far a Snett corner's 45° front goes in from the square corner, mm, each way (Carl 17 dec: "ok om det tar extra yta"). */
export const CORNER_CUT_MM = 400;

/**
 * The corner's part in a piece (Carl 17 dec, öppet hörn): the piece going into the corner gets a column of its own there,
 * its front board in line with the other piece's front; the other piece has no side at the corner, so the two boxes
 * are one L. Dolt hörn: each piece whole, as before.
 */
export function cornerOf(spec: BuiltinChoice, w: number): { cols: BuiltinColumn[]; holes: BuiltinHole[]; openSide?: 'left' | 'right'; diag?: BuiltinLayout['diag'] } {
  const own = spec.cols ?? [];
  const holes = spec.holes ?? [];
  const c = spec.corner;
  if (!c || c.look === 'blind' || !(c.mm > 2 * T + 60) || c.mm > w - 2 * T) return { cols: own, holes };
  if (c.look === 'diag') {
    // Snett: the second piece stands whole a cut further along; this one's box at the corner is the corner part.
    const S = c.mm + CORNER_CUT_MM;
    if (c.role === 'onto' || S > w - 2 * T - SLIVER_MM) return { cols: own, holes };
    const col = c.side === 'left' ? { x0: T, x1: S - T } : { x0: w - S + T, x1: w - T };
    const clear = own.filter((o) => !(o.x1 > col.x0 - T && o.x0 < col.x1 + T));
    return { cols: [...clear, col], holes, diag: { side: c.side, depth: c.mm, reach: S } };
  }
  if (c.role === 'onto') {
    // An opening that starts in the corner's reach (a desk round the corner) goes on into it: no sliver of boxes there.
    const reach = c.mm + SLIVER_MM;
    const open = holes.map((o) => (c.side === 'left' && o.x0 < reach ? { ...o, x0: 0 } : c.side === 'right' && o.x1 > w - reach ? { ...o, x1: w } : o));
    return { cols: own, holes: open, openSide: c.side };
  }
  const col = c.side === 'left' ? { x0: T, x1: c.mm - T } : { x0: w - c.mm + T, x1: w - T };
  if (own.some((o) => o.x1 > col.x0 - T && o.x0 < col.x1 + T)) return { cols: own, holes };
  return { cols: [...own, col], holes };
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

/** `n` boxes of what is near `aim` in `span` with boards between them, each `size` across. */
const split = (span: number, aim: number) => {
  const n = Math.max(1, Math.round((span + T) / (aim + T)));
  return { n, size: (span - (n - 1) * T) / n };
};

/** A band's columns: those with a size of their own where they are, the stretches between them shared by the box. */
function columnsOf(b: { x: number; w: number }, own: BuiltinColumn[], aim: number): Column[] {
  const lo = b.x;
  const hi = b.x + b.w;
  // Its own columns inside the band, a box wide at least from its ends and from each other, or they snap to them.
  const kept: BuiltinColumn[] = [];
  for (const c of [...own].sort((p, q) => p.x0 - q.x0)) {
    let x0 = Math.max(lo, c.x0);
    let x1 = Math.min(hi, c.x1);
    if (x1 - x0 < SLIVER_MM) continue;
    const last = kept[kept.length - 1];
    if (last && x0 < last.x1 + T) continue;
    if (x0 - lo < SLIVER_MM + T) x0 = lo;
    if (hi - x1 < SLIVER_MM + T) x1 = hi;
    if (last && x0 - last.x1 < SLIVER_MM + T) x0 = last.x1 + T;
    kept.push({ ...c, x0, x1 });
  }
  const out: Column[] = [];
  let at = lo;
  const fill = (to: number) => {
    if (to - at < 1) return;
    const { n, size } = split(to - at, aim);
    for (let i = 0; i < n; i++) out.push({ x: at + i * (size + T), w: size });
  };
  for (const c of kept) {
    fill(c.x0 - (c.x0 > lo ? T : 0));
    out.push({ x: c.x0, w: c.x1 - c.x0, own: c });
    at = c.x1 + T;
  }
  fill(hi);
  return out;
}

/**
 * The rows of the whole bookcase (Carl 17 dec: "platsbyggda hyllor borde alignas i alla lägen horisontellt"): one set of
 * shelf lines from the bottom to the top, as a carpenter builds it, so a column beside a desk and the boxes over the
 * desk line up. Each `{ z, h }` is a box's clear inside.
 */
function gridOf(bottom: number, top: number, aim: number, lines?: number[]): { z: number; h: number }[] {
  // Lines moved by hand: each a box high from the last, inside the bookcase.
  const kept: number[] = [];
  for (const l of [...(lines ?? [])].sort((p, q) => p - q)) {
    const from = kept.length ? kept[kept.length - 1] + T : bottom;
    if (l - from >= SLIVER_MM && top - (l + T) >= SLIVER_MM) kept.push(l);
  }
  if (kept.length) {
    const rows: { z: number; h: number }[] = [];
    let z = bottom;
    for (const l of kept) {
      rows.push({ z, h: l - z });
      z = l + T;
    }
    rows.push({ z, h: top - z });
    return rows;
  }
  const { n, size } = split(top - bottom, aim);
  return Array.from({ length: n }, (_, r) => ({ z: bottom + r * (size + T), h: size }));
}

/** A column's rows in a stretch: its own shelves where they fall in it (a box high apart), else the bookcase's lines. */
function rowsOf(s: { z0: number; z1: number }, own: number[] | undefined, aim: number, grid: { z: number; h: number }[]): { z: number; h: number }[] {
  const tops = (own ?? []).filter((z) => z - s.z0 >= SLIVER_MM && s.z1 - (z + T) >= SLIVER_MM).sort((p, q) => p - q);
  const kept: number[] = [];
  for (const z of tops) if (!kept.length || z - (kept[kept.length - 1] + T) >= SLIVER_MM) kept.push(z);
  if (!own?.length) {
    const lined = grid.filter((r) => r.z >= s.z0 - 1 && r.z + r.h <= s.z1 + 1);
    // The stretch is whole rows of the lines: it takes them; otherwise (between other openings) its own.
    if (lined.length && Math.abs(lined[0].z - s.z0) < 1 && Math.abs(lined[lined.length - 1].z + lined[lined.length - 1].h - s.z1) < 1) return lined;
    const { n, size } = split(s.z1 - s.z0, aim);
    return Array.from({ length: n }, (_, r) => ({ z: s.z0 + r * (size + T), h: size }));
  }
  const out: { z: number; h: number }[] = [];
  let z = s.z0;
  for (const top of kept) {
    out.push({ z, h: top - z });
    z = top + T;
  }
  out.push({ z, h: s.z1 - z });
  return out;
}

/** The boxes as near the chosen box as the size allows, round the openings: the count follows the size. */
export function builtinLayout(w: number, h: number, boxMM = BUILTIN_BOX_DEFAULT, baseMM = 0, baseDoors = true, holes: BuiltinHole[] = [], own: BuiltinColumn[] = [], lines?: number[]): BuiltinLayout {
  const base = Math.max(0, Math.min(baseMM, h - 200));
  const cells: Cell[] = [];
  const laid: LaidHole[] = [];
  const baseRuns: { x: number; w: number }[] = [];
  // One set of shelf lines for the whole bookcase: from over the base (or the floor) to the top.
  const linesFrom = (base ? base : 0) + T;
  const grid = gridOf(linesFrom, h - T, boxMM.h, lines);
  // An opening's top goes up to the next line, its bottom down to one: the boxes over and under it keep the lines.
  const onLines = (o: { kind: HoleKind; z0: number; z1: number }) => {
    const up = grid.find((r) => r.z + r.h >= o.z1 - 1);
    const down = [...grid].reverse().find((r) => r.z <= o.z0 + 1);
    return { ...o, z1: up ? up.z + up.h : o.z1, z0: o.z0 <= 0 || !down ? o.z0 : down.z };
  };
  const bands = bandsOf(w, h, holes).map((b0) => {
    const b = { ...b0, holes: b0.holes.map(onLines) };
    const toFloor = b.holes.some((o) => o.z0 <= 0);
    const bottom = toFloor || !base ? 0 : base;
    if (base && !toFloor) baseRuns.push({ x: b.x, w: b.w });
    const columns = columnsOf(b, own, boxMM.w);
    // The stretches of the band that are boxes: between the floor (or the base), the openings and the top.
    const segments: { z0: number; z1: number }[] = [];
    let z = bottom + T;
    for (const o of b.holes) {
      // Too low a stretch under it for a box (over the base, over the last opening): the opening takes it.
      const z0 = o.z0 - T - z < SLIVER_MM ? Math.min(o.z0, z) : o.z0;
      if (z0 - T - z > 1) segments.push({ z0: z, z1: z0 - T });
      laid.push({ kind: o.kind, x: b.x, w: b.w, z0, z1: o.z1 });
      z = o.z1 + T;
    }
    if (h - T - z > 1) segments.push({ z0: z, z1: h - T });
    for (const s of segments) for (const c of columns) for (const r of rowsOf(s, c.own?.shelves, boxMM.h, grid)) cells.push({ x: c.x, w: c.w, z: r.z, h: r.h });
    return { x: b.x, w: b.w, holes: laid.filter((o) => o.x === b.x), columns, segments };
  });
  return { cells, holes: laid, base: baseRuns, baseMM: base, baseDoors, bands, boxH: boxMM.h, grid, lines: grid.slice(0, -1).map((r) => r.z + r.h), linesFrom, linesTo: h - T };
}

/** The box at a point of the bookcase (mm from its left end and floor), and its column; null in an opening or a board. */
export function cellAt(layout: BuiltinLayout, x: number, z: number): { cell: Cell; column: Column } | null {
  const cell = layout.cells.find((c) => x >= c.x - T / 2 && x <= c.x + c.w + T / 2 && z >= c.z - T / 2 && z <= c.z + c.h + T / 2);
  if (!cell) return null;
  const column = layout.bands.flatMap((b) => b.columns).find((c) => Math.abs(c.x - cell.x) < 0.5);
  return column ? { cell, column } : null;
}

export function builtinPlan(w: number, d: number, layout: BuiltinLayout): Prim[] {
  const out: Prim[] = [box(w, d)];
  const g = layout.diag;
  if (g) {
    // Snett hörn: the corner part out to its 45° front, and its divider.
    const mx = (x: number) => (g.side === 'left' ? x : w - x);
    out.push({ t: 'poly', pts: [mx(g.reach), d, mx(g.depth), g.reach, mx(0), g.reach, mx(0), d], line: 'outline', fill: 'tone' });
    out.push(seg(mx(g.reach - T / 2), 0, mx(g.reach - T / 2), d));
  }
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
  const solids = withDiag(closedSolids(w, d, h, layout), w, d, h, layout);
  if (!layout.openSide) return solids;
  // Open at the corner: no side there, and what met it (top, back, shelves, base) runs on to the end.
  const left = layout.openSide === 'left';
  return solids
    .filter((s) => !(Math.abs(s.w - T) < 0.5 && Math.abs(s.x - (left ? 0 : w - T)) < 0.5 && s.h >= h - 1))
    .map((s) => (left && Math.abs(s.x - T) < 0.5 ? { ...s, x: 0, w: s.w + T } : !left && Math.abs(s.x + s.w - (w - T)) < 0.5 ? { ...s, w: s.w + T } : s));
}

/**
 * Snett hörn: every board across the corner box, front to back (the shelves, the top, the base), goes on past the
 * front to the 45° line, and the side at the corner runs back along the next wall to meet the second piece.
 */
function withDiag(solids: FurnitureSolid[], w: number, d: number, h: number, layout: BuiltinLayout): FurnitureSolid[] {
  const g = layout.diag;
  if (!g) return solids;
  const S = g.reach;
  const left = g.side === 'left';
  const [a, b] = left ? [T, S - T] : [w - S + T, w - T];
  const mx = (x: number) => (left ? x : w - x);
  const quad: [number, number][] = [
    [mx(S), d],
    [mx(T), d],
    [mx(T), S],
    [mx(g.depth), S],
  ];
  const xs = quad.map((p) => p[0]);
  const out: FurnitureSolid[] = [];
  for (const s of solids) {
    const side = Math.abs(s.w - T) < 0.5 && Math.abs(s.x - (left ? 0 : w - T)) < 0.5 && s.h >= h - 1;
    if (side) {
      out.push({ ...s, d: S });
      continue;
    }
    out.push(s);
    const across = s.x <= a + 0.5 && s.x + s.w >= b - 0.5 && Math.abs(s.y + s.d - d) < 0.5 && s.d > T + 1;
    if (across && !s.color) out.push({ x: Math.min(...xs), y: d, z: s.z, w: Math.max(...xs) - Math.min(...xs), d: S - d, h: s.h, poly: quad });
  }
  return out;
}

function closedSolids(w: number, d: number, h: number, layout: BuiltinLayout): FurnitureSolid[] {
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
    for (const s of b.segments) {
      // The board under the stretch (the floor's, the base's top, or an opening's ceiling), the dividers, each column's shelves.
      out.push(block(b.x, 0, s.z0 - T, b.w, d, T));
      b.columns.forEach((c, ci) => {
        if (ci > 0) out.push(block(c.x - T, 0, s.z0, T, d, s.z1 - s.z0));
        // The same rows the compartments were laid with: a moved line moves its board (the boards used to stay evenly spread).
        for (const r of rowsOf(s, c.own?.shelves, layout.boxH, layout.grid).slice(1)) out.push(block(c.x, 0, r.z - T, c.w, d, T));
      });
    }
    // An opening up in the band stands on a board of its own.
    for (const o of b.holes) if (o.z0 > T && !b.segments.some((s) => Math.abs(s.z1 - (o.z0 - T)) < 1)) out.push(block(b.x, 0, o.z0 - T, b.w, d, T));
  });
  return out;
}
