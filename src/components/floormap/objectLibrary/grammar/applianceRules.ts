/**
 * Fridges, freezers and the microwave as Jossi draws them (Kitchen AA, 2025-08):
 *
 * - a cold appliance is a TYPE in a standard make, never a typed height
 *   (Carl 2026-10-13): half 850 under the worktop, full 1 850 with a top
 *   cabinet over it or 2 000 to the ceiling line, a fridge-freezer as two doors;
 * - integrated, it wears the kitchen's fronts (doors, handles, plinth) and is
 *   600 deep like the cabinets; free-standing, it is its own white box, 650
 *   deep, standing 50 proud of the run;
 * - the door's hinge is recorded (so it is not mounted the wrong way): the
 *   handle sits on the other side in the wall view, and a full-height door
 *   swings dashed in plan, the way the sheet draws RF and F.
 *
 * Origin top-left of the object's box, mm: in plan y = 0 is the wall, in the
 * wall view y = 0 is the top.
 */

import { box, handlePrim, seg } from './prims';
import type { GrammarSpec, HandleStyle, Hinge, ObjectCode, Prim } from './types';

const COLD: ReadonlySet<ObjectCode> = new Set(['fridge', 'freezer', 'fridgeFreezer']);
const GAP = 3;
/** From this height a unit is full height: its door swings in the plan. */
export const FULL_HEIGHT_FROM = 1400;
/** A hinge nobody has chosen: the handle on the right, as these were drawn before the choice existed. */
export const DEFAULT_HINGE: Hinge = 'left';

export const isColdSpec = (spec?: GrammarSpec): boolean => spec?.kind === 'appliance' && COLD.has(spec.code);

/** The standard makes of a cold appliance, height × depth in mm. */
export const COLD_HEIGHTS = { half: 850, full: 1850, tall: 2000 } as const;
export type ColdHeight = keyof typeof COLD_HEIGHTS;
export const COLD_DEPTH = { integrated: 600, freestanding: 650 } as const;

/** The make nearest the height the object has (a hand-typed 1 860 is still "full"). */
export function coldHeightOf(heightMM: number): ColdHeight {
  const order: ColdHeight[] = ['half', 'full', 'tall'];
  return order.reduce((best, k) => (Math.abs(COLD_HEIGHTS[k] - heightMM) < Math.abs(COLD_HEIGHTS[best] - heightMM) ? k : best), 'full');
}

/**
 * Whether the hinge is a choice: every fridge and freezer, and a full-height
 * cabinet with one door (a tall unit, a pantry). Two doors hang one each side.
 */
export function hingeIsChoice(spec: GrammarSpec | undefined, w: number, heightMM: number, bottomMM: number): boolean {
  if (isColdSpec(spec)) return true;
  if (spec?.kind !== 'cabinet' || bottomMM >= 50 || heightMM < FULL_HEIGHT_FROM) return false;
  return (spec.doors ?? Math.max(1, Math.ceil(w / 600 - 0.01))) === 1;
}

/**
 * The door's swing in plan: the leaf open square to the front and the arc its
 * edge runs, both dashed and hairline, as the doors in the walls are drawn.
 */
export function swingPrims(w: number, d: number, hinge: Hinge): Prim[] {
  const hx = hinge === 'right' ? w : 0;
  const dir = hinge === 'right' ? -1 : 1;
  const steps = 16;
  const arc: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (Math.PI / 2) * (i / steps);
    arc.push(hx + dir * w * Math.cos(a), d + w * Math.sin(a));
  }
  return [seg(hx, d, hx, d + w, 'swing'), { t: 'poly', pts: arc, line: 'swing' }];
}

/** Door rows of a cold appliance, from the top: [y, h] each. A fridge-freezer: fridge above, freezer below. */
function coldDoors(code: ObjectCode, frontH: number): [number, number][] {
  if (code !== 'fridgeFreezer' || frontH < FULL_HEIGHT_FROM - 200) return [[0, frontH]];
  const split = Math.round(frontH * 0.62);
  return [
    [0, split - GAP / 2],
    [split + GAP / 2, frontH - split - GAP / 2],
  ];
}

