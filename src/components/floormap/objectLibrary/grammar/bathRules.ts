/**
 * Bathroom rules: porcelain in tone, the shower floor open, taps and drains as
 * hairlines. Same contract as `rules.ts` — first prim is the silhouette.
 */

import { box, seg, sheet } from './prims';
import type { GrammarDims, GrammarSpec, Prim } from './types';

export const BATH_KINDS = [
  'toilet', 'basin', 'bathtub', 'shower', 'drain', 'towelRail', 'showerSet', 'rainShower', 'mirror', 'flushPlate',
] as const;
export type BathKind = (typeof BATH_KINDS)[number];
export type BathSpec = Extract<GrammarSpec, { kind: BathKind }>;
export const isBathSpec = (spec: GrammarSpec): spec is BathSpec => (BATH_KINDS as readonly string[]).includes(spec.kind);

/** Rungs on a towel rail: one per ~120 mm, never fewer than three. */
export const rungsFor = (h: number) => Math.max(3, Math.round(h / 120));

/**
 * A basin's bowl seen from above, mm from its top-left (y = 0 the wall): the
 * plan draws it, 3D sinks it, so the two cannot disagree. `back` is the deck
 * behind the bowl where the tap stands.
 */
export function basinBowl({ w, d }: GrammarDims): { x: number; y: number; rx: number; ry: number; back: number } {
  const back = Math.min(90, d * 0.2);
  const ry = (d - back) * 0.4;
  return { x: w / 2, y: back + ry + (d - back) * 0.06, rx: w * 0.36, ry, back };
}

/** A tap rising from y = 0 (the object's top) and turning out over it. */
const tap = (x: number, rise: number, reach: number): Prim => ({
  t: 'poly', pts: [x, 0, x, -rise, x + reach, -rise, x + reach, -rise + Math.min(30, rise * 0.3)], line: 'outline',
});

