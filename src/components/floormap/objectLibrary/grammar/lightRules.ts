/**
 * Light fittings as design objects (plan-ceiling-lamps-cover-fixtures, Carl
 * 2026-10-13): a plan shows BOTH the fitting, at its real size like a piece of
 * furniture, and the electrician's instruction (the SS-EN symbol). This file
 * draws the fitting: hairline, no fill, so the floor and the furniture under
 * it stay readable. The symbol stays in editor/render/ElectricalSymbol.tsx and
 * is what El & tak shows.
 *
 * Plan: origin top-left of the footprint, y = 0 the back (the wall, for a wall
 * lamp). Wall view: y = 0 the top (the ceiling, for a ceiling fitting).
 */

import { seg } from './prims';
import type { GrammarContext } from './rules';
import type { GrammarDims, GrammarSpec, Prim } from './types';

type LightSpec = Extract<GrammarSpec, { kind: 'light' }>;

/** Spots on a track: as many as set, else one per 400 mm, never fewer than two (as the symbol counts them). */
export const spotsOnTrack = (widthMM: number, set?: number) =>
  typeof set === 'number' && set >= 1 ? Math.round(set) : Math.max(2, Math.round(widthMM / 400));

/** Spots on one fitting (a puck): as many as set, else the single spot. */
export const spotHeads = (set?: number) => (typeof set === 'number' && set >= 1 ? Math.round(set) : 1);

/**
 * Where a puck's heads sit, as offsets from its centre in units of its radius,
 * and each head's radius: a ring of heads round the middle, as a three-spot
 * puck looks from below. One head sits in the middle.
 */
export function puckHeads(n: number): { heads: { x: number; y: number }[]; headR: number } {
  if (n <= 1) return { heads: [{ x: 0, y: 0 }], headR: 0.45 };
  const ring = 0.5;
  const heads = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: ring * Math.cos(a), y: ring * Math.sin(a) };
  });
  return { heads, headR: Math.min(0.3, ring * Math.sin(Math.PI / n) * 0.85) };
}

const ring = (x: number, y: number, r: number): Prim => ({ t: 'circle', x, y, r, line: 'hair' });

export function lightPlan(spec: LightSpec, { w, d }: GrammarDims, ctx: GrammarContext): Prim[] {
  const r = Math.min(w, d) / 2;
  const cx = w / 2;
  const cy = d / 2;
  switch (spec.form) {
    case 'downlight':
      // The trim ring and the lens inside it.
      return [ring(cx, cy, r), ring(cx, cy, r * 0.6)];
    case 'surface':
      // Utanpåliggande: the body's edge doubled (a rim, not a trim) and a wide lens.
      return [ring(cx, cy, r), ring(cx, cy, r * 0.85), ring(cx, cy, r * 0.8)];
    case 'spot': {
      // One spot, or a puck: the round plate and a ring for each head in it.
      const { heads, headR } = puckHeads(spotHeads(ctx.spots));
      return [ring(cx, cy, r), ...heads.map((p) => ring(cx + p.x * r, cy + p.y * r, r * headR))];
    }
    case 'pendant':
      // A long bar over the table is its own outline; any other shade is round. The canopy the cord hangs from.
      if (ctx.lampShade === 'linear') return [{ t: 'rect', x: 0, y: 0, w, h: d, r: Math.min(d / 2, 10), line: 'hair' }, ring(cx, cy, Math.min(r * 0.4, 20))];
      return [ring(cx, cy, r), ring(cx, cy, Math.min(r * 0.2, 40))];
    case 'ceiling':
      return [ring(cx, cy, r), ring(cx, cy, r * 0.7)];
    case 'track': {
      const n = spotsOnTrack(w, ctx.spots);
      const head = Math.min(35, d * 0.7, w / n / 2.5);
      const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: d, r: Math.min(d / 2, 10), line: 'hair' }];
      for (let i = 0; i < n; i++) out.push(ring((w * (i + 0.5)) / n, cy, head));
      return out;
    }
    case 'strip':
      // The bar along the wall, its diffuser toward the room.
      return [
        { t: 'rect', x: 0, y: 0, w, h: d, r: Math.min(10, d * 0.2), line: 'hair' },
        seg(w * 0.04, d * 0.7, w * 0.96, d * 0.7),
      ];
    case 'wall':
      // The back plate on the wall and the shade standing out from it.
      return [
        { t: 'rect', x: 0, y: 0, w, h: d, r: Math.min(12, d * 0.2), line: 'hair' },
        seg(w * 0.2, Math.min(15, d * 0.2), w * 0.8, Math.min(15, d * 0.2)),
      ];
  }
}

/** A dome seen from the side: a half ellipse open downwards, as points. */
function domeOutline(cx: number, top: number, r: number, h: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI - (Math.PI * i) / 16;
    pts.push(cx + r * Math.cos(a), top + h - h * Math.sin(a));
  }
  return pts;
}

/** A bell's half-width at `f` of the way down (0 the neck, 1 the rim), as a share of its full width: a round shoulder, then a flared rim. */
export const bellHalf = (f: number) => 0.5 * (0.12 + 0.68 * Math.pow(Math.sin((f * Math.PI) / 2), 0.6) + 0.2 * f ** 4);

/** A bell seen from the side, as points: down its left side and up its right. */
function bellOutline(cx: number, top: number, w: number, h: number): number[] {
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  return [...steps.flatMap((f) => [cx - w * bellHalf(f), top + h * f]), ...[...steps].reverse().flatMap((f) => [cx + w * bellHalf(f), top + h * f])];
}

