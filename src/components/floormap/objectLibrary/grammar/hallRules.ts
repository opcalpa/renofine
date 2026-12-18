/**
 * The hall (Carl 17 dec: "skohylla med hängrör för galgar ... hatthylla ovanpå, sittbänk med skohylla under,
 * kroklister"): where coats hang (Klädhängare: Kroklist, Hatthylla, Klädställ, Hallställ), where shoes go (Skohylla: open
 * sloping levels or a cabinet with tilt-out flaps), and the bench with what is under its seat. One rule per thing
 * for the plan, the wall view and 3D, from the same sizes, so the three views show the same rack.
 *
 * Tubes are the functionalist rack's (rörstål, Ø 20): thin, few, straight. A look of its own (wood, painted) is a
 * later row on the thing, never a card of its own.
 */

import { seg, sheet } from './prims';
import type { BenchUnder, GrammarDims, GrammarSpec, HatShelfUnder, Prim } from './types';
import type { FurnitureSolid } from './furnitureRules';

export type HallSpec = Extract<GrammarSpec, { kind: 'coatRack' | 'shoeRack' | 'bench' }>;

export const isHallSpec = (spec: GrammarSpec): spec is HallSpec => spec.kind === 'coatRack' || spec.kind === 'shoeRack' || spec.kind === 'bench';

/** A tube's thickness, mm. */
const TUBE = 20;
/** A hook's arm, mm across. */
const HOOK = 12;
/** A board's thickness (a shoe rack's sides and top, a bench's shelf), mm. */
const BOARD = 18;

const block = (x: number, y: number, z: number, w: number, d: number, h: number, extra: Partial<FurnitureSolid> = {}): FurnitureSolid => ({ x, y, z, w, d, h, ...extra });

/** One hook per ~150 mm of rail, at least two: the count follows the width like a kitchen's doors. */
export const hooksFor = (w: number) => Math.max(2, Math.round(w / 150));
const hookXs = (w: number, x0 = 0, x1 = w) => {
  const n = hooksFor(x1 - x0);
  return Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * (i + 0.5)) / n);
};

/** Where a hat shelf's brackets stand in from its ends, mm. */
const bracketInset = (w: number) => Math.min(80, w * 0.08);
/** The tubes of a hat shelf seen from above: across its depth, one per ~70 mm, at least three. */
const shelfTubeYs = (d: number) => {
  const n = Math.max(3, Math.round(d / 70));
  return Array.from({ length: n }, (_, i) => (d - TUBE) * (i / (n - 1)));
};
/** How far out from the wall the hanger rail runs, mm: far enough for a coat on a hanger. */
const railY = (d: number) => Math.max(d * 0.6, d - 60);

/** A shoe rack's levels: one per ~170 mm of height, their front edge's height above the floor, mm. */
export const shoeLevelsFor = (h: number) => Math.max(1, Math.round((h - BOARD) / 170));
const shoeLevelZs = (h: number) => {
  const n = shoeLevelsFor(h);
  const step = (h - BOARD - 40) / n;
  return Array.from({ length: n }, (_, i) => 40 + i * step);
};
/** How much higher a level's back is than its front: shoes lean back, heels to the wall. */
const SLOPE_MM = 60;

/** A shoe cabinet's flaps: one per ~360 mm of height. */
export const flapsFor = (h: number) => Math.max(1, Math.round((h - BOARD) / 360));

/** A bench's seat and its two ends, as the plan, the wall view and 3D draw them. */
const benchParts = (w: number, h: number) => ({ seat: Math.min(40, h * 0.1), end: Math.min(40, w * 0.05) });
/** Under a bench's seat: the shoe shelf's top, mm up. */
const BENCH_SHELF_MM = 110;

/**
 * A hall stand's parts, mm up from the floor: the rail for hangers a hanger's height under the shelf, the hooks at the
 * shelf's two ends (two each while there is room beside the rail), and two shoe levels between the frames' feet.
 */
