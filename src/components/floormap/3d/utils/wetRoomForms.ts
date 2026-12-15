/**
 * The wet room's objects as forms, not boxes (F121 "badkar som låda i 3D";
 * object-host-ceiling-and-bath step 4): the tub as a tub, the basin as a bowl,
 * the WC as a bowl on its frame, the shower as a tray behind glass, the towel
 * rail as its rungs. Plain extrusions out of the same plan shape the grammar
 * draws (bathRules.ts), hairline edges, no textures.
 *
 * Pure: an object's size in, parts out, in the object's own frame in mm —
 * x along its width (0 the middle), y up from its underside, z toward its
 * front (−d/2 the wall, +d/2 the room). ObjectMesh draws them.
 */

import { basinBowl, rungsFor, type BathSpec } from '../../objectLibrary/grammar/bathRules';

export interface Pt {
  x: number;
  z: number;
}

/** What a part is made of: the body's own tint, the white of a bowl's inside, the dark of a drain, glass. */
export type Surface = 'body' | 'inner' | 'dark' | 'glass' | 'mirror' | 'glow';

export type WetPart =
  /** An outline (with holes) extruded up from y0, h tall. */
  | { t: 'slab'; outline: Pt[]; holes: Pt[][]; y0: number; h: number; surface: Surface }
  /** A bowl: half an ellipsoid hanging down from y (its rim), open at the top. */
  | { t: 'bowl'; x: number; z: number; rx: number; rz: number; y: number; depth: number }
  /** A round bar from one point to another (a stile, a rung, a tap, a riser). */
  | { t: 'tube'; from: [number, number, number]; to: [number, number, number]; r: number; surface: Surface }
  /** A box, centred at (x, y, z). */
  | { t: 'block'; x: number; y: number; z: number; w: number; h: number; d: number; surface: Surface }
  /** An elliptic column from y0, h tall; `taper` < 1 narrows it toward the bottom (a WC's bowl). */
  | { t: 'column'; x: number; z: number; rx: number; rz: number; y0: number; h: number; taper: number; surface: Surface }
  /** An extractor's canopy from y0, h tall: w × d at the bottom, tw × td at the top, both against the back wall. */
  | { t: 'canopy'; w: number; d: number; tw: number; td: number; y0: number; h: number; surface: Surface }
  /** The wall view's front painted on a plane over the room-facing side (a built-in tub's tiles). */
  | { t: 'front'; w: number; h: number; y0: number; z: number };

const ARC = 32;

/** An ellipse's outline, centred at (cx, cz). */
export function ellipsePts(cx: number, cz: number, rx: number, rz: number, n = ARC * 2): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return { x: cx + rx * Math.cos(a), z: cz + rz * Math.sin(a) };
  });
}

/** A rectangle w × d with rounded corners r, centred at (cx, cz). */
export function roundedRectPts(w: number, d: number, r: number, cx = 0, cz = 0): Pt[] {
  const rr = Math.max(0, Math.min(r, w / 2, d / 2));
  if (rr < 0.5) return [{ x: cx - w / 2, z: cz - d / 2 }, { x: cx + w / 2, z: cz - d / 2 }, { x: cx + w / 2, z: cz + d / 2 }, { x: cx - w / 2, z: cz + d / 2 }];
  const out: Pt[] = [];
  const corners: [number, number, number][] = [
    [cx + w / 2 - rr, cz - d / 2 + rr, -Math.PI / 2],
    [cx + w / 2 - rr, cz + d / 2 - rr, 0],
    [cx - w / 2 + rr, cz + d / 2 - rr, Math.PI / 2],
    [cx - w / 2 + rr, cz - d / 2 + rr, Math.PI],
  ];
  const steps = 8;
  for (const [x, z, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (Math.PI / 2) * (i / steps);
      out.push({ x: x + rr * Math.cos(a), z: z + rr * Math.sin(a) });
    }
  }
  return out;
}