export function bathPlan(spec: BathSpec, { w, d }: GrammarDims): Prim[] {
  switch (spec.kind) {
    case 'toilet': {
      if (spec.wallHung) {
        // Bowl on its frame: a short mounting plate against the wall, no cistern
        // (it is in the wall, behind the flush plate).
        const plate = Math.min(60, d * 0.12);
        const ry = (d - plate) / 2;
        const rx = w * 0.46;
        return [
          { t: 'ellipse', x: w / 2, y: plate + ry, rx, ry, line: 'outline', fill: 'tone' },
          { t: 'ellipse', x: w / 2, y: plate + ry + ry * 0.12, rx: rx * 0.68, ry: ry * 0.66, line: 'hair', fill: 'paper' },
          box(w * 0.8, plate, { x: w * 0.1, r: Math.min(10, plate * 0.2) }),
        ];
      }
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
      const bowl = basinBowl({ w, d });
      return [
        // Set into a top: its rim is a thin ring, square to the top it lies in.
        box(w, d, { r: spec.inset ? Math.min(20, w * 0.05) : Math.min(60, w * 0.12, d * 0.15) }),
        { t: 'ellipse', x: bowl.x, y: bowl.y, rx: bowl.rx, ry: bowl.ry, line: 'hair', fill: 'paper' },
        { t: 'circle', x: w / 2, y: bowl.back + bowl.ry * 1.15, r: Math.min(18, w * 0.03), line: 'hair' },
        { t: 'circle', x: w / 2, y: bowl.back / 2, r: Math.min(16, bowl.back * 0.3), line: 'hair' },
      ];
    }
    case 'bathtub': {
      const rim = Math.min(70, w * 0.05, d * 0.1);
      const iw = w - 2 * rim;
      const ih = d - 2 * rim;
      return [
        // Built in: square to the walls and the tiled front, no rounded corners.
        box(w, d, { r: spec.builtIn ? 0 : Math.min(12, rim) }),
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
    case 'towelRail': {
      // From above: the two stiles and the front rung between them.
      const s = Math.min(30, w * 0.08, d * 0.5);
      return [
        sheet(w, d),
        { t: 'circle', x: s, y: d / 2, r: s * 0.7, line: 'hair' },
        { t: 'circle', x: w - s, y: d / 2, r: s * 0.7, line: 'hair' },
      ];
    }
    case 'showerSet': {
      const r = Math.min(w, d) * 0.3;
      return [sheet(w, d), { t: 'circle', x: w / 2, y: d / 2, r, line: 'hair' }];
    }
    case 'rainShower': {
      // The head at the room end of its arm; the arm runs back to the wall.
      const r = Math.min(w / 2, d / 2);
      return [
        { t: 'circle', x: w / 2, y: d - r, r, line: 'outline' },
        seg(w / 2, 0, w / 2, d - 2 * r),
        { t: 'circle', x: w / 2, y: d - r, r: r * 0.7, line: 'hair' },
      ];
    }
    case 'mirror':
      // A hairline box on paper with the glass as a second line toward the
      // room: a 30 mm box alone reads as a stroke (Carl 2026-10-13).
      return [sheet(w, d, { line: 'hair' }), seg(0, d * 0.6, w, d * 0.6)];
    case 'flushPlate':
      return [box(w, d)];
  }
}

/**
 * Bath fittings that hang above the plan's cut plane: the rain shower keeps
 * its round head and the mirror its glass line (dashed), the rest fall back
 * to the dashed box.
 */
export function bathOverheadPlan(spec: BathSpec, dims: GrammarDims): Prim[] | null {
  if (spec.kind !== 'rainShower' && spec.kind !== 'mirror') return null;
  return bathPlan(spec, dims).map((p) => ({ ...p, line: 'hidden' as const }));
}

export function bathElevation(spec: BathSpec, { w, d: h }: GrammarDims): Prim[] {
  switch (spec.kind) {
    case 'toilet': {
      if (spec.wallHung) {
        // Seen from the front, hanging free: seat on top, the bowl narrowing to
        // the wall, the floor visible under it.
        const m = Math.min(20, w * 0.06);
        const seatH = Math.min(40, h * 0.12);
        return [
          {
            t: 'poly',
            pts: [m, seatH, w - m, seatH, w - m * 1.5, h * 0.55, w * 0.8, h, w * 0.2, h, m * 1.5, h * 0.55],
            closed: true, line: 'outline', fill: 'tone',
          },
          { t: 'rect', x: 0, y: 0, w, h: seatH, r: seatH / 2, line: 'outline', fill: 'tone' },
        ];
      }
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
      if (spec.inset) {
        // Down in the vanity's top: only its rim shows on the top, the tap rising behind it.
        const rimH = Math.min(10, h * 0.1);
        return [
          box(w, rimH, { y: h - rimH, fill: 'paper' }),
          tap(w / 2, Math.min(160, (h - rimH) * 0.85), Math.min(110, w * 0.2)),
        ].map((p) => (p.t === 'poly' ? { ...p, pts: p.pts.map((v, i) => (i % 2 ? v + h - rimH : v)) } : p));
      }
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
      const out: Prim[] = [
        box(w, h),
        seg(0, rim, w, rim),
        tap(Math.min(150, w * 0.1), Math.min(200, h * 0.35), Math.min(120, w * 0.08)),
      ];
      if (spec.builtIn) {
        // The tiled front: a tile course every 200 mm and the access hatch by the drain end.
        for (let y = rim + 200; y < h - 20; y += 200) out.push(seg(0, y, w, y));
        const hw = Math.min(300, w * 0.2);
        const hh = Math.min(200, (h - rim) * 0.5);
        out.push({ t: 'rect', x: Math.min(120, w * 0.08), y: h - hh - Math.min(80, h * 0.15), w: hw, h: hh, line: 'outline', fill: 'paper' });
      }
      return out;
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
    case 'towelRail': {
      const s = Math.min(28, w * 0.07);
      const bar = Math.min(20, h * 0.03);
      const n = rungsFor(h);
      const out: Prim[] = [
        // Silhouette first: the stiles joined by the bottom rung.
        { t: 'poly', pts: [s / 2, 0, s / 2, h, w - s / 2, h, w - s / 2, 0], line: 'hair' },
        { t: 'rect', x: 0, y: 0, w: s, h, r: s / 2, line: 'outline', fill: 'tone' },
        { t: 'rect', x: w - s, y: 0, w: s, h, r: s / 2, line: 'outline', fill: 'tone' },
      ];
      const step = (h - 2 * s) / (n - 1);
      for (let i = 0; i < n; i++) {
        out.push({ t: 'rect', x: s, y: s + i * step - bar / 2, w: w - 2 * s, h: bar, r: bar / 2, line: 'outline', fill: 'tone' });
      }
      return out;
    }
    case 'showerSet': {
      // Riser rail, the hand shower in its slider near the top, the mixer at the bottom.
      const x = w / 2;
      const rail = Math.min(24, w * 0.15);
      const mixH = Math.min(70, h * 0.08);
      const head = Math.min(w * 0.45, 60);
      return [
        { t: 'rect', x: x - rail / 2, y: 0, w: rail, h: h - mixH, r: rail / 2, line: 'outline', fill: 'tone' },
        { t: 'ellipse', x, y: h * 0.12, rx: head, ry: head * 0.55, line: 'outline', fill: 'paper' },
        { t: 'rect', x: 0, y: h - mixH, w, h: mixH, r: mixH / 2, line: 'outline', fill: 'tone' },
      ];
    }
    case 'rainShower': {
      // Seen from the room the arm points at you: its end as a small circle,
      // a short drop to the flat head under it.
      const headH = Math.min(30, h * 0.3);
      const arm = Math.min(14, h * 0.14);
      return [
        { t: 'rect', x: 0, y: h - headH, w, h: headH, r: headH / 2, line: 'outline', fill: 'tone' },
        { t: 'rect', x: w / 2 - arm / 2, y: arm, w: arm, h: h - headH - arm, line: 'outline', fill: 'tone' },
        { t: 'circle', x: w / 2, y: arm, r: arm, line: 'outline', fill: 'tone' },
      ];
    }
    case 'mirror': {
      const out: Prim[] = [
        box(w, h, { fill: 'paper' }),
        // Two short reflection strokes in the corner.
        seg(w * 0.7, h * 0.2, w * 0.82, h * 0.08),
        seg(w * 0.74, h * 0.28, w * 0.86, h * 0.16),
      ];
      if (spec.lit) {
        const strip = Math.min(40, h * 0.06);
        out.push({ t: 'rect', x: w * 0.1, y: Math.min(30, h * 0.04), w: w * 0.8, h: strip, r: strip / 2, line: 'hair', fill: 'tone' });
      }
      return out;
    }
    case 'flushPlate': {
      // Dual flush: a large and a small button side by side.
      const m = Math.min(20, w * 0.08, h * 0.12);
      const gap = Math.min(10, w * 0.04);
      const bw = (w - 2 * m - gap) * 0.62;
      return [
        box(w, h, { r: Math.min(8, h * 0.05) }),
        { t: 'rect', x: m, y: m, w: bw, h: h - 2 * m, r: 6, line: 'hair', fill: 'paper' },
        { t: 'rect', x: m + bw + gap, y: m, w: w - 2 * m - gap - bw, h: h - 2 * m, r: 6, line: 'hair', fill: 'paper' },
      ];
    }
  }
}
