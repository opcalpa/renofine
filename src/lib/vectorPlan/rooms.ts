/**
 * Find walls and rooms in a drawing's line work — geometry only, no AI.
 *
 * An architect draws a wall as two parallel lines a wall-thickness apart. That
 * is the whole signal: pair parallel lines 60–400 mm apart, fill the strip
 * between them, close door-sized gaps between collinear strips, and every
 * enclosed pocket that is left is a room. Furniture, dimensions and text never
 * pair up into wall strips, so they cannot cut a room in pieces.
 *
 * Everything here is in millimetres. The caller converts from page points.
 */

import type { ArcEnds, Segment } from './segments.ts';
import { findFixtures, type Fixture } from './fixtureShapes.ts';
import { doorSwing, type DoorSwing } from './doorSwing.ts';
import { simplifyRing } from './simplifyRing.ts';
import { dropDimensionLines, slidingDoorOpenings, splitChainsAtJambs } from './annotations.ts';
import { Grid, THIN, WALL, OUTSIDE_SEAL_MM, lineQuad, labelRegions, openRegion, outsideMask, traceOutline } from './roomRaster.ts';

export { traceOutline };

/** Floor narrower than this is a strip inside a wall, not floor (see openRegion). */
const SLIVER_MM = 150;

export interface Point {
  x: number;
  y: number;
}

export interface WallStrip {
  /** Centerline, mm. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
  /** Lines run inside this stretch of wall: a window, if the wall faces out. */
  glazed?: boolean;
}

export interface DetectedRoom {
  /** Interior outline, mm, clockwise in canvas space. */
  points: Point[];
  areaMm2: number;
  /** The room's name when the reader already knows it (the picture path grows each room from its name). */
  name?: string;
  /** Outside the facade, open to the outside on most of its edge. */
  kind?: 'balcony';
}

export interface DetectOptions {
  /** Raster resolution for the room fill. 20 mm keeps A1 at 1:20 under 1 M cells. */
  cellMm?: number;
  minWallMm?: number;
  maxWallMm?: number;
  /** A line shorter than this is text, hatching or a dash, never a wall face. */
  minFaceMm?: number;
  /** Gaps up to this between collinear walls are doors and get closed. */
  maxDoorMm?: number;
  minRoomMm2?: number;
  /**
   * A door leaf is at most this many times the opening it swings in. Drawn
   * geometry from a PDF is exact; a raster's round-off lands a little over.
   */
  maxSwingRatio?: number;
  /** A dashed threshold shorter than this is not an opening (and a passage's second edge must reach it). */
  minOpeningMm?: number;
  /** How close a solid wall line must end to a threshold's end to carry on from it. */
  touchMm?: number;
  /**
   * Jamb-to-jamb dashed lines on this layer are doorways without a swing.
   * For callers that draw their own thresholds (the raster pre-step, which
   * applies "a room ends at the wall's line" to every door-sized gap).
   */
  doorwayLayer?: string | null;
  /**
   * Only lines on these layers may pair into walls; the rest stay thin
   * barriers. For callers that know which lines are walls better than the
   * thickness rule does (the raster pre-step measures the ink between a
   * pair: a wall is filled, a cabinet is hollow).
   */
  wallLayers?: string[] | null;
  /** Return the raster too, for the eval's overlay. */
  debug?: boolean;
}

const DEFAULTS: Required<DetectOptions> = {
  cellMm: 20,
  minWallMm: 60,
  maxWallMm: 400,
  minFaceMm: 250,
  maxDoorMm: 1300,
  minRoomMm2: 800_000,
  maxSwingRatio: 1.12,
  minOpeningMm: 400,
  touchMm: 20,
  doorwayLayer: null,
  wallLayers: null,
  debug: false,
};

export function withDefaults(o: DetectOptions = {}): Required<DetectOptions> {
  return { ...DEFAULTS, ...o };
}

export interface Line {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Unit direction, normalized so lines of opposite winding compare equal. */
  ux: number;
  uy: number;
  len: number;
  /** Edge of a small closed loop — a fixture or cabinet, never a wall face. */
  object?: boolean;
  /** Part of any closed subpath. A dash of a dash-dot line never is. */
  closed?: boolean;
  /** That closed subpath: its identity and its sides in mm. */
  loop?: { key: object; minMm: number; maxMm: number };
  layer: string;
}

export function toLine(s: Segment, scale: number): Line | null {
  let ax = s.x1 * scale, ay = s.y1 * scale, bx = s.x2 * scale, by = s.y2 * scale;
  let dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;
  // Canonical direction: pointing right, or straight down.
  if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy < 0)) {
    [ax, ay, bx, by] = [bx, by, ax, ay];
    dx = -dx;
    dy = -dy;
  }
  const object =
    s.loop !== undefined &&
    Math.max(s.loop.w, s.loop.h) * scale < MAX_OBJECT_MM &&
    Math.min(s.loop.w, s.loop.h) * scale > MIN_OBJECT_MM;
  const loop = s.loop && { key: s.loop, minMm: Math.min(s.loop.w, s.loop.h) * scale, maxMm: Math.max(s.loop.w, s.loop.h) * scale };
  return { ax, ay, bx, by, ux: dx / len, uy: dy / len, len, object, closed: s.loop !== undefined, layer: s.layer, ...(loop ? { loop } : {}) };
}

/**
 * A closed loop this size is furniture (bathtub 700×1700, wardrobe 600×2400):
 * wider than any wall both ways, smaller than a room.
 */
const MAX_OBJECT_MM = 2500;
const MIN_OBJECT_MM = 450;

const PARALLEL_COS = Math.cos((1 * Math.PI) / 180);

/**
 * CAD exports often draw a fixture twice: once as a closed outline, once as
 * loose lines on top. The loose copy would pair with the next line into a
 * "wall" through the bathtub. A line lying on an object's edge is that object.
 */
function markObjectCopies(lines: Line[]) {
  const objects = lines.filter((l) => l.object);
  for (const l of lines) {
    if (l.object) continue;
    l.object = objects.some((e) => {
      if (Math.abs(l.ux * e.ux + l.uy * e.uy) < PARALLEL_COS) return false;
      if (Math.abs((l.ax - e.ax) * -e.uy + (l.ay - e.ay) * e.ux) > 3) return false;
      const t0 = (l.ax - e.ax) * e.ux + (l.ay - e.ay) * e.uy;
      const t1 = (l.bx - e.ax) * e.ux + (l.by - e.ay) * e.uy;
      return Math.min(t0, t1) >= -3 && Math.max(t0, t1) <= e.len + 3;
    });
  }
}

/** Strips between paired faces, as quads (4 corners) plus their centerline. */
/** Stretches of [lo, hi] along a where a parallel line runs between a and the face d away. */
function linesBetween(faces: Line[], a: Line, i: number, j: number, d: number, lo: number, hi: number): number[][] {
  const nx = -a.uy, ny = a.ux;
  const [dMin, dMax] = d > 0 ? [10, d - 10] : [d + 10, -10];
  const spans: number[][] = [];
  for (let k = 0; k < faces.length; k++) {
    if (k === i || k === j) continue;
    const c = faces[k];
    if (Math.abs(a.ux * c.ux + a.uy * c.uy) < PARALLEL_COS) continue;
    const off = (c.ax - a.ax) * nx + (c.ay - a.ay) * ny;
    if (off <= dMin || off >= dMax) continue;
    const t0 = (c.ax - a.ax) * a.ux + (c.ay - a.ay) * a.uy;
    const t1 = (c.bx - a.ax) * a.ux + (c.by - a.ay) * a.uy;
    const s0 = Math.max(lo, Math.min(t0, t1)), s1 = Math.min(hi, Math.max(t0, t1));
    if (s1 > s0) spans.push([s0, s1]);
  }
  spans.sort((p, q) => p[0] - q[0]);
  return spans.reduce<number[][]>((acc, sp) => {
    const last = acc[acc.length - 1];
    if (last && sp[0] <= last[1] + 1) last[1] = Math.max(last[1], sp[1]);
    else acc.push([...sp]);
    return acc;
  }, []);
}