/** The tap on a basin's back deck: a short riser and a spout toward the bowl. */
function tapParts(z: number, y: number, rise: number, reach: number): WetPart[] {
  return [
    { t: 'tube', from: [0, y, z], to: [0, y + rise, z], r: 14, surface: 'body' },
    { t: 'tube', from: [0, y + rise, z], to: [0, y + rise, z + reach], r: 10, surface: 'body' },
  ];
}

/** A basin's bowl in the basin's own frame. */
export function bowlOf(w: number, d: number): { x: number; z: number; rx: number; rz: number; back: number } {
  const b = basinBowl({ w, d });
  return { x: b.x - w / 2, z: b.y - d / 2, rx: b.rx, rz: b.ry, back: b.back };
}

export interface WetFormOptions {
  /** Set down into the top under it: the bowl hangs this deep below the basin's underside. */
  insetBowlMM?: number;
}

/** The parts of a wet-room object of w × d × h mm, or null when it keeps its box (a mirror, a flush plate, a drain). */
export function wetRoomParts(spec: BathSpec, w: number, d: number, h: number, opts: WetFormOptions = {}): WetPart[] | null {
  switch (spec.kind) {
    case 'basin': {
      const bowl = bowlOf(w, d);
      const deckZ = -d / 2 + bowl.back / 2;
      const hole = [ellipsePts(bowl.x, bowl.z, bowl.rx, bowl.rz)];
      if (opts.insetBowlMM && opts.insetBowlMM > 0) {
        // In the vanity's top: a thin rim on the top, the bowl down in the vanity, the tap behind.
        const rim = 10;
        return [
          // Half a millimetre proud of the top, so the two faces never fight.
          { t: 'slab', outline: roundedRectPts(w, d, Math.min(20, w * 0.05)), holes: hole, y0: 0.5, h: rim, surface: 'body' },
          { t: 'bowl', x: bowl.x, z: bowl.z, rx: bowl.rx, rz: bowl.rz, y: rim, depth: opts.insetBowlMM + rim },
          ...tapParts(deckZ, rim, Math.min(150, h * 0.75), Math.min(110, bowl.rz)),
        ];
      }
      // Hung on the wall (or standing on a top): a rim with the bowl's belly under it.
      const rim = Math.min(40, h * 0.25);
      return [
        { t: 'slab', outline: roundedRectPts(w, d, Math.min(60, w * 0.12, d * 0.15)), holes: hole, y0: h - rim, h: rim, surface: 'body' },
        { t: 'bowl', x: bowl.x, z: bowl.z, rx: bowl.rx, rz: bowl.rz, y: h, depth: h * 0.8 },
        ...tapParts(deckZ, h, 140, Math.min(110, bowl.rz)),
      ];
    }
    case 'toilet': {
      const seatH = Math.min(30, h * 0.1);
      if (spec.wallHung) {
        // The bowl on its frame, hung free of the floor; the cistern is in the wall.
        const plate = Math.min(60, d * 0.12);
        const rz = (d - plate) / 2;
        const rx = w * 0.46;
        const cz = -d / 2 + plate + rz;
        return [
          { t: 'block', x: 0, y: h / 2, z: -d / 2 + plate / 2, w: w * 0.8, h: h * 0.9, d: plate, surface: 'body' },
          { t: 'column', x: 0, z: cz, rx, rz, y0: 0, h: h - seatH, taper: 0.7, surface: 'body' },
          { t: 'slab', outline: ellipsePts(0, cz, rx * 1.02, rz * 1.02), holes: [ellipsePts(0, cz + rz * 0.12, rx * 0.68, rz * 0.66)], y0: h - seatH, h: seatH, surface: 'body' },
          { t: 'bowl', x: 0, z: cz + rz * 0.12, rx: rx * 0.68, rz: rz * 0.66, y: h - seatH + 1, depth: (h - seatH) * 0.7 },
        ];
      }
      // On the floor: the bowl rising to the seat, the cistern behind it to the lid.
      const cistern = Math.min(180, d * 0.28);
      const top = cistern * 0.6;
      const rz = (d - top) / 2;
      const rx = w * 0.46;
      const cz = -d / 2 + top + rz;
      const seatY = h * 0.5;
      return [
        { t: 'column', x: 0, z: cz, rx, rz, y0: 0, h: seatY - seatH, taper: 0.62, surface: 'body' },
        { t: 'slab', outline: ellipsePts(0, cz, rx * 1.02, rz * 1.02), holes: [ellipsePts(0, cz + rz * 0.12, rx * 0.68, rz * 0.66)], y0: seatY - seatH, h: seatH, surface: 'body' },
        { t: 'bowl', x: 0, z: cz + rz * 0.12, rx: rx * 0.68, rz: rz * 0.66, y: seatY - seatH + 1, depth: (seatY - seatH) * 0.6 },
        { t: 'block', x: 0, y: seatY + (h - seatY) / 2 - 10, z: -d / 2 + cistern / 2, w, h: h - seatY + 20, d: cistern, surface: 'body' },
      ];
    }
    case 'bathtub': {
      // A tub, not a box: the rim round an inner basin with rounded ends, its floor down in it.
      const rim = Math.min(70, w * 0.05, d * 0.1);
      const iw = w - 2 * rim;
      const id = d - 2 * rim;
      const ir = Math.min(id * 0.45, 260);
      const floor = Math.min(120, h * 0.22);
      const inner = roundedRectPts(iw, id, ir);
      const parts: WetPart[] = [
        { t: 'slab', outline: roundedRectPts(w, d, spec.builtIn ? 0 : Math.min(40, rim)), holes: [inner], y0: 0, h, surface: 'body' },
        { t: 'slab', outline: inner, holes: [], y0: 0, h: floor, surface: 'inner' },
        { t: 'slab', outline: ellipsePts(-iw / 2 + Math.min(120, iw * 0.1), 0, 22, 22, 24), holes: [], y0: floor, h: 1, surface: 'dark' },
      ];
      // Built in: the tiled front with its hatch, as the wall view draws it.
      if (spec.builtIn) parts.push({ t: 'front', w, h, y0: 0, z: d / 2 });
      return parts;
    }
    case 'shower': {
      // The tray on the floor with its drain, the glass screen at the front, the riser on the wall.
      const tray = 25;
      const glass = 8;
      const drain = Math.min(60, w * 0.07, d * 0.07);
      const back = -d / 2 + 40;
      const riserTop = Math.min(h - 50, 2050);
      return [
        { t: 'slab', outline: roundedRectPts(w, d, 0), holes: [roundedRectPts(2 * drain, 2 * drain, 0)], y0: 0, h: tray, surface: 'inner' },
        { t: 'block', x: 0, y: tray - 4, z: 0, w: 2 * drain, h: 4, d: 2 * drain, surface: 'dark' },
        { t: 'block', x: 0, y: tray + (h - tray) / 2, z: d / 2 - glass / 2, w, h: h - tray, d: glass, surface: 'glass' },
        { t: 'tube', from: [0, 950, back], to: [0, riserTop, back], r: 12, surface: 'body' },
        { t: 'block', x: 0, y: 1000, z: back + 10, w: 140, h: 50, d: 60, surface: 'body' },
        { t: 'tube', from: [0, riserTop, back], to: [0, riserTop, back + 220], r: 10, surface: 'body' },
        { t: 'column', x: 0, z: back + 220, rx: 110, rz: 110, y0: riserTop - 18, h: 16, taper: 1, surface: 'body' },
      ];
    }
    case 'towelRail': {
      // Two stiles and a rung per ~120 mm, standing off the wall on four brackets.
      const s = Math.min(28, w * 0.07);
      const bar = Math.min(20, h * 0.03);
      const n = rungsFor(h);
      const z = d / 2 - s / 2;
      const xs = [-w / 2 + s / 2, w / 2 - s / 2];
      const parts: WetPart[] = xs.map((x) => ({ t: 'tube', from: [x, 0, z], to: [x, h, z], r: s / 2, surface: 'body' }) as WetPart);
      const step = (h - 2 * s) / (n - 1);
      for (let i = 0; i < n; i++) {
        const y = h - (s + i * step);
        parts.push({ t: 'tube', from: [xs[0], y, z], to: [xs[1], y, z], r: bar / 2, surface: 'body' });
      }
      for (const x of xs) for (const y of [s * 2, h - s * 2]) parts.push({ t: 'tube', from: [x, y, -d / 2], to: [x, y, z], r: 7, surface: 'body' });
      return parts;
    }
    case 'showerSet': {
      // The riser rail on the wall, the hand shower in its slider, the mixer at the bottom.
      const mixH = Math.min(70, h * 0.08);
      const z = -d / 2 + 20;
      return [
        { t: 'tube', from: [0, mixH, z], to: [0, h, z], r: 12, surface: 'body' },
        { t: 'block', x: 0, y: mixH / 2, z: z + 15, w, h: mixH, d: 50, surface: 'body' },
        { t: 'tube', from: [0, h * 0.82, z + 25], to: [0, h * 0.82 - 160, z + 55], r: 14, surface: 'body' },
        { t: 'column', x: 0, z: z + 60, rx: 50, rz: 50, y0: h * 0.82 - 10, h: 22, taper: 1, surface: 'body' },
      ];
    }
    case 'rainShower': {
      // An arm from the wall, the flat round head at its end.
      const r = Math.min(w / 2, d / 2);
      const headH = Math.min(25, h * 0.25);
      const armY = h - 15;
      return [
        { t: 'tube', from: [0, armY, -d / 2], to: [0, armY, d / 2 - r], r: 10, surface: 'body' },
        { t: 'tube', from: [0, armY, d / 2 - r], to: [0, headH, d / 2 - r], r: 8, surface: 'body' },
        { t: 'column', x: 0, z: d / 2 - r, rx: r, rz: r, y0: 0, h: headH, taper: 1, surface: 'body' },
      ];
    }
    case 'mirror': {
      // A thin back on the wall, the glass in front of it inside a hairline edge; a lit one its light strip along the top.
      const frame = Math.min(12, w * 0.03, h * 0.03);
      const glass = Math.min(6, d * 0.3);
      const parts: WetPart[] = [
        { t: 'block', x: 0, y: h / 2, z: -glass / 2, w, h, d: d - glass, surface: 'body' },
        { t: 'block', x: 0, y: h / 2, z: d / 2 - glass / 2, w: w - 2 * frame, h: h - 2 * frame, d: glass, surface: 'mirror' },
      ];
      if (spec.lit) {
        const strip = Math.min(40, h * 0.06);
        const top = Math.min(30, h * 0.04);
        parts.push({ t: 'block', x: 0, y: h - top - strip / 2, z: d / 2 + 2, w: w * 0.8, h: strip, d: 4, surface: 'glow' });
      }
      return parts;
    }
    default:
      return null;
  }
}

/**
 * The top of a unit with basins set into it (a vanity): its body to under the
 * bowls, and the top layer with a hole for each bowl. Holes in the unit's own
 * frame, as `wetRoomParts` gives the basins.
 */
export function topWithBasins(w: number, d: number, h: number, holes: { x: number; z: number; rx: number; rz: number }[], cutMM: number): WetPart[] {
  const cut = Math.max(1, Math.min(cutMM, h - 1));
  return [
    { t: 'block', x: 0, y: (h - cut) / 2, z: 0, w, h: h - cut, d, surface: 'body' },
    { t: 'slab', outline: roundedRectPts(w, d, 0), holes: holes.map((o) => ellipsePts(o.x, o.z, o.rx, o.rz)), y0: h - cut, h: cut, surface: 'body' },
  ];
}