const STAND_RAIL_DROP = 260;
const STAND_HOOK_LEN = 160;
const standRailY = (d: number) => d / 2 - TUBE / 2;
const standHookXs = (w: number) => {
  const zone = Math.min(180, (w - 2 * TUBE) * 0.2);
  const per = zone >= 120 ? 2 : 1;
  const xs = Array.from({ length: per }, (_, i) => TUBE + (zone * (i + 0.5)) / per);
  return [...xs, ...xs.map((x) => w - x)];
};
const standShoeZs = (h: number) => (h >= 1400 ? [60, 230] : [60]);

// ─── Plan ────────────────────────────────────────────────────────────────

export function hallPlan(spec: HallSpec, { w, d }: GrammarDims): Prim[] {
  switch (spec.kind) {
    case 'bench':
      // A seat of three slats from above; what is under it is hidden by it.
      return [sheet(w, d, { r: Math.min(10, d * 0.04) }), seg(0, d / 3, w, d / 3), seg(0, (2 * d) / 3, w, (2 * d) / 3)];
    case 'shoeRack': {
      if (spec.cabinet) return [sheet(w, d), seg(0, d - BOARD, w, d - BOARD)];
      return [sheet(w, d), seg(BOARD, 0, BOARD, d), seg(w - BOARD, 0, w - BOARD, d)];
    }
    case 'coatRack':
      switch (spec.form) {
        case 'hooks': {
          const out: Prim[] = [sheet(w, Math.min(d, BOARD + 4))];
          for (const x of hookXs(w)) out.push(seg(x, BOARD, x, d - HOOK), { t: 'circle', x, y: d - HOOK / 2, r: HOOK / 2, line: 'hair' });
          return out;
        }
        case 'hatShelf': {
          // The tubes running along the wall, the brackets across them at the ends, the rail dashed under them.
          const e = bracketInset(w);
          const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'paper' }];
          for (const y of shelfTubeYs(d)) out.push({ t: 'rect', x: 0, y, w, h: TUBE, r: TUBE / 2, line: 'hair' });
          out.push(seg(e, 0, e, d, 'outline'), seg(w - e, 0, w - e, d, 'outline'));
          if ((spec.under ?? 'rail') === 'rail') out.push(seg(e, railY(d) + TUBE / 2, w - e, railY(d) + TUBE / 2, 'hidden'));
          return out;
        }
        case 'hallStand': {
          // From above: the hat shelf's tubes between the two side frames; the rail and the shoes under it, dashed.
          const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'paper' }];
          for (const y of shelfTubeYs(d)) out.push({ t: 'rect', x: 0, y, w, h: TUBE, r: TUBE / 2, line: 'hair' });
          out.push(seg(TUBE / 2, 0, TUBE / 2, d, 'outline'), seg(w - TUBE / 2, 0, w - TUBE / 2, d, 'outline'));
          out.push(seg(TUBE, standRailY(d) + TUBE / 2, w - TUBE, standRailY(d) + TUBE / 2, 'hidden'));
          return out;
        }
        case 'stand': {
          // The round foot, the pole in its middle and the arms at the top across it.
          const r = Math.min(w, d) / 2;
          return [
            { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' },
            seg(w / 2 - r * 0.8, d / 2, w / 2 + r * 0.8, d / 2),
            seg(w / 2, d / 2 - r * 0.8, w / 2, d / 2 + r * 0.8),
            { t: 'circle', x: w / 2, y: d / 2, r: 18, line: 'outline', fill: 'paper' },
          ];
        }
      }
  }
}

// ─── Wall view (y = 0 at the top) ────────────────────────────────────────

