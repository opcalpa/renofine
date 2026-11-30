/**
 * Furniture rules. Loose furniture is drawn on paper — outline only — so the
 * plan shows at a glance what is built in (toned) and what can be moved.
 * Wardrobes and shelving are built in and keep the tone. Pillow, seat, door
 * and shelf counts follow the real size, like the kitchen's doors.
 */

import { box, handlePrim, seg, sheet } from './prims';
import type { GrammarDims, GrammarSpec, HandleStyle, Prim } from './types';

export type FurnitureSpec = Extract<GrammarSpec, { kind: 'bed' | 'sofa' | 'table' | 'chair' | 'rug' | 'wardrobe' | 'shelf' }>;

export const pillowsFor = (w: number, pillows?: number) => pillows ?? (w >= 1200 ? 2 : 1);
const armFor = (w: number) => Math.min(180, w * 0.12);
export const seatsFor = (w: number, seats?: number) =>
  seats ?? Math.max(1, Math.round((w - 2 * armFor(w)) / 650));
export const shelvesFor = (h: number, shelves?: number) => shelves ?? Math.max(1, Math.round(h / 380) - 1);
const wardrobeDoorsFor = (w: number, doors?: number) => doors ?? Math.max(1, Math.ceil(w / 600 - 0.01));

/** Evenly divided vertical lines across a span. */
const dividers = (n: number, x0: number, x1: number, y0: number, y1: number): Prim[] =>
  Array.from({ length: n - 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * (i + 1)) / n;
    return seg(x, y0, x, y1);
  });