export interface FoundStrip {
  quad: Point[];
  strip: WallStrip;
  line: Line;
  partner: Line;
}

/** Shortest stretch of glass lines that can be a window. */
const MIN_GLAZED_MM = 300;

/**
 * The edge of a small compact loop — a toilet (280 × 430), a basin, a
 * cabinet — is furniture, whatever it pairs with. A wall drawn as a loop is
 * long and thin, or L- and T-shaped and then large.
 */
function isCompactLoop(l: Line): boolean {
  return Boolean(l.loop && l.loop.maxMm < COMPACT_LOOP_MM && l.loop.maxMm < 2 * l.loop.minMm);
}
const COMPACT_LOOP_MM = 1000;

/**
 * A wall face meets something at both ends: a corner, a jamb, another wall.
 * A line that stops in mid-air is a shelf, a cistern box or a towel rail.
 */
function anchoredBothEnds(lines: Line[]): Set<Line> {
  const TOUCH = 10;
  const touches = (x: number, y: number, self: Line) =>
    lines.some((m) => {
      if (m === self) return false;
      const vx = x - m.ax, vy = y - m.ay;
      const t = vx * m.ux + vy * m.uy;
      if (t < -TOUCH || t > m.len + TOUCH) return false;
      return Math.abs(vx * -m.uy + vy * m.ux) < TOUCH;
    });
  return new Set(lines.filter((l) => l.len >= 250 && touches(l.ax, l.ay, l) && touches(l.bx, l.by, l)));
}

export function findWallStrips(lines: Line[], o: Required<DetectOptions>): FoundStrip[] {
  // Layers tell walls from furniture where the PDF has them (keepWallLayers);
  // without layers, a face must at least be anchored like a wall.
  const anchored = lines.some((l) => l.layer !== '') ? null : anchoredBothEnds(lines);
  const faces = lines.filter((l) => l.len >= o.minFaceMm && !l.object && (!anchored || anchored.has(l)));
  const out: FoundStrip[] = [];
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i];
    for (let j = i + 1; j < faces.length; j++) {
      const b = faces[j];
      if (a.ux * b.ux + a.uy * b.uy < PARALLEL_COS) continue;
      // Perpendicular offset of b from a's line.
      const nx = -a.uy, ny = a.ux;
      const d = (b.ax - a.ax) * nx + (b.ay - a.ay) * ny;
      const thickness = Math.abs(d);
      if (thickness < o.minWallMm || thickness > o.maxWallMm) continue;
      if (isCompactLoop(a) || isCompactLoop(b)) continue;
      // Overlap along a's direction.
      const ta0 = 0, ta1 = a.len;
      const tb0 = (b.ax - a.ax) * a.ux + (b.ay - a.ay) * a.uy;
      const tb1 = (b.bx - a.ax) * a.ux + (b.by - a.ay) * a.uy;
      const lo = Math.max(ta0, Math.min(tb0, tb1));
      const hi = Math.min(ta1, Math.max(tb0, tb1));
      if (hi - lo < o.minFaceMm) continue;
      const p = (t: number, off: number): Point => ({ x: a.ax + a.ux * t + nx * off, y: a.ay + a.uy * t + ny * off });
      const push = (s0: number, s1: number, glazed: boolean, reachLo: boolean, reachHi: boolean) => {
        // Two faces only overlap up to the inner corner; the square where two
        // walls meet belongs to neither pair. Reach into it, but only as far as
        // the longer face actually goes — never past where the drawing ends.
        const reach = Math.min(thickness * 1.5, 300);
        const lo2 = reachLo ? Math.max(Math.min(ta0, tb0, tb1), s0 - reach) : s0;
        const hi2 = reachHi ? Math.min(Math.max(ta1, tb0, tb1), s1 + reach) : s1;
        const quad = [p(lo2, 0), p(hi2, 0), p(hi2, d), p(lo2, d)];
        const c0 = p(s0, d / 2), c1 = p(s1, d / 2);
        out.push({
          quad,
          strip: { x1: c0.x, y1: c0.y, x2: c1.x, y2: c1.y, thicknessMm: thickness, ...(glazed ? { glazed } : {}) },
          line: a,
          partner: b,
        });
      };
      // A wall is solid between its faces. A parallel line between them over
      // most of the pair is a fixture's edge (bathtub rim, counter) or the
      // glass of a window drawn across a wall whose faces run on unbroken.
      // Keep the pair as wall, and mark the stretch with lines inside as
      // glazed: the plan step decides whether it is a window (it faces out).
      const inner = linesBetween(faces, a, i, j, d, lo, hi);
      const covered = inner.reduce((sum, [s0, s1]) => sum + s1 - s0, 0);
      if (covered <= (hi - lo) * 0.5) {
        push(lo, hi, false, true, true);
        continue;
      }
      let cursor = lo;
      for (const [s0, s1] of inner) {
        if (s0 - cursor >= o.minFaceMm) push(cursor, s0, false, cursor === lo, false);
        if (s1 - s0 >= MIN_GLAZED_MM) push(s0, s1, true, s0 === lo, s1 === hi);
        cursor = s1;
      }
      if (hi - cursor >= o.minFaceMm) push(cursor, hi, false, false, true);
    }
  }
  return out;
}

/**
 * When the drawing is layered, walls live on their own layers. Fixtures on a
 * furniture layer pair up just as well (a basin rim, a bathtub deck), and no
 * thickness rule tells them apart — a stud wall and a tub deck are both
 * 80–100 mm. Which layers carry walls is measured, not looked up by name:
 * offices name layers differently. A layer is a wall layer when it holds a
 * real share of all paired face length; strips from the rest are dropped
 * (their lines still act as thin barriers). Unlayered PDFs pass unchanged.
 */
export function wallStrips(lines: Line[], o: Required<DetectOptions>): FoundStrip[] {
  const found = findWallStrips(lines, o);
  if (!o.wallLayers) return found;
  const keep = new Set(o.wallLayers);
  return found.filter((f) => keep.has(f.line.layer) && keep.has(f.partner.layer));
}

function keepWallLayers(found: FoundStrip[]): FoundStrip[] {
  const byLayer = new Map<string, number>();
  let total = 0;
  for (const f of found) {
    for (const l of [f.line, f.partner]) {
      byLayer.set(l.layer, (byLayer.get(l.layer) ?? 0) + l.len);
      total += l.len;
    }
  }
  if (byLayer.size < 2) return found;
  const WALL_LAYER_SHARE = 0.15;
  const wallLayers = new Set([...byLayer].filter(([, len]) => len >= total * WALL_LAYER_SHARE).map(([k]) => k));
  const kept = found.filter((f) => wallLayers.has(f.line.layer) && wallLayers.has(f.partner.layer));
  // A window is one object on one layer; a pair across layers is a wall face meeting a door frame or a fixture.
  const windows = found.filter((f) => f.line.layer === f.partner.layer && !wallLayers.has(f.line.layer) && inWallGap(f, kept));
  return [...kept, ...windows];
}