/**
 * A fridge, freezer or both, seen from the front. `plinthMM` is the plinth an
 * integrated one stands on (0 = none); a free-standing one never has one.
 */
export function coldElevation(
  spec: Extract<GrammarSpec, { kind: 'appliance' }>,
  w: number,
  h: number,
  opts: { hinge?: Hinge; integrated?: boolean; handle?: HandleStyle; plinthMM: number },
): Prim[] {
  const hinge = opts.hinge ?? DEFAULT_HINGE;
  const plinth = opts.integrated ? opts.plinthMM : 0;
  const frontH = h - plinth;
  const out: Prim[] = [box(w, h, { fill: opts.integrated ? undefined : 'tone' })];
  const doors = coldDoors(spec.code, frontH);
  const hx = hinge === 'right' ? Math.min(60, w * 0.1) : w - Math.min(60, w * 0.1);
  doors.forEach(([y, dh], i) => {
    if (opts.integrated) out.push({ t: 'rect', x: 0, y, w, h: dh, line: 'outline', fill: 'tone' });
    else if (i > 0) out.push(seg(0, y - GAP / 2, w, y - GAP / 2, 'outline'));
    const len = Math.min(opts.integrated ? 128 : 600, dh * 0.3);
    // The upper door opens from below its middle, the lower one from its top: where a hand reaches.
    const hy = doors.length > 1 && i === 1 ? y + Math.min(180, dh * 0.2) + len / 2 : y + dh * (doors.length > 1 ? 0.7 : 0.5);
    out.push(...handlePrim(opts.integrated ? opts.handle : 'bar', hx, hy, len));
  });
  if (plinth > 0) {
    const inset = Math.min(30, w * 0.05);
    out.push({ t: 'rect', x: inset, y: h - plinth, w: w - 2 * inset, h: plinth, line: 'hair' });
  }
  // A free-standing one breathes through a grille at its foot: what tells a fridge from a tall cabinet once the
  // drawing's letters are off the front (3D-ronden 8 dec, D4, c-91).
  if (!opts.integrated) out.push(...grillePrims(w, h));
  out.push({ t: 'code', x: w / 2, y: doors[0][0] + doors[0][1] / 2, code: spec.code });
  return out;
}

/** The ventilation grille at a free-standing fridge's foot: a strip of short upright slots. */
function grillePrims(w: number, h: number): Prim[] {
  const gh = Math.min(50, h * 0.04);
  const gw = w * 0.6;
  const x0 = (w - gw) / 2;
  const y0 = h - gh - Math.min(25, h * 0.02);
  const n = Math.max(4, Math.round(gw / 30));
  const out: Prim[] = [{ t: 'rect', x: x0, y: y0, w: gw, h: gh, r: 4, line: 'hair' }];
  for (let i = 1; i < n; i++) out.push(seg(x0 + (gw * i) / n, y0 + gh * 0.25, x0 + (gw * i) / n, y0 + gh * 0.75, 'hair'));
  return out;
}

/** A built-in microwave: the glass door to the left, the control panel to the right. */
export function microwaveElevation(w: number, h: number): Prim[] {
  const m = Math.min(30, h * 0.08);
  const panel = Math.min(140, w * 0.24);
  const glassW = w - panel - 2 * m;
  return [
    box(w, h),
    { t: 'rect', x: m, y: m, w: glassW, h: h - 2 * m, r: 6, line: 'hair', fill: 'paper' },
    seg(w - panel, 0, w - panel, h),
    { t: 'rect', x: w - panel + panel * 0.25, y: h * 0.25, w: panel * 0.5, h: Math.min(40, h * 0.12), line: 'hair' },
    { t: 'circle', x: w - panel / 2, y: h * 0.62, r: Math.min(18, panel * 0.16), line: 'hair' },
    { t: 'code', x: m + glassW / 2, y: h / 2, code: 'microwave' },
  ];
}
