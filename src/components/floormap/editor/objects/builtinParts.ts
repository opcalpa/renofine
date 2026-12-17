/**
 * One box of a built-in bookcase, gone into (Carl 17 dec: "justera ALLA eller enstaka plan dimensioner"): its column's
 * sides and its own shelves move, and the column keeps that size when the bookcase is laid again round a new opening
 * (a column of its own, BuiltinChoice.cols). Pure: the wall view's grips and the tests use it.
 */
import type { FloorMapShape } from '../../types';
import type { BuiltinChoice, BuiltinColumn } from '../../objectLibrary/grammar/types';
import { BOARD_MM, cellAt, type BuiltinLayout, type Cell, type Column } from '../../objectLibrary/grammar/builtinRules';
import { layoutOf } from '../../objectLibrary/grammar/furnitureRules';
import { getObjectDef, objectGrammarContext } from './objectModel';
import { objectSize } from './objectSize';

const T = BOARD_MM;
/** Narrower or lower than this, a box is no box: an edge stops there. */
export const MIN_BOX_MM = 120;

export interface BuiltinPart {
  layout: BuiltinLayout;
  cell: Cell;
  column: Column;
  /** The stretch of boxes the box is in (between floor or base, openings and top). */
  stretch: { z0: number; z1: number };
  /** How far each edge can go, mm: the next board on that side, a box away. Null: the edge does not move (an end, an opening). */
  reach: { left: [number, number] | null; right: [number, number] | null; bottom: [number, number] | null; top: [number, number] | null };
}

/** Its choices as stored (`metadata.builtin`), to write back: without the corner, which is `metadata.corner`. */
export const storedBuiltinOf = (shape: FloorMapShape): BuiltinChoice => objectGrammarContext(shape).builtin ?? {};

/** Its choices with how it meets the piece round a corner: what it is laid from in every view. */
export const builtinChoiceOf = (shape: FloorMapShape): BuiltinChoice => {
  const ctx = objectGrammarContext(shape);
  return { ...(ctx.builtin ?? {}), ...(ctx.corner ? { corner: ctx.corner } : {}) };
};

/** The box at a point of a built-in bookcase and how far its edges go; null when it is none or the point is in no box. */
export function builtinPartAt(shape: FloorMapShape, x: number, z: number): BuiltinPart | null {
  if (getObjectDef(shape)?.grammar?.kind !== 'builtin') return null;
  const size = objectSize(shape);
  if (!size?.height) return null;
  const layout = layoutOf(builtinChoiceOf(shape), size.width, size.height);
  const hit = cellAt(layout, x, z);
  if (!hit) return null;
  const band = layout.bands.find((b) => b.columns.includes(hit.column))!;
  const stretch = band.segments.find((s) => hit.cell.z >= s.z0 - 0.5 && hit.cell.z + hit.cell.h <= s.z1 + 0.5)!;
  const ci = band.columns.indexOf(hit.column);
  const prev = band.columns[ci - 1];
  const next = band.columns[ci + 1];
  const rows = layout.cells.filter((c) => Math.abs(c.x - hit.column.x) < 0.5 && c.z >= stretch.z0 - 0.5 && c.z + c.h <= stretch.z1 + 0.5).sort((a, b) => a.z - b.z);
  const ri = rows.indexOf(hit.cell);
  const below = rows[ri - 1];
  const above = rows[ri + 1];
  const { x: cx, w: cw } = hit.column;
  return {
    layout,
    cell: hit.cell,
    column: hit.column,
    stretch,
    reach: {
      left: prev ? [prev.x + MIN_BOX_MM + T, cx + cw - MIN_BOX_MM] : null,
      right: next ? [cx + MIN_BOX_MM, next.x + next.w - MIN_BOX_MM - T] : null,
      bottom: below ? [below.z + MIN_BOX_MM + T, hit.cell.z + hit.cell.h - MIN_BOX_MM] : null,
      top: above ? [hit.cell.z + MIN_BOX_MM, above.z + above.h - MIN_BOX_MM - T] : null,
    },
  };
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, v));

/** The columns of their own after an edge of the box is moved to `mm` (a side: the board's inner face; a shelf: its face). */
export function movedEdge(shape: FloorMapShape, part: BuiltinPart, edge: 'left' | 'right' | 'bottom' | 'top', mm: number): BuiltinColumn[] | null {
  const range = part.reach[edge];
  if (!range) return null;
  const at = Math.round(clamp(mm, range));
  const own = builtinChoiceOf(shape).cols ?? [];
  const { column, layout } = part;
  const mine: BuiltinColumn = { x0: column.x, x1: column.x + column.w, ...(column.own?.shelves ? { shelves: column.own.shelves } : {}) };
  const others = own.filter((c) => c !== column.own && !(c.x0 < mine.x1 && c.x1 > mine.x0));
  if (edge === 'left' || edge === 'right') {
    const next = edge === 'left' ? { ...mine, x0: at } : { ...mine, x1: at };
    // A neighbour of its own gives way to it.
    const out = others.map((c) => (edge === 'left' && c.x1 > next.x0 - T && c.x0 < next.x0 ? { ...c, x1: next.x0 - T } : edge === 'right' && c.x0 < next.x1 + T && c.x1 > next.x1 ? { ...c, x0: next.x1 + T } : c));
    return [...out, next];
  }
  // A shelf: every shelf of the column where it is now (each stretch's), this one moved.
  const tops = layout.cells
    .filter((c) => Math.abs(c.x - column.x) < 0.5)
    .sort((a, b) => a.z - b.z)
    .flatMap((c, i, all) => (all[i + 1] && Math.abs(all[i + 1].z - (c.z + c.h + T)) < 0.5 ? [c.z + c.h] : []));
  const cell = part.cell;
  const was = edge === 'top' ? cell.z + cell.h : cell.z - T;
  const now = edge === 'top' ? at : at - T;
  const shelves = tops.map((z) => (Math.abs(z - was) < 0.5 ? now : Math.round(z)));
  return [...others, { ...mine, shelves }];
}