/**
 * A window is drawn in the wall it sits in, often on a layer of its own that
 * holds too little face length to count as a wall layer. Recognised by its
 * shape, never by the layer's name (Layout (1), 2026-10-19): both ends meet a
 * kept wall (the jambs), and both of its lines lie inside the band of a kept
 * wall running the same way. A bathtub between two walls meets them too, but
 * it stands in the room, not in a wall's band.
 */
function inWallGap(f: FoundStrip, kept: FoundStrip[]): boolean {
  const TOL = 30;
  const { x1, y1, x2, y2 } = f.strip;
  const meets = (x: number, y: number) => kept.some((k) => distToQuad({ x, y }, k.quad) <= TOL);
  if (!meets(x1, y1) || !meets(x2, y2)) return false;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  return kept.some((k) => {
    const kl = Math.hypot(k.strip.x2 - k.strip.x1, k.strip.y2 - k.strip.y1) || 1;
    const kx = (k.strip.x2 - k.strip.x1) / kl, ky = (k.strip.y2 - k.strip.y1) / kl;
    if (Math.abs(ux * kx + uy * ky) < PARALLEL_COS) return false;
    const half = k.strip.thicknessMm / 2 + 5;
    const off = (l: Line, x: number, y: number) => Math.abs((x - k.strip.x1) * -ky + (y - k.strip.y1) * kx) <= half;
    return [f.line, f.partner].every((l) => off(l, l.ax, l.ay) && off(l, l.bx, l.by));
  });
}

/**
 * A window sits IN the wall: the room ends at the wall's face, straight from
 * jamb to jamb, never at the window's innermost line (Furusundsgatan Rum 3's
 * 51 mm sill recess counted as floor, 19 Oct). A glazed strip whose ends meet
 * walls and whose lines lie inside a thicker parallel wall beside it is filled
 * across that wall's whole band.
 */
function windowBand(f: FoundStrip, found: FoundStrip[], lines: Line[]): Point[] | null {
  if (!f.strip.glazed) return null;
  const TOL = 30;
  const { x1, y1, x2, y2 } = f.strip;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  const beside = found.filter((k) => k !== f && distToQuad(mid, k.quad) > TOL);
  const meets = (x: number, y: number) => beside.some((k) => distToQuad({ x, y }, k.quad) <= TOL);
  if (!meets(x1, y1) || !meets(x2, y2)) return null;
  for (const k of beside) {
    // The glass spans most of the wall's depth; a shelf or a handle in a thicker wall does not.
    if (k.strip.thicknessMm < f.strip.thicknessMm + 20 || f.strip.thicknessMm < 0.6 * k.strip.thicknessMm) continue;
    const kl = Math.hypot(k.strip.x2 - k.strip.x1, k.strip.y2 - k.strip.y1) || 1;
    const kx = (k.strip.x2 - k.strip.x1) / kl, ky = (k.strip.y2 - k.strip.y1) / kl;
    if (Math.abs(ux * kx + uy * ky) < PARALLEL_COS) continue;
    const off = (x: number, y: number) => (x - k.strip.x1) * -ky + (y - k.strip.y1) * kx;
    const half = k.strip.thicknessMm / 2;
    const inBand = [f.line, f.partner].every((l) => Math.abs(off(l.ax, l.ay)) <= half + 5 && Math.abs(off(l.bx, l.by)) <= half + 5);
    if (!inBand) continue;
    // The band's two faces, carried across the window's span.
    const c = off(x1, y1);
    const at = (x: number, y: number, o: number) => ({ x: x + -ky * (o - c), y: y + kx * (o - c) });
    // A hole in a wall that is whole on both sides: each face runs on as drawn ink past both jambs.
    const runsOn = (o: number, t: number, outward: number) =>
      lines.some((l) => {
        if (l === f.line || l === f.partner || Math.abs(l.ux * ux + l.uy * uy) < PARALLEL_COS) return false;
        if (Math.abs(off(l.ax, l.ay) - o) > 5 || Math.abs(off(l.bx, l.by) - o) > 5) return false;
        const ta = (l.ax - x1) * ux + (l.ay - y1) * uy, tb = (l.bx - x1) * ux + (l.by - y1) * uy;
        const near = Math.min(ta, tb) <= t + TOL && Math.max(ta, tb) >= t - TOL;
        return near && (outward < 0 ? Math.min(ta, tb) < t - 20 : Math.max(ta, tb) > t + 20);
      });
    if (![-half, half].every((o) => runsOn(o, 0, -1) && runsOn(o, len, 1))) continue;
    return [at(x1, y1, -half), at(x2, y2, -half), at(x2, y2, half), at(x1, y1, half)];
  }
  return null;
}

function distToQuad(p: Point, quad: Point[]): number {
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = quad.length - 1; i < quad.length; j = i++) {
    const a = quad[i], b = quad[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  }
  return inside ? 0 : best;
}

/**
 * Join the dashes of a dash-dot line into one line.
 *
 * Architects draw the edges of an opening dashed: a door's threshold, a wall
 * that is open above. Each dash is far too short to be a wall face on its own;
 * joined, the line spans the opening exactly.
 */
export function dashChains(lines: Line[], o: Required<DetectOptions>): { chains: Line[]; dashes: Set<Line> } {
  const short = lines.filter((l) => l.len < o.minFaceMm && l.len >= 5 && !l.closed);
  const used = new Uint8Array(short.length);
  const chains: Line[] = [];
  const dashes = new Set<Line>();
  const MAX_GAP = 80;
  for (let i = 0; i < short.length; i++) {
    if (used[i]) continue;
    const a = short[i];
    const nx = -a.uy, ny = a.ux;
    // Everything collinear with a, as intervals along its direction.
    const members: { t0: number; t1: number; k: number }[] = [];
    for (let j = 0; j < short.length; j++) {
      if (used[j]) continue;
      const b = short[j];
      if (Math.abs(a.ux * b.ux + a.uy * b.uy) < PARALLEL_COS) continue;
      const off = Math.abs((b.ax - a.ax) * nx + (b.ay - a.ay) * ny);
      if (off > 2) continue;
      const t0 = (b.ax - a.ax) * a.ux + (b.ay - a.ay) * a.uy;
      const t1 = (b.bx - a.ax) * a.ux + (b.by - a.ay) * a.uy;
      members.push({ t0: Math.min(t0, t1), t1: Math.max(t0, t1), k: j });
    }
    members.sort((m, n) => m.t0 - n.t0);
    // Split into runs wherever the gap is wider than a dash-dot gap.
    let run: typeof members = [];
    const flush = () => {
      if (run.length >= 3) {
        const t0 = run[0].t0, t1 = Math.max(...run.map((m) => m.t1));
        chains.push({
          ax: a.ax + a.ux * t0, ay: a.ay + a.uy * t0,
          bx: a.ax + a.ux * t1, by: a.ay + a.uy * t1,
          ux: a.ux, uy: a.uy, len: t1 - t0, layer: a.layer,
        });
        for (const m of run) {
          used[m.k] = 1;
          dashes.add(short[m.k]);
        }
      }
      run = [];
    };
    let end = -Infinity;
    for (const m of members) {
      if (run.length && m.t0 - end > MAX_GAP) flush();
      run.push(m);
      end = Math.max(end, m.t1);
    }
    flush();
  }
  return { chains, dashes };
}

