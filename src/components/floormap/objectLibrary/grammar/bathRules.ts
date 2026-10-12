/**
 * Bathroom rules: porcelain in tone, the shower floor open, taps and drains as
 * hairlines. Same contract as `rules.ts` — first prim is the silhouette.
 */

import { box, seg } from './prims';
import type { GrammarDims, Prim } from './types';

export type BathKind = 'toilet' | 'basin' | 'bathtub' | 'shower' | 'drain';

/** A tap rising from y = 0 (the object's top) and turning out over it. */
const tap = (x: number, rise: number, reach: number): Prim => ({
  t: 'poly', pts: [x, 0, x, -rise, x + reach, -rise, x + reach, -rise + Math.min(30, rise * 0.3)], line: 'outline',
});

export function bathPlan(kind: BathKind, { w, d }: GrammarDims): Prim[] {
  switch (kind) {
    case 'toilet': {
      // Bowl first, cistern drawn over its back so the two read as one piece.
      const cistern = Math.min(180, d * 0.28);
      const top = cistern * 0.6;
      const ry = (d - top) / 2;
      const rx = w * 0.46;
      return [
        { t: 'ellipse', x: w / 2, y: top + ry, rx, ry, line: 'outline', fill: 'tone' },
        { t: 'ellipse', x: w / 2, y: top + ry + ry * 0.12, rx: rx * 0.68, ry: ry * 0.66, line: 'hair', fill: 'paper' },
        box(w, cistern, { r: Math.min(20, cistern * 0.15) }),
      ];
    }
    case 'basin': {
      const back = Math.min(90, d * 0.2);
      const ry = (d - back) * 0.4;
      return [
        box(w, d, { r: Math.min(60, w * 0.12, d * 0.15) }),
        { t: 'ellipse', x: w / 2, y: back + ry + (d - back) * 0.06, rx: w * 0.36, ry, line: 'hair', fill: 'paper' },
        { t: 'circle', x: w / 2, y: back + ry * 1.15, r: Math.min(18, w * 0.03), line: 'hair' },
        { t: 'circle', x: w / 2, y: back / 2, r: Math.min(16, back * 0.3), line: 'hair' },
      ];
    }
    case 'bathtub': {
      const rim = Math.min(70, w * 0.05, d * 0.1);
      const iw = w - 2 * rim;
      const ih = d - 2 * rim;
      return [
        box(w, d, { r: Math.min(12, rim) }),
        { t: 'rect', x: rim, y: rim, w: iw, h: ih, r: Math.min(ih * 0.45, 260), line: 'hair', fill: 'paper' },
        { t: 'circle', x: rim + Math.min(120, iw * 0.1), y: d / 2, r: Math.min(22, ih * 0.05), line: 'hair' },
        { t: 'circle', x: rim / 2, y: d / 2, r: Math.min(18, rim * 0.35), line: 'hair' },
      ];
    }
    case 'shower': {
      const drain = Math.min(60, w * 0.07, d * 0.07);
      const glass = Math.min(10, d * 0.02);
      return [
        { t: 'rect', x: 0, y: 0, w, h: d, line: 'outline' },
        seg(0, 0, w, d),
        seg(w, 0, 0, d),
        { t: 'rect', x: w / 2 - drain, y: d / 2 - drain, w: 2 * drain, h: 2 * drain, line: 'hair', fill: 'paper' },
        { t: 'rect', x: 0, y: d - glass, w, h: glass, line: 'hair', fill: 'paper' },
      ];
    }
    case 'drain': {
      const r = Math.min(w, d) * 0.34;
      return [
        box(w, d),
        { t: 'circle', x: w / 2, y: d / 2, r, line: 'hair', fill: 'paper' },
        seg(w / 2 - r * 0.7, d / 2, w / 2 + r * 0.7, d / 2),
        seg(w / 2, d / 2 - r * 0.7, w / 2, d / 2 + r * 0.7),
      ];
    }
  }
}

export function bathElevation(kind: BathKind, { w, d: h }: GrammarDims): Prim[] {
  switch (kind) {
    case 'toilet': {
      const m = Math.min(30, w * 0.08);
      const seatY = h * 0.5;
      const seatH = Math.min(40, h * 0.05);
      return [
        {
          t: 'poly',
          pts: [m, seatY, w - m, seatY, w - m, seatY + seatH * 2, w * 0.7, h, w * 0.3, h, m, seatY + seatH * 2],
          closed: true, line: 'outline', fill: 'tone',
        },
        { t: 'rect', x: m * 0.5, y: seatY - seatH, w: w - m, h: seatH, r: seatH / 2, line: 'outline', fill: 'tone' },
        { t: 'rect', x: m * 1.5, y: h * 0.08, w: w - 3 * m, h: seatY - seatH - h * 0.08, r: 10, line: 'outline', fill: 'tone' },
        { t: 'rect', x: w / 2 - 35, y: h * 0.08 - 10, w: 70, h: 10, line: 'hair' },
      ];
    }
    case 'basin': {
      const rim = Math.min(30, h * 0.2);
      return [
        {
          t: 'poly',
          pts: [0, 0, w, 0, w, rim, w * 0.82, h, w * 0.18, h, 0, rim],
          closed: true, line: 'outline', fill: 'tone',
        },
        seg(0, rim, w, rim),
        tap(w / 2, Math.min(160, w * 0.25), Math.min(110, w * 0.18)),
      ];
    }
    case 'bathtub': {
      const rim = Math.min(50, h * 0.1);
      return [
        box(w, h),
        seg(0, rim, w, rim),
        tap(Math.min(150, w * 0.1), Math.min(200, h * 0.35), Math.min(120, w * 0.08)),
      ];
    }
    case 'shower': {
      // Glass screen seen from the room: an open frame, a riser with its head
      // and mixer, two short reflection strokes on the glass.
      const x = w / 2;
      const headY = h * 0.1;
      const mixY = h * 0.55;
      const g = Math.min(w, h) * 0.12;
      return [
        { t: 'rect', x: 0, y: 0, w, h, line: 'outline' },
        seg(x, headY, x, mixY),
        { t: 'rect', x: x - 70, y: headY - 12, w: 140, h: 24, r: 12, line: 'hair', fill: 'paper' },
        { t: 'rect', x: x - 60, y: mixY, w: 120, h: 50, r: 6, line: 'hair', fill: 'paper' },
        seg(w * 0.72, h * 0.2, w * 0.72 + g, h * 0.2 - g),
        seg(w * 0.72, h * 0.2 + g * 0.5, w * 0.72 + g * 0.6, h * 0.2 - g * 0.1),
      ];
    }
    case 'drain':
      return [box(w, h)];
  }
}
