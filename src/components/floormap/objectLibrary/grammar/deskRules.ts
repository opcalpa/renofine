/**
 * Hörnskrivbord (Carl 17 dec): a desk whose top is an L in its box, or an L with the inside corner cut at 45° (Snett).
 * Its outline, plan and 3D from the same outline, so every view draws the same desk. x from its left seen from the
 * front, y from its back, as the other furniture rules.
 */
import { CORNER_CUT_MM } from './builtinRules';
import type { DeskCorner, Prim } from './types';
import type { FurnitureSolid, TableBase } from './furnitureRules';
import { deskBrackets } from './fixingRules';

/** The smallest return and body, mm: below this the desk is drawn straight. */
const MIN_PART_MM = 200;

/** Whether the L fits its box: a body and a return each at least a hand, and room in front of the body. */
export const deskFits = (l: DeskCorner | undefined, w: number, d: number): l is DeskCorner =>
  !!l && l.bodyMM >= MIN_PART_MM && d - l.bodyMM >= MIN_PART_MM && w - l.bodyMM >= MIN_PART_MM;

/** The top seen from above, clockwise from its back left. */
export function deskOutline(l: DeskCorner, w: number, d: number): [number, number][] {
  const body = l.bodyMM;
  const arm = Math.min(body, w - MIN_PART_MM);
  const cut = l.look === 'diag' ? Math.min(CORNER_CUT_MM, d - body, w - arm) : 0;
  // Drawn for a return on the right, then mirrored for one on the left. Tvärs: no inside corner, the front goes
  // straight from the body's front end to the return's.
  const inner: [number, number][] = l.look === 'across' ? [] : cut > 0 ? [[w - arm, body + cut], [w - arm - cut, body]] : [[w - arm, body]];
  const right: [number, number][] = [[0, 0], [w, 0], [w, d], [w - arm, d], ...inner, [0, body]];
  return l.side === 'right' ? right : right.map(([x, y]) => [w - x, y] as [number, number]).reverse();
}

export function deskPlan(l: DeskCorner, w: number, d: number): Prim[] {
  return [{ t: 'poly', pts: deskOutline(l, w, d).flat(), closed: true, line: 'outline', fill: 'paper' }];
}

/** The top as one board, and a leg under each outer corner of the L; none in a built-in bookcase. */
export function deskSolids(l: DeskCorner, w: number, d: number, h: number, base: TableBase = 'legs'): FurnitureSolid[] {
  const top = Math.min(40, h * 0.06);
  const board: FurnitureSolid = { x: 0, y: 0, z: h - top, w, d, h: top, poly: deskOutline(l, w, d) };
  if (base === 'builtIn') return [board];
  const leg = Math.min(60, l.bodyMM * 0.1);
  const inset = Math.min(60, l.bodyMM * 0.08);
  const arm = Math.min(l.bodyMM, w - MIN_PART_MM);
  const post = (x: number, y: number): FurnitureSolid => ({ x: l.side === 'right' ? x : w - x - leg, y, z: 0, w: leg, d: leg, h: h - top });
  if (base === 'brackets' || base === 'bracketsTwo' || base === 'bracketsLeg') {
    // On both walls: along the back, and along the side wall under the return.
    const brackets = deskBrackets(w, l.bodyMM, h - top, { at: l.side, from: l.bodyMM, to: d, arm });
    // Två ben: one at each end of the front, beside where one sits, never in front of the knees.
    if (base === 'bracketsTwo') return [board, ...brackets, post(inset, l.bodyMM - inset - leg), post(w - arm + inset, d - inset - leg)];
    if (base === 'brackets') return [board, ...brackets];
    // Ett ben: in the L's inside corner; across the corner, in the middle of the straight front, in from its edge.
    if (l.look !== 'across') return [board, ...brackets, post(w - arm - leg, l.bodyMM - leg)];
    const [fx, fy] = [w - arm, d - l.bodyMM];
    const k = (inset + leg / 2) / Math.hypot(fx, fy);
    return [board, ...brackets, post(fx / 2 + fy * k - leg / 2, l.bodyMM + fy / 2 - fx * k - leg / 2)];
  }
  const at: [number, number][] = [
    [inset, inset],
    [inset, l.bodyMM - inset - leg],
    [w - inset - leg, inset],
    [w - inset - leg, d - inset - leg],
    [w - arm + inset, d - inset - leg],
  ];
  return [board, ...at.map(([x, y]) => post(x, y))];
}