export function hallElevation(spec: HallSpec, { w, d: h }: GrammarDims): Prim[] {
  switch (spec.kind) {
    case 'bench':
      return benchElevation(w, h, spec.under ?? 'none');
    case 'shoeRack':
      return spec.cabinet ? shoeCabinetElevation(w, h) : shoeRackElevation(w, h);
    case 'coatRack':
      switch (spec.form) {
        case 'hooks':
          return hookRailElevation(w, h);
        case 'hatShelf':
          return hatShelfElevation(w, h, spec.under ?? 'rail');
        case 'stand':
          return standElevation(w, h);
        case 'hallStand':
          return hallStandElevation(w, h);
      }
  }
}

function benchElevation(w: number, h: number, under: BenchUnder): Prim[] {
  const { seat, end } = benchParts(w, h);
  const out: Prim[] = [
    sheet(w, seat),
    { t: 'rect', x: end, y: seat, w: end, h: h - seat, line: 'outline', fill: 'paper' },
    { t: 'rect', x: w - 2 * end, y: seat, w: end, h: h - seat, line: 'outline', fill: 'paper' },
  ];
  const x0 = 2 * end;
  const x1 = w - 2 * end;
  if (under === 'shoes') out.push({ t: 'rect', x: x0, y: h - BENCH_SHELF_MM, w: x1 - x0, h: BOARD, line: 'outline', fill: 'paper' });
  if (under === 'drawers') {
    const { z0, z1, n } = benchDrawers(w, h);
    const dw = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * dw;
      out.push({ t: 'rect', x: x + 2, y: h - z1, w: dw - 4, h: z1 - z0, line: 'outline', fill: 'paper' });
      out.push({ t: 'circle', x: x + dw / 2, y: h - (z0 + z1) / 2, r: 10, line: 'hair' });
    }
  }
  return out;
}

/** A bench's drawers: from just above the floor to just under the seat, two when it is wide. */
const benchDrawers = (w: number, h: number) => {
  const { seat } = benchParts(w, h);
  return { z0: 60, z1: h - seat - 10, n: w >= 1000 ? 2 : 1 };
};

function hookRailElevation(w: number, h: number): Prim[] {
  // A board on the wall, a double hook on it per ~150 mm: a knob on the board, the arm down to a ball.
  const board = h * 0.6;
  const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: board, r: 4, line: 'outline', fill: 'paper' }];
  for (const x of hookXs(w)) {
    out.push({ t: 'rect', x: x - HOOK / 2, y: board * 0.4, w: HOOK, h: h - board * 0.4 - HOOK, r: HOOK / 2, line: 'outline', fill: 'paper' });
    out.push({ t: 'circle', x, y: h - HOOK / 2, r: HOOK / 2, line: 'outline', fill: 'paper' });
  }
  return out;
}

