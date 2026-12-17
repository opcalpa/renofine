/**
 * Fäste (Carl 17 dec: "alternativ för väggställda hyllplan och skrivbord att sätta dom med konsoler istället mot vägg"):
 * how a shelf or a desk is held up by its wall. A shelf: Dolda konsoler (none seen, as before), Synliga konsoler (an
 * angle under it, two or more along it), Skena (upright rails on the wall, a bracket hung in each; shelves one above
 * the other on the same rails share them). A desk: Konsoler (no legs), Konsoler och ett ben (one leg at the front).
 * The brackets follow the board's depth and the rails its place, so dragging the shelf or the desk moves them along.
 * Object-local mm as the other furniture rules: x along the width, y from the back (the wall), z up from its bottom.
 */
import type { Prim } from './types';
import type { FurnitureSolid } from './furnitureRules';

export const SHELF_FIXINGS = ['hidden', 'brackets', 'rail'] as const;
export type ShelfFixing = (typeof SHELF_FIXINGS)[number];

/** A rail's depth off the wall, mm: a shelf on rails stands this far out, its board in front of them. */
export const RAIL_GAP_MM = 15;
/** How far the rails reach past the lowest and the highest shelf on them, mm. */
export const RAIL_PAST_MM = 100;

/** Where the shared rails reach, from a shelf on them: up past its top, down past its bottom, mm. 0 up: another draws them. */
export interface RailSpan {
  up: number;
  down: number;
}

const PLATE = 25;
const ANGLE = 4;

/** The brackets' places along the width, their left edges: in from each end, one more every 900 mm. */
export function bracketXs(w: number): number[] {
  const inset = Math.min(150, w * 0.15);
  const n = Math.max(2, Math.ceil((w - 2 * inset) / 900) + 1);
  if (w < 2 * inset + PLATE) return [(w - PLATE) / 2];
  return Array.from({ length: n }, (_, i) => inset + ((w - 2 * inset - PLATE) * i) / (n - 1));
}

/** How far an angle reaches down the wall, mm: the same in every view, whatever the depth. */
const ARM_DOWN_MM = 160;

/** A shelf: its board and what holds it. On rails the board stands RAIL_GAP_MM off the wall, the rails behind it (y < 0). */
export function shelfFixingSolids(fixing: ShelfFixing, w: number, d: number, h: number, rail?: RailSpan): FurnitureSolid[] {
  const board: FurnitureSolid = { x: 0, y: 0, z: 0, w, d, h };
  if (fixing === 'hidden') return [board];
  const xs = bracketXs(w);
  const reach = d * 0.85;
  if (fixing === 'brackets') {
    const down = ARM_DOWN_MM;
    return [board, ...xs.flatMap((x) => [{ x, y: 0, z: -down, w: PLATE, d: ANGLE, h: down }, { x, y: 0, z: -ANGLE, w: PLATE, d: reach, h: ANGLE }])];
  }
  const span = rail ?? { up: RAIL_PAST_MM, down: RAIL_PAST_MM };
  return [
    board,
    ...xs.flatMap((x) => [
      ...(span.up > 0 ? [{ x, y: -RAIL_GAP_MM, z: -span.down, w: PLATE, d: RAIL_GAP_MM, h: span.down + h + span.up }] : []),
      { x: x + 5, y: 0, z: -30, w: PLATE - 10, d: reach, h: 30 },
    ]),
  ];
}

/** The same seen from the front (the wall view): y down from the board's top, the board h thick. */
export function shelfFixingElevation(fixing: ShelfFixing, w: number, h: number, rail?: RailSpan): Prim[] {
  const board: Prim = { t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: 'paper' };
  if (fixing === 'hidden') return [board];
  const xs = bracketXs(w);
  if (fixing === 'brackets') {
    const down = ARM_DOWN_MM;
    return [board, ...xs.map((x): Prim => ({ t: 'rect', x, y: h, w: PLATE, h: down, line: 'hair' }))];
  }
  const span = rail ?? { up: RAIL_PAST_MM, down: RAIL_PAST_MM };
  return [
    ...(span.up > 0 ? xs.map((x): Prim => ({ t: 'rect', x, y: -span.up, w: PLATE, h: span.up + h + span.down, line: 'hair' })) : []),
    board,
    ...xs.map((x): Prim => ({ t: 'rect', x: x + 5, y: h, w: PLATE - 10, h: 30, line: 'hair' })),
  ];
}

/**
 * A desk's brackets under its top, along its back (and along the side wall of a corner desk's return, `side`): each an
 * angle down the wall and out under the top. `body` how deep the top is there.
 */
export function deskBrackets(w: number, body: number, topZ: number, side?: { at: 'left' | 'right'; from: number; to: number; arm: number }): FurnitureSolid[] {
  const down = ARM_DOWN_MM;
  const reach = body * 0.8;
  const along = bracketXs(w).flatMap((x) => [
    { x, y: 0, z: topZ - down, w: PLATE, d: ANGLE, h: down },
    { x, y: 0, z: topZ - ANGLE, w: PLATE, d: reach, h: ANGLE },
  ]);
  if (!side) return along;
  // Along the side wall under the return: its outer edge on that wall, the brackets reaching in.
  const out = side.arm * 0.8;
  const across = bracketXs(side.to - side.from).flatMap((y0) => {
    const y = side.from + y0;
    return side.at === 'right'
      ? [{ x: w - ANGLE, y, z: topZ - down, w: ANGLE, d: PLATE, h: down }, { x: w - out, y, z: topZ - ANGLE, w: out, d: PLATE, h: ANGLE }]
      : [{ x: 0, y, z: topZ - down, w: ANGLE, d: PLATE, h: down }, { x: 0, y, z: topZ - ANGLE, w: out, d: PLATE, h: ANGLE }];
  });
  return [...along, ...across];
}

/** The desk's brackets seen from the front: plates under the top at the back. */
export function deskBracketElevation(w: number, top: number): Prim[] {
  return bracketXs(w).map((x): Prim => ({ t: 'rect', x, y: top, w: PLATE, h: ARM_DOWN_MM, line: 'hair' }));
}