/** Under a shade: a trapezoid, narrow at the top. */
const shade = (x: number, y: number, topW: number, botW: number, h: number): Prim => ({
  t: 'poly',
  pts: [x - topW / 2, y, x + topW / 2, y, x + botW / 2, y + h, x - botW / 2, y + h],
  closed: true,
  line: 'outline',
  fill: 'paper',
});

export function lightElevation(spec: LightSpec, { w, d: h }: GrammarDims, ctx: GrammarContext): Prim[] {
  const cx = w / 2;
  switch (spec.form) {
    case 'downlight': {
      // Recessed: only the trim shows under the ceiling; the can above it is hidden.
      const trim = Math.min(12, h * 0.2);
      return [
        { t: 'rect', x: 0, y: h - trim, w, h: trim, line: 'outline', fill: 'paper' },
        { t: 'rect', x: w * 0.15, y: 0, w: w * 0.7, h: h - trim, line: 'hidden' },
      ];
    }
    case 'surface':
      // Utanpåliggande: the whole body hangs under the ceiling, rounded at the bottom edge.
      return [{ t: 'rect', x: 0, y: 0, w, h, r: Math.min(8, h / 3), line: 'outline', fill: 'paper' }];
    case 'spot': {
      const n = spotHeads(ctx.spots);
      if (n > 1) {
        // A puck from the side: the round plate flat under the ceiling, its heads hanging in a row under it.
        const plate = Math.min(30, h * 0.25);
        const { heads, headR } = puckHeads(n);
        const r = w / 2;
        const xs = [...new Set(heads.map((p) => Math.round(p.x * 1000) / 1000))].sort((a, b) => a - b);
        return [
          { t: 'rect', x: 0, y: 0, w, h: plate, r: Math.min(8, plate / 2), line: 'outline', fill: 'paper' },
          ...xs.map((x): Prim => ({ t: 'rect', x: cx + x * r - r * headR, y: plate, w: 2 * r * headR, h: h - plate, r: 6, line: 'outline', fill: 'paper' })),
        ];
      }
      const plate = Math.min(12, h * 0.1);
      const head = h * 0.55;
      return [
        { t: 'rect', x: w * 0.25, y: 0, w: w * 0.5, h: plate, line: 'outline', fill: 'paper' },
        seg(cx, plate, cx, h - head, 'outline'),
        { t: 'rect', x: w * 0.15, y: h - head, w: w * 0.7, h: head, r: 6, line: 'outline', fill: 'paper' },
      ];
    }
    case 'track': {
      const rail = Math.min(30, h * 0.2);
      const n = spotsOnTrack(w, ctx.spots);
      const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h: rail, line: 'outline', fill: 'paper' }];
      const headW = Math.min(70, w / n / 2);
      for (let i = 0; i < n; i++) {
        const x = (w * (i + 0.5)) / n;
        out.push(seg(x, rail, x, rail + (h - rail) * 0.3, 'outline'));
        out.push({ t: 'rect', x: x - headW / 2, y: rail + (h - rail) * 0.3, w: headW, h: (h - rail) * 0.7, r: 6, line: 'outline', fill: 'paper' });
      }
      return out;
    }
    case 'strip':
      // A light bar seen from the room: the bar and the lit line along it.
      return [
        { t: 'rect', x: 0, y: 0, w, h, r: Math.min(h / 2, 12), line: 'outline', fill: 'paper' },
        seg(w * 0.05, h * 0.65, w * 0.95, h * 0.65),
      ];
    case 'wall': {
      const plateW = Math.min(w * 0.5, 80);
      return [
        { t: 'rect', x: cx - plateW / 2, y: 0, w: plateW, h, r: 6, line: 'outline', fill: 'paper' },
        shade(cx, h * 0.15, w * 0.6, w, h * 0.6),
      ];
    }
    case 'pendant':
    case 'ceiling': {
      const canopy = Math.min(15, h * 0.12);
      const look = ctx.lampShade ?? 'cone';
      if (look === 'plafond') {
        // Flat under the ceiling: an opal disc seen from the side.
        return [{ t: 'rect', x: 0, y: 0, w, h: Math.min(h, 120), r: Math.min(40, h * 0.3), line: 'outline', fill: 'paper' }];
      }
      const top = h * 0.3;
      const body = h - top;
      const head: Prim =
        look === 'globe'
          ? { t: 'ellipse', x: cx, y: top + body / 2, rx: w / 2, ry: body / 2, line: 'outline', fill: 'paper' }
          : look === 'dome'
            ? { t: 'poly', pts: domeOutline(cx, top, w / 2, body), closed: true, line: 'outline', fill: 'paper' }
            : look === 'drum'
              ? { t: 'rect', x: 0, y: top + body * 0.15, w, h: body * 0.7, line: 'outline', fill: 'paper' }
              : look === 'triangle'
                ? shade(cx, top, Math.min(30, w * 0.08), w, body)
                : look === 'bell'
                  ? { t: 'poly', pts: bellOutline(cx, top, w, body), closed: true, line: 'outline', fill: 'paper' }
                  : look === 'saucer'
                    ? shade(cx, top + body * 0.6, w * 0.3, w, body * 0.4)
                    : look === 'tube' || look === 'linear'
                      ? { t: 'rect', x: look === 'tube' ? cx - Math.min(w, 140) / 2 : 0, y: top, w: look === 'tube' ? Math.min(w, 140) : w, h: body, r: 4, line: 'outline', fill: 'paper' }
                      : shade(cx, top, w * 0.4, w, body);
      return [
        { t: 'rect', x: cx - Math.min(w * 0.3, 60), y: 0, w: Math.min(w * 0.6, 120), h: canopy, line: 'outline', fill: 'paper' },
        seg(cx, canopy, cx, top, 'hair'),
        head,
      ];
    }
  }
}
