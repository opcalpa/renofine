/**
 * The shelf lines of a built-in bookcase (Carl 17 dec: "att man kan i platsbyggda hyllor markera flertalet eller enskilda
 * skivor och justera dom mot resten", "ja tack"): a line runs over the whole bookcase, so the boxes stay in line. In the
 * wall view a click on a shelf of the marked bookcase marks its line, Shift adds more, and the one grip moves them
 * together; the height can be typed. A column of its own (builtinParts.ts) keeps its own shelves. Pure.
 */
import type { FloorMapShape } from '../../types';
import { BOARD_MM } from '../../objectLibrary/grammar/builtinRules';
import { layoutOf } from '../../objectLibrary/grammar/furnitureRules';
import { getObjectDef } from './objectModel';
import { objectSize } from './objectSize';
import { builtinChoiceOf, MIN_BOX_MM, storedBuiltinOf } from './builtinParts';

const T = BOARD_MM;
/** How near a shelf the click must be to take its line, mm from the board's middle. */
export const LINE_REACH_MM = 30;

export interface BuiltinLines {
  lines: number[];
  from: number;
  to: number;
}

/** The bookcase's shelf lines now (each a board's underside, mm up), and where they may go. */
export function linesOf(shape: FloorMapShape): BuiltinLines | null {
  if (getObjectDef(shape)?.grammar?.kind !== 'builtin') return null;
  const size = objectSize(shape);
  if (!size?.height) return null;
  const l = layoutOf(builtinChoiceOf(shape), size.width, size.height);
  return { lines: l.lines, from: l.linesFrom, to: l.linesTo };
}

/** The line whose board is at `z` (mm up), or null. */
export function lineNear(shape: FloorMapShape, z: number, reach = LINE_REACH_MM): number | null {
  const of = linesOf(shape);
  if (!of) return null;
  let best: number | null = null;
  let dist = reach;
  of.lines.forEach((l, i) => {
    const d = Math.abs(l + T / 2 - z);
    if (d <= dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** How far the picked lines can move together, mm: every box beside them a box high at least. */
export function lineReach(of: BuiltinLines, picked: number[]): [number, number] {
  let lo = -Infinity;
  let hi = Infinity;
  const set = new Set(picked);
  for (const i of picked) {
    const l = of.lines[i];
    if (l === undefined) continue;
    if (!set.has(i - 1)) lo = Math.max(lo, (i === 0 ? of.from : of.lines[i - 1] + T) + MIN_BOX_MM - l);
    if (!set.has(i + 1)) hi = Math.min(hi, (i === of.lines.length - 1 ? of.to : of.lines[i + 1]) - MIN_BOX_MM - T - l);
  }
  return [Math.min(lo, 0), Math.max(hi, 0)];
}

/** The lines with the picked ones moved `dz` mm together (stopped a box from the rest). */
export function movedLines(of: BuiltinLines, picked: number[], dz: number): number[] {
  const [lo, hi] = lineReach(of, picked);
  const d = Math.max(lo, Math.min(hi, dz));
  return of.lines.map((l, i) => (picked.includes(i) ? Math.round(l + d) : l));
}

/** A shelf's height as said to people: the top of the board from the floor, mm. */
export const shelfTop = (line: number) => line + T;

/** The metadata for these lines on the bookcase. */
export function withLines(shape: FloorMapShape, lines: number[] | undefined): Record<string, unknown> {
  const choice = { ...storedBuiltinOf(shape) };
  if (lines) choice.lines = lines;
  else delete choice.lines;
  return { ...shape.metadata, builtin: choice };
}