function hatShelfElevation(w: number, h: number, under: HatShelfUnder): Prim[] {
  // Seen from the front: the front tube on top, a bracket down the wall at each end, and under the shelf a rail or hooks.
  const e = bracketInset(w);
  const bracketTo = under === 'none' ? h * 0.5 : h;
  const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' }];
  out.push(
    { t: 'rect', x: e - TUBE / 2, y: TUBE, w: TUBE, h: bracketTo - TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' },
    { t: 'rect', x: w - e - TUBE / 2, y: TUBE, w: TUBE, h: bracketTo - TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' },
  );
  if (under === 'rail') out.push({ t: 'rect', x: e, y: h - TUBE, w: w - 2 * e, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' });
  if (under === 'hooks') {
    for (const x of hookXs(w, e, w - e)) {
      out.push({ t: 'rect', x: x - HOOK / 2, y: TUBE, w: HOOK, h: h * 0.6, line: 'outline', fill: 'paper' });
      out.push({ t: 'circle', x, y: TUBE + h * 0.6, r: HOOK * 0.8, line: 'outline', fill: 'paper' });
    }
  }
  return out;
}

function standElevation(w: number, h: number): Prim[] {
  // A pole on a round foot, arms out at the top ending in hooks turned up, a ball on top.
  const foot = Math.min(25, h * 0.02);
  const pole = 30;
  const armY = h * 0.12;
  const reach = w / 2 - 20;
  const cx = w / 2;
  return [
    { t: 'rect', x: cx - pole / 2, y: 40, w: pole, h: h - foot - 40, line: 'outline', fill: 'paper' },
    { t: 'rect', x: w * 0.1, y: h - foot, w: w * 0.8, h: foot, r: foot / 2, line: 'outline', fill: 'paper' },
    { t: 'circle', x: cx, y: 25, r: 25, line: 'outline', fill: 'paper' },
    { t: 'poly', pts: [cx - pole / 2, armY + 60, cx - reach, armY, cx - reach, armY - 50], line: 'outline' },
    { t: 'poly', pts: [cx + pole / 2, armY + 60, cx + reach, armY, cx + reach, armY - 50], line: 'outline' },
    { t: 'poly', pts: [cx - pole / 2, armY + 260, cx - reach * 0.7, armY + 200, cx - reach * 0.7, armY + 160], line: 'hair' },
    { t: 'poly', pts: [cx + pole / 2, armY + 260, cx + reach * 0.7, armY + 200, cx + reach * 0.7, armY + 160], line: 'hair' },
  ];
}

function hallStandElevation(w: number, h: number): Prim[] {
  // Two side posts to the floor, the shelf's front tube across their tops, the rail under it, hooks at the ends, and
  // the shoe levels low between the posts: each a front tube with its higher back behind it.
  const out: Prim[] = [
    { t: 'rect', x: 0, y: 0, w: TUBE, h, r: TUBE / 2, line: 'outline', fill: 'paper' },
    { t: 'rect', x: w - TUBE, y: 0, w: TUBE, h, r: TUBE / 2, line: 'outline', fill: 'paper' },
    { t: 'rect', x: 0, y: 0, w, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' },
    { t: 'rect', x: TUBE, y: STAND_RAIL_DROP, w: w - 2 * TUBE, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' },
  ];
  for (const x of standHookXs(w)) {
    out.push({ t: 'rect', x: x - HOOK / 2, y: TUBE, w: HOOK, h: STAND_HOOK_LEN, line: 'outline', fill: 'paper' });
    out.push({ t: 'circle', x, y: TUBE + STAND_HOOK_LEN, r: HOOK * 0.8, line: 'outline', fill: 'paper' });
  }
  for (const z of standShoeZs(h)) {
    out.push(seg(TUBE, h - z - SLOPE_MM - TUBE / 2, w - TUBE, h - z - SLOPE_MM - TUBE / 2));
    out.push({ t: 'rect', x: TUBE, y: h - z - TUBE, w: w - 2 * TUBE, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' });
  }
  return out;
}

function shoeRackElevation(w: number, h: number): Prim[] {
  // The sides and the top as boards; each level a front tube, its back tube higher behind it.
  const out: Prim[] = [
    { t: 'rect', x: 0, y: 0, w, h: BOARD, line: 'outline', fill: 'paper' },
    { t: 'rect', x: 0, y: BOARD, w: BOARD, h: h - BOARD, line: 'outline', fill: 'paper' },
    { t: 'rect', x: w - BOARD, y: BOARD, w: BOARD, h: h - BOARD, line: 'outline', fill: 'paper' },
  ];
  for (const z of shoeLevelZs(h)) {
    out.push(seg(BOARD, h - z - SLOPE_MM - TUBE / 2, w - BOARD, h - z - SLOPE_MM - TUBE / 2));
    out.push({ t: 'rect', x: BOARD, y: h - z - TUBE, w: w - 2 * BOARD, h: TUBE, r: TUBE / 2, line: 'outline', fill: 'paper' });
  }
  return out;
}

function shoeCabinetElevation(w: number, h: number): Prim[] {
  // A shallow cabinet: a top board, flaps that tilt out from their foot, a grip at the top of each.
  const n = flapsFor(h);
  const fh = (h - BOARD) / n;
  const out: Prim[] = [sheet(w, h), seg(0, BOARD, w, BOARD)];
  for (let i = 0; i < n; i++) {
    const y = BOARD + i * fh;
    out.push({ t: 'rect', x: 3, y: y + 2, w: w - 6, h: fh - 4, line: 'hair', fill: 'paper' });
    out.push({ t: 'rect', x: w / 2 - Math.min(80, w * 0.15), y: y + 30, w: Math.min(160, w * 0.3), h: 14, r: 7, line: 'outline', fill: 'paper' });
  }
  return out;
}

// ─── 3D: object-local mm, x along the width, y toward the front, z up ────

export function hallSolids(spec: HallSpec, { w, d, h }: { w: number; d: number; h: number }): FurnitureSolid[] {
  switch (spec.kind) {
    case 'bench':
      return benchSolids(w, d, h, spec.under ?? 'none');
    case 'shoeRack':
      return spec.cabinet ? shoeCabinetSolids(w, d, h) : shoeRackSolids(w, d, h);
    case 'coatRack':
      switch (spec.form) {
        case 'hooks':
          return hookRailSolids(w, d, h);
        case 'hatShelf':
          return hatShelfSolids(w, d, h, spec.under ?? 'rail');
        case 'stand':
          return standSolids(w, d, h);
        case 'hallStand':
          return hallStandSolids(w, d, h);
      }
  }
}

function benchSolids(w: number, d: number, h: number, under: BenchUnder): FurnitureSolid[] {
  const { seat, end } = benchParts(w, h);
  const out = [block(0, 0, h - seat, w, d, seat), block(end, 0, 0, end, d, h - seat), block(w - 2 * end, 0, 0, end, d, h - seat)];
  const x0 = 2 * end;
  const x1 = w - 2 * end;
  if (under === 'shoes') out.push(block(x0, 0, BENCH_SHELF_MM - BOARD, x1 - x0, d, BOARD));
  if (under === 'drawers') {
    const { z0, z1, n } = benchDrawers(w, h);
    const dw = (x1 - x0) / n;
    for (let i = 0; i < n; i++) out.push(block(x0 + i * dw + 2, 10, z0, dw - 4, d - 10, z1 - z0));
  }
  return out;
}

function hookRailSolids(w: number, d: number, h: number): FurnitureSolid[] {
  const board = h * 0.6;
  const out = [block(0, 0, h - board, w, BOARD, board)];
  for (const x of hookXs(w)) {
    // The arm out from the board, low, and its tip turned up at the front.
    out.push(block(x - HOOK / 2, BOARD, h * 0.15, HOOK, d - BOARD - HOOK, HOOK));
    out.push(block(x - HOOK / 2, d - HOOK, h * 0.15, HOOK, HOOK, h * 0.35));
  }
  return out;
}

function hatShelfSolids(w: number, d: number, h: number, under: HatShelfUnder): FurnitureSolid[] {
  const e = bracketInset(w);
  const out: FurnitureSolid[] = shelfTubeYs(d).map((y) => block(0, y, h - TUBE, w, TUBE, TUBE));
  const bracketFrom = under === 'none' ? h * 0.5 : 0;
  for (const x of [e, w - e]) {
    // The bracket: a plate down the wall, the arm under the shelf, and the lower arm out to the rail.
    out.push(block(x - TUBE / 2, 0, bracketFrom, TUBE, TUBE, h - TUBE - bracketFrom));
    out.push(block(x - TUBE / 2, 0, h - 2 * TUBE, TUBE, d, TUBE));
    if (under === 'rail') out.push(block(x - TUBE / 2, 0, 0, TUBE, railY(d) + TUBE, TUBE));
  }
  if (under === 'rail') out.push(block(e, railY(d), 0, w - 2 * e, TUBE, TUBE));
  if (under === 'hooks') {
    for (const x of hookXs(w, e, w - e)) out.push(block(x - HOOK / 2, d - 2 * TUBE, h * 0.4 - TUBE, HOOK, HOOK, h * 0.6 - TUBE));
  }
  return out;
}

function standSolids(w: number, d: number, h: number): FurnitureSolid[] {
  const pole = 30;
  const arm = 16;
  const armZ = h * 0.86;
  const tip = 60;
  const cx = w / 2;
  const cy = d / 2;
  return [
    block(w * 0.1, d * 0.1, 0, w * 0.8, d * 0.8, 25, { round: true }),
    block(cx - pole / 2, cy - pole / 2, 25, pole, pole, h - 25 - 50, { round: true }),
    block(cx - 25, cy - 25, h - 50, 50, 50, 50, { sphere: true }),
    block(20, cy - arm / 2, armZ, w - 40, arm, arm),
    block(cx - arm / 2, 20, armZ, arm, d - 40, arm),
    block(20, cy - arm / 2, armZ, arm, arm, tip),
    block(w - 20 - arm, cy - arm / 2, armZ, arm, arm, tip),
    block(cx - arm / 2, 20, armZ, arm, arm, tip),
    block(cx - arm / 2, d - 20 - arm, armZ, arm, arm, tip),
  ];
}

function hallStandSolids(w: number, d: number, h: number): FurnitureSolid[] {
  const out: FurnitureSolid[] = shelfTubeYs(d).map((y) => block(TUBE, y, h - TUBE, w - 2 * TUBE, TUBE, TUBE));
  const railZ = h - STAND_RAIL_DROP - TUBE;
  for (const x of [0, w - TUBE]) {
    // A side frame: the post at the back, the foot along the floor, the arm under the shelf and the arm to the rail.
    out.push(block(x, 0, 0, TUBE, TUBE, h));
    out.push(block(x, TUBE, 0, TUBE, d - TUBE, TUBE));
    out.push(block(x, TUBE, h - TUBE, TUBE, d - TUBE, TUBE));
    out.push(block(x, TUBE, railZ, TUBE, standRailY(d), TUBE));
  }
  out.push(block(TUBE, standRailY(d), railZ, w - 2 * TUBE, TUBE, TUBE));
  for (const x of standHookXs(w)) out.push(block(x - HOOK / 2, d - 2 * TUBE, h - TUBE - STAND_HOOK_LEN, HOOK, HOOK, STAND_HOOK_LEN));
  for (const z of standShoeZs(h)) {
    out.push(block(TUBE, d - 30 - TUBE, z, w - 2 * TUBE, TUBE, TUBE));
    out.push(block(TUBE, d / 2 - TUBE / 2, z + SLOPE_MM / 2, w - 2 * TUBE, TUBE, TUBE));
    out.push(block(TUBE, 20, z + SLOPE_MM, w - 2 * TUBE, TUBE, TUBE));
  }
  return out;
}

function shoeRackSolids(w: number, d: number, h: number): FurnitureSolid[] {
  const out = [block(0, 0, 0, BOARD, d, h), block(w - BOARD, 0, 0, BOARD, d, h), block(BOARD, 0, h - BOARD, w - 2 * BOARD, d, BOARD)];
  for (const z of shoeLevelZs(h)) {
    // Three tubes per level, lower toward the front: the shoes lean back.
    out.push(block(BOARD, d - 30 - TUBE, z, w - 2 * BOARD, TUBE, TUBE));
    out.push(block(BOARD, d / 2 - TUBE / 2, z + SLOPE_MM / 2, w - 2 * BOARD, TUBE, TUBE));
    out.push(block(BOARD, 20, z + SLOPE_MM, w - 2 * BOARD, TUBE, TUBE));
  }
  return out;
}

function shoeCabinetSolids(w: number, d: number, h: number): FurnitureSolid[] {
  const n = flapsFor(h);
  const fh = (h - BOARD) / n;
  const out = [block(0, 0, 0, w, d - BOARD, h), block(0, 0, h - BOARD, w, d, BOARD)];
  for (let i = 0; i < n; i++) out.push(block(3, d - BOARD, i * fh + 2, w - 6, BOARD, fh - 4));
  return out;
}