/**
 * An opening is a door when a leaf swings off one of its jambs: ink one
 * door-width from the hinge, around 45° (the arc) and around 90° (the open
 * leaf), on the side the opening lies. Drawings disagree on HOW the swing is
 * drawn (a curve, a dashed polyline), so only where the ink sits is tested.
 * Without a swing the opening is a passage — a wall opened up, an archway —
 * and the spaces on either side stay one room, as the architect drew them.
 */
export function isDoorway(chain: Line, swingInk: Point[], maxRatio = 1.12): boolean {
  const w = chain.len;
  const ends: [Point, Point][] = [
    [{ x: chain.ax, y: chain.ay }, { x: chain.bx, y: chain.by }],
    [{ x: chain.bx, y: chain.by }, { x: chain.ax, y: chain.ay }],
  ];
  for (const [hinge, far] of ends) {
    const ux = (far.x - hinge.x) / w, uy = (far.y - hinge.y) / w;
    const polar: { deg: number; d: number }[] = [];
    for (const p of swingInk) {
      const vx = p.x - hinge.x, vy = p.y - hinge.y;
      const d = Math.hypot(vx, vy);
      // The leaf is often a little narrower than the opening (750 in 800).
      if (d < 0.7 * w || d > maxRatio * w) continue;
      const deg = (Math.acos(Math.max(-1, Math.min(1, (vx * ux + vy * uy) / d))) * 180) / Math.PI;
      if (deg <= 100) polar.push({ deg, d });
    }
    // The open leaf's tip fixes the radius; the arc must then trace that same
    // circle through every part of the quarter. Scattered ink (wardrobe
    // glyphs, a neighbour's swing) does not land on one circle.
    for (const tip of polar) {
      if (tip.deg < 75) continue;
      const onCircle = (lo: number, hi: number) =>
        polar.some((q) => q.deg >= lo && q.deg < hi && Math.abs(q.d - tip.d) < 0.12 * w);
      if (onCircle(15, 35) && onCircle(35, 55) && onCircle(55, 75)) return true;
    }
  }
  return false;
}