export function furniturePlan(spec: FurnitureSpec, { w, d }: GrammarDims, round = false): Prim[] {
  switch (spec.kind) {
    case 'bed': {
      const n = pillowsFor(w, spec.pillows);
      const m = Math.min(80, w * 0.06);
      const ph = Math.min(380, d * 0.18);
      const pw = (w - m * (n + 1)) / n;
      const fold = m + ph + Math.min(260, d * 0.12);
      const out: Prim[] = [sheet(w, d)];
      for (let i = 0; i < n; i++) {
        out.push({ t: 'rect', x: m + i * (pw + m), y: m, w: pw, h: ph, r: Math.min(60, ph * 0.25), line: 'hair' });
      }
      // The turned-down duvet: a fold line with its corner folded back.
      const c = Math.min(220, w * 0.18);
      out.push(seg(0, fold, w, fold), { t: 'poly', pts: [w - c, fold, w, fold + c], line: 'hair' });
      return out;
    }
    case 'sofa': {
      const arm = armFor(w);
      const back = Math.min(220, d * 0.25);
      const n = seatsFor(w, spec.seats);
      return [
        sheet(w, d, { r: Math.min(40, arm * 0.3) }),
        seg(arm, back, w - arm, back),
        seg(arm, back, arm, d),
        seg(w - arm, back, w - arm, d),
        ...dividers(n, arm, w - arm, back, d),
      ];
    }
    case 'table':
      // Rund: the same hairline, a circle or an oval in the size (lika mått = cirkel).
      if (round) return [{ t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' }];
      return [sheet(w, d, { r: Math.min(10, w * 0.02) })];
    case 'rug': {
      // An outline with its border a hand inside it; a round rug is an ellipse in an ellipse.
      const b = Math.min(80, Math.min(w, d) * 0.08);
      if (round) {
        return [
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2, ry: d / 2, line: 'outline', fill: 'paper' },
          { t: 'ellipse', x: w / 2, y: d / 2, rx: w / 2 - b, ry: d / 2 - b, line: 'hair' },
        ];
      }
      return [sheet(w, d), { t: 'rect', x: b, y: b, w: w - 2 * b, h: d - 2 * b, line: 'hair' }];
    }
    case 'chair': {
      const back = Math.min(70, d * 0.16);
      return [sheet(w, d, { r: Math.min(30, w * 0.08) }), seg(0, back, w, back)];
    }
    case 'wardrobe': {
      const n = wardrobeDoorsFor(w, spec.doors);
      // The code sits on the first door, never on the seam between two.
      return [box(w, d), ...dividers(n, 0, w, 0, d), { t: 'code', x: w / n / 2, y: d / 2, code: 'wardrobe' }];
    }
    case 'shelf':
      return [box(w, d), seg(0, d - Math.min(20, d * 0.08), w, d - Math.min(20, d * 0.08))];
  }
}

export function furnitureElevation(spec: FurnitureSpec, { w, d: h }: GrammarDims, handle?: HandleStyle, round = false): Prim[] {
  switch (spec.kind) {
    case 'bed': {
      // Seen from the foot: frame, mattress line, legs.
      const leg = Math.min(120, h * 0.22);
      const top = h * 0.15;
      return [
        sheet(w, h - leg, { y: top, h: h - leg - top }),
        seg(0, top + (h - leg - top) * 0.55, w, top + (h - leg - top) * 0.55),
        { t: 'rect', x: 30, y: h - leg, w: 40, h: leg, line: 'hair' },
        { t: 'rect', x: w - 70, y: h - leg, w: 40, h: leg, line: 'hair' },
      ];
    }
    case 'sofa': {
      const arm = armFor(w);
      const leg = Math.min(70, h * 0.09);
      const armTop = h * 0.32;
      const seat = h * 0.55;
      const out: Prim[] = [
        {
          t: 'poly',
          pts: [0, armTop, arm, armTop, arm, 0, w - arm, 0, w - arm, armTop, w, armTop, w, h - leg, 0, h - leg],
          closed: true, line: 'outline', fill: 'paper',
        },
        seg(arm, armTop, arm, h - leg),
        seg(w - arm, armTop, w - arm, h - leg),
        seg(arm, seat, w - arm, seat),
        ...dividers(seatsFor(w, spec.seats), arm, w - arm, 0, seat),
      ];
      out.push(
        { t: 'rect', x: arm * 0.4, y: h - leg, w: 30, h: leg, line: 'hair' },
        { t: 'rect', x: w - arm * 0.4 - 30, y: h - leg, w: 30, h: leg, line: 'hair' },
      );
      return out;
    }
    case 'table': {
      const top = Math.min(40, h * 0.06);
      const leg = Math.min(60, w * 0.05);
      const inset = Math.min(60, w * 0.05);
      if (round && pedestalFor(w, w)) {
        const post = Math.min(90, w * 0.12);
        const foot = Math.min(w * 0.55, 480);
        const plate = Math.min(30, h * 0.05);
        return [
          sheet(w, top),
          { t: 'rect', x: (w - post) / 2, y: top, w: post, h: h - top - plate, line: 'outline', fill: 'paper' },
          { t: 'rect', x: (w - foot) / 2, y: h - plate, w: foot, h: plate, line: 'outline', fill: 'paper' },
        ];
      }
      return [
        sheet(w, top),
        { t: 'rect', x: inset, y: top, w: leg, h: h - top, line: 'outline', fill: 'paper' },
        { t: 'rect', x: w - inset - leg, y: top, w: leg, h: h - top, line: 'outline', fill: 'paper' },
      ];
    }
    case 'rug':
      return [sheet(w, h)];
    case 'chair': {
      const seatY = h * 0.52;
      const seatH = Math.min(40, h * 0.05);
      const leg = Math.min(30, w * 0.07);
      return [
        { t: 'rect', x: 0, y: seatY, w, h: seatH, line: 'outline', fill: 'paper' },
        { t: 'rect', x: leg, y: 0, w: w - 2 * leg, h: seatY, r: 8, line: 'hair', fill: 'paper' },
        { t: 'rect', x: leg, y: seatY + seatH, w: leg, h: h - seatY - seatH, line: 'hair' },
        { t: 'rect', x: w - 2 * leg, y: seatY + seatH, w: leg, h: h - seatY - seatH, line: 'hair' },
      ];
    }
    case 'wardrobe': {
      const n = wardrobeDoorsFor(w, spec.doors);
      const plinth = Math.min(80, h * 0.05);
      const gap = 3;
      const dw = (w - gap * (n - 1)) / n;
      const hl = Math.min(300, h * 0.15);
      const out: Prim[] = [box(w, h, { fill: undefined })];
      for (let i = 0; i < n; i++) {
        const x0 = i * (dw + gap);
        out.push({ t: 'rect', x: x0, y: 0, w: dw, h: h - plinth, line: 'outline', fill: 'tone' });
        // Handles meet in pairs, at hand height.
        const hx = i % 2 === 0 ? x0 + dw - Math.min(50, dw * 0.12) : x0 + Math.min(50, dw * 0.12);
        out.push(...handlePrim(handle, hx, h * 0.45, hl));
      }
      out.push({ t: 'rect', x: 20, y: h - plinth, w: w - 40, h: plinth, line: 'hair' });
      out.push({ t: 'code', x: dw / 2, y: h * 0.25, code: 'wardrobe' });
      return out;
    }
    case 'shelf': {
      const side = Math.min(20, w * 0.04);
      const n = shelvesFor(h, spec.shelves);
      const out: Prim[] = [box(w, h), { t: 'rect', x: side, y: side, w: w - 2 * side, h: h - 2 * side, line: 'hair', fill: 'paper' }];
      for (let i = 1; i <= n; i++) {
        const y = side + ((h - 2 * side) * i) / (n + 1);
        out.push(seg(side, y, w - side, y));
      }
      return out;
    }
  }
}

/** One block of a piece of furniture in 3D: object-local mm, x along the width, y toward the front, z up from the floor. */
export interface FurnitureSolid {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Drawn as a cylinder (an oval one when w ≠ d) filling the block: a round top, a post, a foot. */
  round?: boolean;
}

/** A round table under this size (both sides) stands on a pedestal, not four legs. */
export const pedestalFor = (w: number, d: number) => Math.max(w, d) < 900;

const block = (x: number, y: number, z: number, w: number, d: number, h: number): FurnitureSolid => ({ x, y, z, w, d, h });

/** Four legs inset from the corners, from the floor up to `top`. */
const fourLegs = (w: number, d: number, leg: number, inset: number, top: number): FurnitureSolid[] =>
  [
    [inset, inset],
    [w - inset - leg, inset],
    [inset, d - inset - leg],
    [w - inset - leg, d - inset - leg],
  ].map(([x, y]) => block(x, y, 0, leg, leg, top));

/**
 * Loose furniture in 3D as its silhouette in a handful of blocks (Carl 30 nov: a sofa and a table read as boxes),
 * never a model: the same counts as the plan (seats, pillows) from the same sizes, so a three-seater in the plan is
 * three cushions in 3D. Everything stays inside w × d × h, so selection and handles keep working on the outer box.
 * Null for what has no figure yet: it stays a box.
 */
export function furnitureSolids(spec: GrammarSpec, { w, d, h }: { w: number; d: number; h: number }, round = false): FurnitureSolid[] | null {
  switch (spec.kind) {
    case 'table': {
      const top = Math.min(40, h * 0.06);
      const leg = Math.min(60, w * 0.05, d * 0.1);
      const inset = Math.min(60, w * 0.05, d * 0.08);
      if (round) {
        const disc = { ...block(0, 0, h - top, w, d, top), round: true };
        if (pedestalFor(w, d)) {
          // A small round table stands on one post and a round foot.
          const post = Math.min(90, Math.min(w, d) * 0.12);
          const foot = Math.min(Math.min(w, d) * 0.55, 480);
          const plate = Math.min(30, h * 0.05);
          return [
            disc,
            { ...block((w - post) / 2, (d - post) / 2, plate, post, post, h - top - plate), round: true },
            { ...block((w - foot) / 2, (d - foot) / 2, 0, foot, foot, plate), round: true },
          ];
        }
        // Four legs under the round top: on its diagonals, inside the rim.
        const at = (side: number, sign: number) => side / 2 + (sign * 0.7 * side) / (2 * Math.SQRT2) - leg / 2;
        return [disc, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => block(at(w, sx), at(d, sy), 0, leg, leg, h - top))];
      }
      return [block(0, 0, h - top, w, d, top), ...fourLegs(w, d, leg, inset, h - top)];
    }
    case 'rug':
      return [round ? { ...block(0, 0, 0, w, d, h), round: true } : block(0, 0, 0, w, d, h)];
    case 'chair': {
      const seatTop = h * 0.52;
      const seat = Math.min(40, h * 0.05);
      const leg = Math.min(30, w * 0.07);
      const back = Math.min(40, d * 0.1);
      return [
        block(0, 0, seatTop - seat, w, d, seat),
        block(0, 0, seatTop, w, back, h - seatTop),
        ...fourLegs(w, d, leg, 0, seatTop - seat),
      ];
    }
    case 'sofa': {
      const arm = armFor(w);
      const back = Math.min(220, d * 0.25);
      const leg = Math.min(70, h * 0.09);
      const base = h * 0.32;
      const seatTop = h * 0.5;
      const armTop = h * 0.72;
      const n = seatsFor(w, spec.seats);
      const gap = Math.min(12, (w - 2 * arm) * 0.01);
      const cw = (w - 2 * arm - gap * (n - 1)) / n;
      return [
        block(0, 0, leg, arm, d, armTop - leg),
        block(w - arm, 0, leg, arm, d, armTop - leg),
        block(arm, 0, leg, w - 2 * arm, back, h - leg),
        block(arm, back, leg, w - 2 * arm, d - back, base - leg),
        ...Array.from({ length: n }, (_, i) => block(arm + i * (cw + gap), back, base, cw, d - back, seatTop - base)),
        ...fourLegs(w, d, Math.min(40, arm * 0.4), Math.min(30, arm * 0.2), leg),
      ];
    }
    case 'bed': {
      const leg = Math.min(120, h * 0.22);
      const head = Math.min(60, d * 0.04);
      const frameTop = h * 0.5;
      const mattressTop = h * 0.82;
      const m = Math.min(30, w * 0.02);
      const n = pillowsFor(w, spec.pillows);
      const pm = Math.min(80, w * 0.06);
      const ph = Math.min(380, d * 0.18);
      const pw = (w - pm * (n + 1)) / n;
      return [
        block(0, 0, 0, w, head, h),
        block(0, head, leg, w, d - head, frameTop - leg),
        block(m, head + m, frameTop, w - 2 * m, d - head - 2 * m, mattressTop - frameTop),
        ...Array.from({ length: n }, (_, i) => block(pm + i * (pw + pm), head + pm, mattressTop, pw, ph, h - mattressTop)),
        ...fourLegs(w, d, Math.min(60, w * 0.05), Math.min(40, w * 0.03), leg),
      ];
    }
    default:
      return null;
  }
}