/** Does a dashed line run along this bridge's gap, over most of it? */
function alongAny(quad: Point[], chains: Line[]): boolean {
  const a = { x: (quad[0].x + quad[3].x) / 2, y: (quad[0].y + quad[3].y) / 2 };
  const b = { x: (quad[1].x + quad[2].x) / 2, y: (quad[1].y + quad[2].y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  const half = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y) / 2;
  return chains.some((c) => {
    if (Math.abs(c.ux * ux + c.uy * uy) < PARALLEL_COS) return false;
    if (Math.abs((c.ax - a.x) * -uy + (c.ay - a.y) * ux) > half + 40) return false;
    const t0 = (c.ax - a.x) * ux + (c.ay - a.y) * uy, t1 = (c.bx - a.x) * ux + (c.by - a.y) * uy;
    return Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > 0.7 * len;
  });
}

/**
 * A gap in a wall with a drawn threshold a short way in front of it: the door
 * is the threshold, and the gap is the mouth of the alcove the door stands in
 * (a bathroom door set back in the corridor wall). Its swing lands near the
 * mouth too, but closing the mouth as a second door seals the alcove off from
 * the room and walls the room in.
 */
function behindThreshold(quad: Point[], doorways: Line[]): boolean {
  const a = { x: (quad[0].x + quad[3].x) / 2, y: (quad[0].y + quad[3].y) / 2 };
  const b = { x: (quad[1].x + quad[2].x) / 2, y: (quad[1].y + quad[2].y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  return doorways.some((c) => {
    if (Math.abs(c.ux * ux + c.uy * uy) < PARALLEL_COS) return false;
    const off = Math.abs((c.ax - a.x) * -uy + (c.ay - a.y) * ux);
    if (off < ALCOVE_MM[0] || off > ALCOVE_MM[1]) return false;
    const t0 = (c.ax - a.x) * ux + (c.ay - a.y) * uy, t1 = (c.bx - a.x) * ux + (c.by - a.y) * uy;
    const shared = Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
    return shared > 0.5 * Math.min(len, c.len);
  });
}
/** How far a door may stand back from the wall line it opens through, mm: deeper is a corridor, not an alcove. */
const ALCOVE_MM: [number, number] = [100, 700];

/** Does a solid line carry on from the point at t along `c`, in line with it? */
function continuesAt(c: Line, t: number, solid: Line[], TOUCH = 20): boolean {
  return solid.some((l) => {
    if (Math.abs(l.ux * c.ux + l.uy * c.uy) < PARALLEL_COS) return false;
    if (Math.abs((l.ax - c.ax) * -c.uy + (l.ay - c.ay) * c.ux) > TOUCH) return false;
    const t0 = (l.ax - c.ax) * c.ux + (l.ay - c.ay) * c.uy;
    const t1 = (l.bx - c.ax) * c.ux + (l.by - c.ay) * c.uy;
    const [lo, hi] = [Math.min(t0, t1), Math.max(t0, t1)];
    // Ends at the point and runs away from the opening, not through it. A
    // face may overshoot the jamb a little into the opening (rev E: 50 mm).
    const OVERSHOOT = 3 * TOUCH;
    return t === 0
      ? hi > t - TOUCH && hi < t + OVERSHOOT && lo < t - TOUCH
      : lo < t + TOUCH && lo > t - OVERSHOOT && hi > t + TOUCH;
  });
}

/**
 * Does a jamb return end at the point at t along `c`: a short solid line across
 * it, as long as a wall is thick? That is a door's jamb even when nothing solid
 * runs on in line, as with a 200 mm pier between two doors whose face the
 * dash-dot thresholds swallow (Furusundsgatan's el-plan, 19 Oct). A wall being
 * torn down ends against a cross wall's face instead, which is long.
 */
function jambAt(c: Line, t: number, solid: Line[], o: Required<DetectOptions>): boolean {
  const px = c.ax + c.ux * t, py = c.ay + c.uy * t;
  return jambLine({ x: px, y: py }, c, solid, o) !== null;
}

/** Another threshold on c's line, at most a pier's width beyond c's end at t. */
function pierAcross(c: Line, t: number, chains: Line[], maxPierMm: number): boolean {
  return chains.some((d) => {
    if (d === c || Math.abs(d.ux * c.ux + d.uy * c.uy) < PARALLEL_COS) return false;
    if (Math.abs((d.ax - c.ax) * -c.uy + (d.ay - c.ay) * c.ux) > 30) return false;
    const ends = [(d.ax - c.ax) * c.ux + (d.ay - c.ay) * c.uy, (d.bx - c.ax) * c.ux + (d.by - c.ay) * c.uy];
    const gap = t === 0 ? -Math.max(...ends) : Math.min(...ends) - c.len;
    return gap > 0 && gap <= maxPierMm;
  });
}

/**
 * The pier between two openings side by side on one wall line, no wider than a
 * wall is thick. Its faces are too short to pair into a wall strip, and its
 * front is swallowed by the thresholds' dash-dot (Furusundsgatan's el-plan: a
 * 200 mm pier between the two doors into the corridor, 19 Oct): without it the
 * rooms behind both doors flow into each other through the pier. Filled
 * between its two jambs, so it is wall through the wall's whole thickness.
 */
export function piersBetween(openings: Line[], solid: Line[], o: Required<DetectOptions>): Point[][] {
  const piers: Point[][] = [];
  for (let i = 0; i < openings.length; i++) {
    const a = openings[i];
    for (let j = 0; j < openings.length; j++) {
      const b = openings[j];
      if (i === j || Math.abs(a.ux * b.ux + a.uy * b.uy) < PARALLEL_COS) continue;
      if (Math.abs((b.ax - a.ax) * -a.uy + (b.ay - a.ay) * a.ux) > 30) continue;
      const tb = Math.min((b.ax - a.ax) * a.ux + (b.ay - a.ay) * a.uy, (b.bx - a.ax) * a.ux + (b.by - a.ay) * a.uy);
      // Forward from a's far end to b's near end only, so each pier is found once.
      const gap = tb - a.len;
      if (gap <= 0 || gap > o.maxWallMm) continue;
      const p0 = { x: a.ax + a.ux * a.len, y: a.ay + a.uy * a.len };
      const p1 = { x: a.ax + a.ux * tb, y: a.ay + a.uy * tb };
      const j0 = jambLine(p0, a, solid, o), j1 = jambLine(p1, a, solid, o);
      piers.push(j0 && j1 ? [p0, j0, j1, p1] : lineQuad(p0.x, p0.y, p1.x, p1.y, o.cellMm * 2));
    }
  }
  return piers;
}

/** The far end of a jamb return that ends at p across `c`, if there is one. */
function jambLine(p: Point, c: Line, solid: Line[], o: Required<DetectOptions>): Point | null {
  for (const l of solid) {
    if (l.len < o.minWallMm || l.len > o.maxWallMm) continue;
    if (Math.abs(l.ux * c.ux + l.uy * c.uy) > 1 - PARALLEL_COS + 0.02) continue;
    if (Math.hypot(l.ax - p.x, l.ay - p.y) < o.touchMm) return { x: l.bx, y: l.by };
    if (Math.hypot(l.bx - p.x, l.by - p.y) < o.touchMm) return { x: l.ax, y: l.ay };
  }
  return null;
}

/**
 * Close the gap a door leaves between two collinear wall strips, so the rooms
 * on either side come out as separate pockets. Whether it IS a door (a swing)
 * is decided here; what happens to a gap without one is decided by the caller.
 */
function doorBridges(strips: WallStrip[], o: Required<DetectOptions>, swingInk: Point[]): { quad: Point[]; isDoor: boolean }[] {
  const bridges: { quad: Point[]; isDoor: boolean }[] = [];
  for (let i = 0; i < strips.length; i++) {
    const a = strips[i];
    const al = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
    const ux = (a.x2 - a.x1) / al, uy = (a.y2 - a.y1) / al;
    const nx = -uy, ny = ux;
    for (let j = 0; j < strips.length; j++) {
      if (i === j) continue;
      const b = strips[j];
      const bl = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
      if (((b.x2 - b.x1) / bl) * ux + ((b.y2 - b.y1) / bl) * uy < PARALLEL_COS) continue;
      if (Math.abs(a.thicknessMm - b.thicknessMm) > 40) continue;
      const off = (b.x1 - a.x1) * nx + (b.y1 - a.y1) * ny;
      if (Math.abs(off) > 30) continue;
      const tb0 = (b.x1 - a.x1) * ux + (b.y1 - a.y1) * uy;
      const gap = tb0 - al;
      // Only bridge forward from a's end to b's start, so each gap is filled once.
      if (gap <= 0 || gap > o.maxDoorMm) continue;
      const h = Math.max(a.thicknessMm, b.thicknessMm) / 2;
      const p = (t: number, s: number): Point => ({ x: a.x1 + ux * t + nx * s, y: a.y1 + uy * t + ny * s });
      // Same rule as a dashed threshold: no swing, no door — a passage stays open.
      const e0 = p(al, 0), e1 = p(tb0, 0);
      const gapLine: Line = { ax: e0.x, ay: e0.y, bx: e1.x, by: e1.y, ux, uy, len: gap, layer: '' };
      const faceA = p(al, -h), faceB = p(tb0, -h), faceC = p(al, h), faceD = p(tb0, h);
      const edges: Line[] = [
        { ax: faceA.x, ay: faceA.y, bx: faceB.x, by: faceB.y, ux, uy, len: gap, layer: '' },
        { ax: faceC.x, ay: faceC.y, bx: faceD.x, by: faceD.y, ux, uy, len: gap, layer: '' },
      ];
      const isDoor = [gapLine, ...edges].some((l) => isDoorway(l, swingInk, o.maxSwingRatio));
      bridges.push({ quad: [p(al, -h), p(tb0, -h), p(tb0, h), p(al, h)], isDoor });
    }
  }
  return bridges;
}

/**
 * Short lines that finish a corner: the 90 mm return where a wall line steps
 * to meet another. Too short to be a wall face, but dropping them leaves a gap
 * a room leaks through. Text and hatching float free; a closer touches a long
 * line end to end. Repeated so a short chain (step, step) closes too. A piece
 * that lines up with a dash-dot threshold is swept into its chain; it is still
 * the wall's corner when BOTH its ends are pinned to the wall.
 */
function closers(lines: Line[], long: Line[], dashes: Set<Line>, o: Required<DetectOptions>): Line[] {
  const TOUCH = 5;
  const ends: Point[] = long.flatMap((l) => [{ x: l.ax, y: l.ay }, { x: l.bx, y: l.by }]);
  const touches = (x: number, y: number) => ends.some((e) => Math.abs(e.x - x) < TOUCH && Math.abs(e.y - y) < TOUCH);
  const pending = lines.filter((l) => l.len < o.minFaceMm && l.len >= 30 && !l.object);
  const out: Line[] = [];
  for (let pass = 0; pass < 3; pass++) {
    const added = pending.filter((l) => {
      if (out.includes(l)) return false;
      const a = touches(l.ax, l.ay), b = touches(l.bx, l.by);
      return dashes.has(l) ? a && b : a || b;
    });
    if (!added.length) break;
    out.push(...added);
    for (const l of added) ends.push({ x: l.ax, y: l.ay }, { x: l.bx, y: l.by });
  }
  return out;
}

/**
 * Fold the pockets that furniture lines cut out back into their room.
 *
 * A wardrobe front, a bathtub rim or a kitchen counter is a long line, so it
 * becomes a THIN barrier and boxes off a pocket. A pocket is furniture when it
 * is small and most of its edge is THIN; it joins the neighbour it shares the
 * most thin edge with. Never the outside: a pocket open only to the outside is
 * kept as found. Rewrites `labels`/`sizes` in place; returns the root per id.
 *
 * Nor is a pocket with the outside across one of its lines and real wall along
 * a good part of its edge: that is wall body the strip finder could not pair —
 * a thick corner whose outer face is a curve (Furusundsgatan, the north
 * corner) — and folding it in would carry the room up into the wall. A
 * wardrobe against a single-line outer wall keeps folding: its edge is thin.
 */
function mergeFurniture(
  g: Grid,
  labels: Int32Array,
  sizes: number[],
  cellArea: number,
  atDoor: Set<number>,
  bodies: Set<number>,
  balconies: Set<number>,
): Int32Array {
  const n = sizes.length;
  const root = new Int32Array(n);
  for (let i = 0; i < n; i++) root[i] = i;
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));

  const wallEdge = new Float64Array(n), thinEdge = new Float64Array(n);
  const shared = new Map<number, number>();
  const pair = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  // 120 mm: an appliance symbol is often a box inside a box 40 mm apart, so the
  // inner pocket's neighbour sits two lines away. At 80 mm the dishwasher stayed
  // a notch in the kitchen floor and split its wall in the elevation view.
  const REACH = 6;
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const i = y * g.w + x;
      const id = labels[i];
      if (!id) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const v = g.cells[i + dy * g.w + dx];
        if (v === WALL) wallEdge[id]++;
        else if (v === THIN) {
          thinEdge[id]++;
          // Look across the line for the pocket on the other side.
          for (let k = 2; k <= REACH; k++) {
            const xx = x + dx * k, yy = y + dy * k;
            if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) break;
            const j = yy * g.w + xx;
            if (g.cells[j] === WALL) break;
            const other = labels[j];
            if (other && other !== id) {
              const key = pair(id, other);
              shared.set(key, (shared.get(key) ?? 0) + 1);
              break;
            }
          }
        }
      }
    }
  }

  const FURNITURE_MAX_MM2 = 3_000_000;
  const BALCONY_MIN_MM2 = 1_000_000, BALCONY_MAX_MM2 = 15_000_000;
  const doorIn = new Set(atDoor);
  const order = [...Array(n).keys()].filter((i) => i >= 2).sort((a, b) => sizes[a] - sizes[b]);
  for (const id of order) {
    const area = sizes[id] * cellArea;
    const edge = wallEdge[id] + thinEdge[id];
    if (atDoor.has(id) || !edge) continue;
    // A balcony: outside the facade, a railing round most of it, the facade on
    // one side. A wardrobe along a single-line outer wall (or a nook by the
    // entrance) borders its room about as much as the outside.
    const outside = shared.get(pair(id, 1)) ?? 0;
    let indoors = 0;
    for (const [key, count] of shared) {
      const a = Math.floor(key / n), b = key % n;
      if ((a === id && b >= 2) || (b === id && a >= 2)) indoors += count;
    }
    // …and it is reached from a room, through the facade.
    if (area >= BALCONY_MIN_MM2 && area <= BALCONY_MAX_MM2 && outside / edge >= 0.4 && outside >= 1.5 * indoors && indoors >= 0.15 * edge) {
      balconies.add(id);
      continue;
    }
    if (area > FURNITURE_MAX_MM2 || thinEdge[id] / edge < 0.4) continue;
    if (shared.has(pair(id, 1)) && wallEdge[id] / edge >= 0.3) {
      bodies.add(id);
      continue;
    }
    // Furniture stands in a room someone walks into: a neighbour with a door
    // beats a doorless one (a shaft) whatever the shared edge.
    let best = -1, bestShare = 0, bestDoor = false;
    for (const [key, count] of shared) {
      const a = Math.floor(key / n), b = key % n;
      const other = a === id ? b : b === id ? a : -1;
      if (other < 2) continue;
      const door = doorIn.has(find(other));
      if (door < bestDoor || (door === bestDoor && count <= bestShare)) continue;
      best = other;
      bestShare = count;
      bestDoor = door;
    }
    if (best < 0) continue;
    const target = find(best);
    if (target === id) continue;
    root[id] = target;
    sizes[target] += sizes[id];
    if (doorIn.has(id)) doorIn.add(target);
    for (const [key, count] of [...shared]) {
      const a = Math.floor(key / n), b = key % n;
      if (a !== id && b !== id) continue;
      shared.delete(key);
      const other = a === id ? b : a;
      if (other === target) continue;
      const k2 = pair(target, other);
      shared.set(k2, (shared.get(k2) ?? 0) + count);
    }
    wallEdge[target] += wallEdge[id];
    thinEdge[target] += thinEdge[id];
  }
  for (let i = 0; i < labels.length; i++) if (labels[i]) labels[i] = find(labels[i]);
  // The furniture line itself now sits INSIDE one room: give it to that room so
  // the outline runs around the whole room, not around the first pocket.
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 1; y < g.h - 1; y++) {
      for (let x = 1; x < g.w - 1; x++) {
        const i = y * g.w + x;
        if (g.cells[i] !== THIN || labels[i]) continue;
        let only = 0, mixed = false;
        for (const j of [i - 1, i + 1, i - g.w, i + g.w]) {
          const l = labels[j];
          if (!l) continue;
          if (only && l !== only) mixed = true;
          only = l;
        }
        if (only > 1 && !mixed) labels[i] = only;
      }
    }
  }
  for (let i = 0; i < n; i++) root[i] = find(i);
  return root;
}

export function polygonArea(pts: Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** A wall's drawn band: offset of its centre along the wall's left normal, and its width, mm; null when not clear. */
export type InkBandProbe = (
  w: { x1: number; y1: number; x2: number; y2: number; thicknessMm: number },
  /** Stretches along the wall left open by design (doors, windows), as 0–1 from (x1, y1) and a width, mm. */
  holes?: { t: number; widthMm: number }[],
) => { centre: number; width: number } | null;

export interface DetectResult {
  walls: WallStrip[];
  /** Door openings, as the threshold line (one edge of the opening), mm. A sliding door has no swing. */
  doors: { x1: number; y1: number; x2: number; y2: number; sliding?: true; swing?: DoorSwing }[];
  /** Swingless openings from jamb to jamb in a wall that stays (passages), mm. */
  passages: { x1: number; y1: number; x2: number; y2: number }[];
  rooms: DetectedRoom[];
  /** Fixed furnishings drawn in the rooms (wardrobes, bathtub, kitchen units), mm. */
  fixtures: Fixture[];
  /**
   * Wall body the strip finder could not pair (a thick corner whose outer face
   * is a curve), as outlines, mm. The wall along a room side reaches across it.
   */
  bodies: Point[][];
  /** Set by the picture rung: whether the drawing has a line at a point (mm). Walls go only where it does. */
  drawn?: (p: Point, along?: Point) => boolean;
  /** Set by the picture rung: where a wall's drawn band lies across it and how wide it is, mm (snapToInk.ts). */
  inkBand?: InkBandProbe;
  /** Set by the picture rung: the windows it closed in the walls, as the wall's centre line across each, mm. */
  windows?: { x1: number; y1: number; x2: number; y2: number }[];
  /** How far (mm) off a wall a door line may lie and still be in it (toPlanWalls); a picture's doors sit off it. */
  doorReachMm?: number;
  debug?: { w: number; h: number; cellMm: number; cells: Uint8Array; labels: Int32Array; rawLabels: Int32Array; root: Int32Array; reachable: number[] };
}

/**
 * @param segments page lines (points)
 * @param mmPerUnit millimetres per page unit — for a PDF at 1:N, 25.4 / 72 * N
 * @param page page size in the same units as the segments
 */
export function detectPlan(
  segments: Segment[],
  arcs: ArcEnds[],
  mmPerUnit: number,
  page: { width: number; height: number; stairLines?: Segment[] },
  options: DetectOptions = {},
): DetectResult {
  const o = { ...DEFAULTS, ...options };
  // The drawing frame is not a wall: it is a closed rectangle around most of
  // the sheet, and keeping it would wall the outside out. Length alone does not
  // tell it apart — an outer wall drawn as one line can run 60 % of the sheet.
  const isFrame = (s: Segment) =>
    (s.loop !== undefined && s.loop.w > 0.7 * page.width && s.loop.h > 0.7 * page.height) ||
    Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 0.9 * Math.min(page.width, page.height);
  const drawn = segments
    .filter((s) => !isFrame(s))
    .map((s) => toLine(s, mmPerUnit))
    .filter((l): l is Line => l !== null);
  const lines = dropDimensionLines(drawn, 6 * mmPerUnit);
  markObjectCopies(lines);
  const { chains, dashes } = dashChains(lines, o);
  // Swing ink: curves, and short strokes that are NOT part of a straight dashed
  // line — a threshold's own dashes sit right where a swing would be tested.
  const swingInk: Point[] = [
    ...arcs.flatMap((a) => [
      { x: a.x1 * mmPerUnit, y: a.y1 * mmPerUnit },
      { x: a.x2 * mmPerUnit, y: a.y2 * mmPerUnit },
    ]),
    ...lines.filter((l) => l.len < o.minFaceMm && !dashes.has(l)).flatMap((l) => [{ x: l.ax, y: l.ay }, { x: l.bx, y: l.by }]),
  ];
  const found = keepWallLayers(wallStrips(lines, o));
  const strips = found.map((f) => f.strip);
  // A threshold runs from jamb to jamb: both its ends sit where a wall ends.
  // That is what tells it from a wardrobe divider or a door leaf, which also
  // come with swing-like ink around them. A wall drawn with a single line ends
  // at its jamb too, so long lines count as well as paired faces.
  const jambLines = [...found.flatMap((f) => [f.line, f.partner]), ...lines.filter((l) => l.len >= o.minFaceMm && !l.object)];
  const jambs = jambLines.flatMap((l) => [{ x: l.ax, y: l.ay }, { x: l.bx, y: l.by }]);
  const atJamb = (x: number, y: number) => jambs.some((j) => Math.hypot(j.x - x, j.y - y) < 150);
  const jambToJamb = splitChainsAtJambs(chains, lines.filter((l) => !dashes.has(l)), o.minOpeningMm).filter((c) => c.len >= o.minOpeningMm && atJamb(c.ax, c.ay) && atJamb(c.bx, c.by));
  const doorways = jambToJamb.filter((c) => c.len <= o.maxDoorMm && ((o.doorwayLayer !== null && c.layer === o.doorwayLayer) || isDoorway(c, swingInk, o.maxSwingRatio)));
  // A swingless opening in a wall that stays is still the rooms' boundary
  // (Carl 2026-10-08: a room ends at the wall's line, not at its door). It is
  // told from a wall being demolished — dashed whole, from cross wall to
  // cross wall — by the solid wall line running on from both its ends.
  const solid = lines.filter((l) => l.len >= 30 && !dashes.has(l) && !l.object);
  // A jamb alone does not end a threshold: only one with the next threshold across a pier from it.
  const endsInWall = (c: Line, t: number) =>
    continuesAt(c, t, solid, o.touchMm) || (jambAt(c, t, solid, o) && pierAcross(c, t, jambToJamb, o.maxWallMm));
  const openings = jambToJamb.filter((c) => c.len <= o.maxDoorMm && !doorways.includes(c) && endsInWall(c, 0) && endsInWall(c, c.len));
  // What is left of the jamb-to-jamb dashes is a wall being torn down. A swing
  // that happens to land near one (the next room's door) must not shut it.
  const demolished = jambToJamb.filter((c) => !doorways.includes(c) && !openings.includes(c));
  const bridges = doorBridges(strips, o, swingInk).map((b) =>
    b.isDoor && (alongAny(b.quad, demolished) || behindThreshold(b.quad, doorways)) ? { ...b, isDoor: false } : b,
  );
  // A swingless opening is left open: between two rooms it is a passage and
  // the rooms become one; to the outside it is an entrance, and outsideMask
  // keeps the outside from flooding in through it.
  const grid = new Grid(page.width * mmPerUnit, page.height * mmPerUnit, o.cellMm);
  for (const f of found) grid.fillConvex(windowBand(f, found, lines) ?? f.quad);
  for (const b of bridges) if (b.isDoor) grid.fillConvex(b.quad);
  const sliding = slidingDoorOpenings(lines.filter((l) => !dashes.has(l)), o);
  for (const q of sliding) grid.fillConvex(q);
  // One threshold edge is enough to close a door; it needs no partner. When
  // both edges are drawn, the sliver between them is the door itself — filled,
  // so it cannot connect whatever lies at its ends.
  const passages = [...doorways, ...openings];
  for (const d of passages) grid.fillConvex(lineQuad(d.ax, d.ay, d.bx, d.by, o.cellMm * 2));
  for (const q of piersBetween(passages, solid, o)) grid.fillConvex(q);
  for (const f of findWallStrips(passages, { ...o, minFaceMm: o.minOpeningMm })) grid.fillConvex(f.quad);
  // Every other long line is a THIN barrier: it seals an outer wall drawn with
  // a single line, and it also boxes in furniture — which mergeFurniture undoes.
  const long = lines.filter((l) => l.len >= o.minFaceMm);
  for (const l of [...long, ...closers(lines, long, dashes, o)]) grid.fillConvex(lineQuad(l.ax, l.ay, l.bx, l.by, o.cellMm), THIN);

  const { labels, sizes } = labelRegions(grid, outsideMask(grid, Math.round(OUTSIDE_SEAL_MM / 2 / o.cellMm)));
  const cellArea = o.cellMm * o.cellMm;
  const rawLabels = o.debug ? labels.slice() : labels;
  // A pocket nobody can walk into is a shaft, a stairwell or a wall cavity —
  // not a room. Walk each door's line and note the pockets on both sides.
  // Found before furniture merging: a pocket a door opens into is a room, so
  // it is never folded away as furniture, however thin its walls are drawn.
  const atDoor = new Set<number>();
  const doorLines = [
    ...passages.map((d) => [{ x: d.ax, y: d.ay }, { x: d.bx, y: d.by }]),
    ...[...bridges.filter((b) => b.isDoor).map((b) => b.quad), ...sliding].map((q) => [
      { x: (q[0].x + q[3].x) / 2, y: (q[0].y + q[3].y) / 2 },
      { x: (q[1].x + q[2].x) / 2, y: (q[1].y + q[2].y) / 2 },
    ]),
  ];
  for (const [a, b] of doorLines) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    for (let t = 0.2; t <= 0.8; t += 0.2) {
      for (const side of [-1, 1]) {
        for (let step = 2; step <= 12; step++) {
          const px = a.x + (b.x - a.x) * t + nx * side * step * o.cellMm;
          const py = a.y + (b.y - a.y) * t + ny * side * step * o.cellMm;
          const gx = Math.floor(px / o.cellMm), gy = Math.floor(py / o.cellMm);
          if (gx < 0 || gy < 0 || gx >= grid.w || gy >= grid.h) break;
          const l = labels[gy * grid.w + gx];
          if (l) {
            atDoor.add(l);
            break;
          }
        }
      }
    }
  }
  const bodyIds = new Set<number>();
  const balconyIds = new Set<number>();
  const merged = mergeFurniture(grid, labels, sizes, cellArea, atDoor, bodyIds, balconyIds);
  const reachable = new Set([...atDoor, ...balconyIds].map((l) => merged[l]));
  const sheetArea = grid.w * grid.h * cellArea;
  const rooms: DetectedRoom[] = [];
  for (let id = 2; id < sizes.length; id++) {
    if (merged[id] !== id || !reachable.has(id)) continue;
    openRegion(labels, grid.w, grid.h, id, Math.floor(SLIVER_MM / 2 / o.cellMm));
    const outline = traceOutline(labels, grid.w, grid.h, id);
    if (outline.length < 4) continue;
    // The floor runs to the wall faces, under the bathtub and the cabinets:
    // measure inside the outline, not the free cells between the fixtures.
    // The outline follows grid cells, so a slanted wall comes out as a staircase
    // of cell-sized steps. Straighten it: every polygon edge is a wall in the
    // elevation view, and a 20 mm step is not a wall. A real return (90 mm and
    // up) is far outside the tolerance and survives.
    const points = simplifyRing(outline.map((p) => ({ x: p.x * o.cellMm, y: p.y * o.cellMm })), o.cellMm * 2.5);
    const area = polygonArea(points);
    // Smaller than a closet is a wall cavity; over 60 % of the sheet is the frame.
    if (area < o.minRoomMm2 || area > sheetArea * 0.6) continue;
    rooms.push({ points, areaMm2: area, ...(balconyIds.has(id) ? { kind: 'balcony' as const } : {}) });
  }
  const loopBoxes = new Map<NonNullable<Segment['loop']>, { x0: number; y0: number; x1: number; y1: number; layer: string }>();
  for (const s of segments) {
    if (!s.loop || isFrame(s)) continue;
    const b = loopBoxes.get(s.loop) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, layer: s.layer };
    b.x0 = Math.min(b.x0, s.x1, s.x2);
    b.y0 = Math.min(b.y0, s.y1, s.y2);
    b.x1 = Math.max(b.x1, s.x1, s.x2);
    b.y1 = Math.max(b.y1, s.y1, s.y2);
    loopBoxes.set(s.loop, b);
  }
  const fixtures = findFixtures({
    // A cabinet's dividers are often dashed: the joined dash runs are its sides.
    lines: [...lines.filter((l) => !dashes.has(l)), ...chains],
    stairLines: (page.stairLines ?? []).map((s) => toLine(s, mmPerUnit)).filter((l): l is Line => l !== null),
    wallLines: new Set(found.flatMap((f) => [f.line, f.partner])),
    walls: strips,
    arcs: arcs.map((a) => ({ x1: a.x1 * mmPerUnit, y1: a.y1 * mmPerUnit, x2: a.x2 * mmPerUnit, y2: a.y2 * mmPerUnit })),
    loops: [...loopBoxes.values()].map((b) => ({
      x: b.x0 * mmPerUnit, y: b.y0 * mmPerUnit, w: (b.x1 - b.x0) * mmPerUnit, h: (b.y1 - b.y0) * mmPerUnit, layer: b.layer,
    })),
    rooms,
    doors: doorLines.map(([a, b]) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })),
  });
  return {
    walls: strips,
    fixtures,
    doors: [
      ...doorways.map((d) => {
        // Which way the drawn leaf opens, so the planner's door swings the same way.
        const swing = doorSwing({ x: d.ax, y: d.ay }, { x: d.bx, y: d.by }, swingInk, o.maxSwingRatio);
        return { x1: d.ax, y1: d.ay, x2: d.bx, y2: d.by, ...(swing ? { swing } : {}) };
      }),
      ...sliding.map((q) => ({ x1: (q[0].x + q[3].x) / 2, y1: (q[0].y + q[3].y) / 2, x2: (q[1].x + q[2].x) / 2, y2: (q[1].y + q[2].y) / 2, sliding: true as const })),
    ],
    passages: openings.map((d) => ({ x1: d.ax, y1: d.ay, x2: d.bx, y2: d.by })),
    rooms,
    bodies: [...bodyIds]
      .filter((id) => merged[id] === id)
      .map((id) => traceOutline(labels, grid.w, grid.h, id).map((p) => ({ x: p.x * o.cellMm, y: p.y * o.cellMm }))),
    debug: o.debug ? { w: grid.w, h: grid.h, cellMm: o.cellMm, cells: grid.cells, labels, rawLabels, root: merged, reachable: [...reachable] } : undefined,
  };
}

/**
 * The furnishings drawn in a sheet's line work, placed in rooms found some
 * other way (the picture path grows its rooms out of the rendered page, so the
 * line reader's own rooms are not there to hold them). Same line preparation
 * and the same finder as detectPlan; `rooms` and `doors` in mm.
 *
 * @param mmPerUnit millimetres per page unit, in the SAME mm the rooms are in
 */
export function fixturesInRooms(
  segments: Segment[],
  arcs: ArcEnds[],
  mmPerUnit: number,
  page: { width: number; height: number; stairLines?: Segment[] },
  rooms: DetectedRoom[],
  doors: { x1: number; y1: number; x2: number; y2: number }[] = [],
  options: DetectOptions = {},
): Fixture[] {
  const o = { ...DEFAULTS, ...options };
  const isFrame = (s: Segment) =>
    (s.loop !== undefined && s.loop.w > 0.7 * page.width && s.loop.h > 0.7 * page.height) ||
    Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 0.9 * Math.min(page.width, page.height);
  const drawn = segments
    .filter((s) => !isFrame(s))
    .map((s) => toLine(s, mmPerUnit))
    .filter((l): l is Line => l !== null);
  const lines = dropDimensionLines(drawn, 6 * mmPerUnit);
  markObjectCopies(lines);
  const { chains, dashes } = dashChains(lines, o);
  const found = keepWallLayers(wallStrips(lines, o));
  const loopBoxes = new Map<NonNullable<Segment['loop']>, { x0: number; y0: number; x1: number; y1: number; layer: string }>();
  for (const s of segments) {
    if (!s.loop || isFrame(s)) continue;
    const b = loopBoxes.get(s.loop) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, layer: s.layer };
    b.x0 = Math.min(b.x0, s.x1, s.x2);
    b.y0 = Math.min(b.y0, s.y1, s.y2);
    b.x1 = Math.max(b.x1, s.x1, s.x2);
    b.y1 = Math.max(b.y1, s.y1, s.y2);
    loopBoxes.set(s.loop, b);
  }
  return findFixtures({
    lines: [...lines.filter((l) => !dashes.has(l)), ...chains],
    stairLines: (page.stairLines ?? []).map((s) => toLine(s, mmPerUnit)).filter((l): l is Line => l !== null),
    wallLines: new Set(found.flatMap((f) => [f.line, f.partner])),
    walls: found.map((f) => f.strip),
    arcs: arcs.map((a) => ({ x1: a.x1 * mmPerUnit, y1: a.y1 * mmPerUnit, x2: a.x2 * mmPerUnit, y2: a.y2 * mmPerUnit })),
    loops: [...loopBoxes.values()].map((b) => ({
      x: b.x0 * mmPerUnit, y: b.y0 * mmPerUnit, w: (b.x1 - b.x0) * mmPerUnit, h: (b.y1 - b.y0) * mmPerUnit, layer: b.layer,
    })),
    rooms,
    doors,
  });
}
