/**
 * Turn detected wall strips into walls the planner can edit.
 *
 * The detector reports what the drawing shows: a wall face pair per stretch,
 * stopping at every door gap and short of every corner (two faces only overlap
 * up to the inner corner). The planner models walls differently — one
 * centerline per wall, running THROUGH its doors (a door is an opening hosted
 * on a wall), meeting its neighbours at shared end points so closed loops
 * become rooms. This bridges the two:
 *
 *   1. collinear pieces join across T-junction gaps and across door gaps
 *   2. a wall ending at a door runs on through it; ends stretch (or trim) to
 *      where the neighbouring wall's centerline is
 *   3. walls split where another wall meets or crosses them
 *   4. each door/passage is hosted on the wall it sits in
 *
 * Pure, millimetres in and out.
 */

import type { InkBandProbe, Point, WallStrip } from './rooms.ts';
import { tableRows } from './tableRows.ts';
import type { Fixture } from './fixtureShapes.ts';
import { outlineWalls } from './outlineWalls.ts';
import { inkShares } from './inkShare.ts';
import { balconyFacades } from './balconyFacade.ts';

export interface PlanWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
}

export interface PlanOpening {
  wallIndex: number;
  /** Centre along the wall, 0–1 from (x1, y1). */
  t: number;
  widthMm: number;
  kind: 'door' | 'sliding' | 'passage' | 'window' | 'balcony_door';
  /** Where the drawing's leaf is hinged: at the opening's end nearer the wall's start (x1, y1). */
  hingeAtStart?: boolean;
  /** The drawn leaf opens to the wall's left, (−uy, ux) for u from (x1, y1) to (x2, y2). */
  swingsLeft?: boolean;
}

type LineMm = { x1: number; y1: number; x2: number; y2: number; sliding?: true; swing?: { hinge: Point; leaf: Point } };

const PARALLEL_COS = Math.cos((2 * Math.PI) / 180);
/** Collinear pieces closer than this join: the gap is a crossing wall. */
const JOIN_GAP_MM = 450;
/** Wider gaps join when doors and passages fill all but JOIN_GAP_MM of them. */
const MAX_OPEN_RUN_MM = 4000;
/** Shared end points closer than this are one junction. */
const SNAP_MM = 5;
const MIN_WALL_MM = 50;

const len = (l: LineMm) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);

function dir(l: LineMm): Point {
  const d = len(l) || 1;
  let ux = (l.x2 - l.x1) / d, uy = (l.y2 - l.y1) / d;
  if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uy < 0)) {
    ux = -ux;
    uy = -uy;
  }
  return { x: ux, y: uy };
}

/** Step 1: join collinear strips into continuous walls. */
function joinCollinear(strips: WallStrip[], openings: LineMm[]): PlanWall[] {
  const used = new Uint8Array(strips.length);
  const out: PlanWall[] = [];
  for (let i = 0; i < strips.length; i++) {
    if (used[i]) continue;
    const u = dir(strips[i]);
    const n = { x: -u.y, y: u.x };
    const o = { x: strips[i].x1, y: strips[i].y1 };
    const group: { t0: number; t1: number; off: number; th: number }[] = [];
    for (let j = i; j < strips.length; j++) {
      if (used[j]) continue;
      const s = strips[j];
      const v = dir(s);
      if (u.x * v.x + u.y * v.y < PARALLEL_COS) continue;
      const off = (s.x1 - o.x) * n.x + (s.y1 - o.y) * n.y;
      if (Math.abs(off) > 30) continue;
      const a = (s.x1 - o.x) * u.x + (s.y1 - o.y) * u.y;
      const b = (s.x2 - o.x) * u.x + (s.y2 - o.y) * u.y;
      group.push({ t0: Math.min(a, b), t1: Math.max(a, b), off, th: s.thicknessMm });
      used[j] = 1;
    }
    // Openings lying on this axis, as intervals along it.
    const doorSpans = openings
      .filter((d) => {
        const v = dir(d);
        if (Math.abs(u.x * v.x + u.y * v.y) < PARALLEL_COS) return false;
        const mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
        return Math.abs((mx - o.x) * n.x + (my - o.y) * n.y) < 250;
      })
      .map((d) => {
        const a = (d.x1 - o.x) * u.x + (d.y1 - o.y) * u.y;
        const b = (d.x2 - o.x) * u.x + (d.y2 - o.y) * u.y;
        return { t0: Math.min(a, b), t1: Math.max(a, b) };
      });
    group.sort((p, q) => p.t0 - q.t0);
    let run: typeof group = [];
    const flush = () => {
      if (!run.length) return;
      const t0 = run[0].t0, t1 = Math.max(...run.map((r) => r.t1));
      const weight = run.reduce((s, r) => s + (r.t1 - r.t0), 0) || 1;
      const off = run.reduce((s, r) => s + r.off * (r.t1 - r.t0), 0) / weight;
      const th = run.reduce((best, r) => (r.t1 - r.t0 > best.t1 - best.t0 ? r : best)).th;
      out.push({
        x1: o.x + u.x * t0 + n.x * off, y1: o.y + u.y * t0 + n.y * off,
        x2: o.x + u.x * t1 + n.x * off, y2: o.y + u.y * t1 + n.y * off,
        thicknessMm: Math.round(th),
      });
      run = [];
    };
    /** Length of [a, b] that no door or passage covers. */
    const uncovered = (a: number, b: number) => {
      let covered = 0, reach = a;
      const spans = doorSpans.map((d) => ({ t0: Math.max(a, d.t0), t1: Math.min(b, d.t1) })).filter((d) => d.t1 > d.t0);
      for (const d of spans.sort((p, q) => p.t0 - q.t0)) {
        const from = Math.max(reach, d.t0);
        if (d.t1 > from) covered += d.t1 - from;
        reach = Math.max(reach, d.t1);
      }
      return b - a - covered;
    };
    let end = -Infinity;
    for (const g of group) {
      // A gap is a crossing wall, or doors side by side with short stubs
      // between them (two doors 100 mm apart leave a stub too short to pair).
      const joinable = g.t0 - end <= JOIN_GAP_MM || (g.t0 - end <= MAX_OPEN_RUN_MM && uncovered(end, g.t0) <= JOIN_GAP_MM);
      if (run.length && !joinable) flush();
      run.push(g);
      end = Math.max(end, g.t1);
    }
    flush();
  }
  return out;
}

/** A window symbol's own lines are thinner than this when paired. */
const WINDOW_PIECE_MM = 210;
/** Window bands share a face line; allow drawing slop between them. */
const BAND_TOUCH_MM = 20;
const MIN_WINDOW_MM = 300;

function insidePoly(p: Point, poly: Point[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Does the band of a and b, over [t0, t1] along a, have outdoors on one side? */
function facesOutside(a: PlanWall, b: PlanWall, t0: number, t1: number, rooms: Point[][]): boolean {
  const u = dir(a), nrm = { x: -u.y, y: u.x };
  const offB = ((b.x1 + b.x2) / 2 - a.x1) * nrm.x + ((b.y1 + b.y2) / 2 - a.y1) * nrm.y;
  const lo = Math.min(-a.thicknessMm / 2, offB - b.thicknessMm / 2);
  const hi = Math.max(a.thicknessMm / 2, offB + b.thicknessMm / 2);
  const t = (t0 + t1) / 2;
  const base = { x: a.x1 + u.x * t, y: a.y1 + u.y * t };
  const inRoom = (off: number) => rooms.some((r) => insidePoly({ x: base.x + nrm.x * off, y: base.y + nrm.y * off }, r));
  // Probe past a built-in closet (carved out of the room) before calling it outdoors.
  const outdoors = (edge: number, sign: number) => ![300, 1000].some((d) => inRoom(edge + sign * d));
  return outdoors(lo, -1) || outdoors(hi, 1);
}

/**
 * Step 1b: a window is drawn as two or three parallel lines inside the wall,
 * and the detector pairs them as thin walls stacked on top of each other (or
 * as a thin wall inside the real one). Merge each such stack into ONE wall as
 * thick as the whole band, and report the stretch where pieces overlap as a
 * window. Two signatures, nothing else merges:
 *   - two thin pieces (≤ WINDOW_PIECE_MM) sharing a face line, or
 *   - a piece lying inside another piece's band.
 * A wall with a pillar or shaft against it (one thin, one thick piece side by
 * side) matches neither and stays as it is. And a window looks out: a stack
 * with a room on both sides is a double wall (a closet back against a
 * partition), never a window. Bands that overlap by more than drawing slop
 * are the same wall paired twice (outer faces and frame lines) and merge
 * without becoming a window.
 */
function mergeWindowBands(walls: PlanWall[], rooms: Point[][]): { walls: PlanWall[]; windows: LineMm[] } {
  const n = walls.length;
  const parent = walls.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const overlaps: { i: number; j: number; t0: number; t1: number }[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = walls[i], b = walls[j];
      if (angleCos(a, b) < PARALLEL_COS) continue;
      const u = dir(a), nrm = { x: -u.y, y: u.x };
      const offB = ((b.x1 + b.x2) / 2 - a.x1) * nrm.x + ((b.y1 + b.y2) / 2 - a.y1) * nrm.y;
      const gap = Math.abs(offB) - (a.thicknessMm + b.thicknessMm) / 2;
      if (gap > BAND_TOUCH_MM) continue;
      const ta = [0, len(a)];
      const tb = [(b.x1 - a.x1) * u.x + (b.y1 - a.y1) * u.y, (b.x2 - a.x1) * u.x + (b.y2 - a.y1) * u.y].sort((p, q) => p - q);
      const t0 = Math.max(ta[0], tb[0]), t1 = Math.min(ta[1], tb[1]);
      if (t1 - t0 < MIN_WINDOW_MM) continue;
      const thinPair = a.thicknessMm <= WINDOW_PIECE_MM && b.thicknessMm <= WINDOW_PIECE_MM && gap >= -BAND_TOUCH_MM;
      const inside =
        Math.abs(offB) + b.thicknessMm / 2 <= a.thicknessMm / 2 + BAND_TOUCH_MM / 2 ||
        Math.abs(offB) + a.thicknessMm / 2 <= b.thicknessMm / 2 + BAND_TOUCH_MM / 2;
      const window = (thinPair || inside) && (!rooms.length || facesOutside(a, b, t0, t1, rooms));
      // Two walls cannot share floor: bands that truly overlap are one wall drawn twice.
      const sameWall = gap < -2 * BAND_TOUCH_MM;
      if (!window && !sameWall) continue;
      parent[find(j)] = find(i);
      if (window) overlaps.push({ i, j, t0, t1 });
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) groups.set(find(i), [...(groups.get(find(i)) ?? []), i]);

  const out: PlanWall[] = [];
  const windows: LineMm[] = [];
  for (const members of groups.values()) {
    if (members.length < 2) {
      out.push(walls[members[0]]);
      continue;
    }
    // Axis of the longest piece; every piece projected onto it.
    const ref = walls[members.reduce((best, k) => (len(walls[k]) > len(walls[best]) ? k : best))];
    const u = dir(ref), nrm = { x: -u.y, y: u.x }, o = { x: ref.x1, y: ref.y1 };
    let lo = Infinity, hi = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const k of members) {
      const w = walls[k];
      const off = ((w.x1 + w.x2) / 2 - o.x) * nrm.x + ((w.y1 + w.y2) / 2 - o.y) * nrm.y;
      lo = Math.min(lo, off - w.thicknessMm / 2);
      hi = Math.max(hi, off + w.thicknessMm / 2);
      for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) {
        const t = (x - o.x) * u.x + (y - o.y) * u.y;
        t0 = Math.min(t0, t);
        t1 = Math.max(t1, t);
      }
    }
    const mid = (lo + hi) / 2;
    const at = (t: number) => ({ x: o.x + u.x * t + nrm.x * mid, y: o.y + u.y * t + nrm.y * mid });
    const p0 = at(t0), p1 = at(t1);
    out.push({ x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, thicknessMm: Math.round(hi - lo) });
    // The window runs where the symbol's pieces overlap, measured on the new axis.
    const spans = overlaps
      .filter((p) => find(p.i) === find(members[0]))
      .map((p) => {
        const a = walls[p.i], ua = dir(a);
        const s0 = { x: a.x1 + ua.x * p.t0, y: a.y1 + ua.y * p.t0 }, s1 = { x: a.x1 + ua.x * p.t1, y: a.y1 + ua.y * p.t1 };
        const q0 = (s0.x - o.x) * u.x + (s0.y - o.y) * u.y, q1 = (s1.x - o.x) * u.x + (s1.y - o.y) * u.y;
        return [Math.min(q0, q1), Math.max(q0, q1)];
      })
      .sort((p, q) => p[0] - q[0]);
    for (const [s, e] of spans.reduce<number[][]>((acc, sp) => {
      const last = acc[acc.length - 1];
      if (last && sp[0] <= last[1] + 1) last[1] = Math.max(last[1], sp[1]);
      else acc.push([...sp]);
      return acc;
    }, [])) {
      const a = at(s), b = at(e);
      windows.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
  }
  return { walls: out, windows };
}

/**
 * A door at the very end of a detected wall, with nothing detected beyond it:
 * the wall on the far side was drawn in a way that never paired (single line,
 * a cabinet against it). The door still belongs in a wall, so the wall runs on
 * through it to the far jamb; snapEnds then carries it to the next wall.
 */
function extendThroughOpenings(walls: PlanWall[], openings: LineMm[]): void {
  const TOUCH = 200;
  for (const d of openings) {
    const mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
    const axisOf = (w: PlanWall) => {
      const L = len(w);
      const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
      const a = (d.x1 - w.x1) * ux + (d.y1 - w.y1) * uy;
      const b = (d.x2 - w.x1) * ux + (d.y2 - w.y1) * uy;
      const dist = Math.abs((mx - w.x1) * -uy + (my - w.y1) * ux);
      return { L, ux, uy, o0: Math.min(a, b), o1: Math.max(a, b), dist };
    };
    const onAxis = walls.filter((w) => angleCos(w, d) >= PARALLEL_COS && axisOf(w).dist <= w.thicknessMm / 2 + 150);
    if (onAxis.some((w) => {
      const { L, o0, o1 } = axisOf(w);
      return o0 >= -1 && o1 <= L + 1;
    })) continue;
    for (const w of onAxis) {
      const { L, ux, uy, o0, o1 } = axisOf(w);
      if (o0 >= L - TOUCH && o0 <= L + TOUCH && o1 > L) {
        w.x2 = w.x1 + ux * o1;
        w.y2 = w.y1 + uy * o1;
        break;
      }
      if (o1 <= TOUCH && o1 >= -TOUCH && o0 < 0) {
        w.x1 += ux * o0;
        w.y1 += uy * o0;
        break;
      }
    }
  }
}

/** Intersection of two infinite lines, with the parameter along each. */
function intersect(a: LineMm, b: LineMm): { p: Point; ta: number; tb: number } | null {
  const dax = a.x2 - a.x1, day = a.y2 - a.y1, dbx = b.x2 - b.x1, dby = b.y2 - b.y1;
  const den = dax * dby - day * dbx;
  if (Math.abs(den) < 1e-9) return null;
  const ta = ((b.x1 - a.x1) * dby - (b.y1 - a.y1) * dbx) / den;
  const tb = ((b.x1 - a.x1) * day - (b.y1 - a.y1) * dax) / den;
  return { p: { x: a.x1 + dax * ta, y: a.y1 + day * ta }, ta, tb };
}

const angleCos = (a: LineMm, b: LineMm) => {
  const u = dir(a), v = dir(b);
  return Math.abs(u.x * v.x + u.y * v.y);
};

/** Step 2: move each free end onto the neighbouring wall's centerline. */
function snapEnds(walls: PlanWall[]): void {
  const COS_30 = Math.cos((30 * Math.PI) / 180);
  for (let i = 0; i < walls.length; i++) {
    for (const end of ['start', 'end'] as const) {
      const w = walls[i];
      const L = len(w);
      if (!L) continue;
      let best: { p: Point; dist: number } | null = null;
      for (let j = 0; j < walls.length; j++) {
        if (i === j) continue;
        const o = walls[j];
        if (angleCos(w, o) > COS_30) continue;
        const hit = intersect(w, o);
        if (!hit) continue;
        // How far the end must move along its own wall (+ = outward).
        const s = end === 'start' ? -hit.ta * L : (hit.ta - 1) * L;
        const reach = Math.min(600, Math.max(w.thicknessMm, o.thicknessMm) + 150);
        const back = o.thicknessMm / 2 + 60;
        if (s > reach || s < -back) continue;
        const Lo = len(o);
        const reachO = (Math.max(w.thicknessMm, o.thicknessMm) + 150) / (Lo || 1);
        if (hit.tb < -reachO || hit.tb > 1 + reachO) continue;
        if (!best || Math.abs(s) < best.dist) best = { p: hit.p, dist: Math.abs(s) };
      }
      if (!best) continue;
      if (end === 'start') {
        w.x1 = best.p.x;
        w.y1 = best.p.y;
      } else {
        w.x2 = best.p.x;
        w.y2 = best.p.y;
      }
    }
  }
}

/**
 * Step 2b: ends that almost meet become one corner. snapEnds moves each end
 * on its own, so two walls that stop at each other's inner face (or a few
 * centimetres short) keep separate end points and the planner draws an open
 * square there instead of a mitred corner. Ends within a wall thickness of
 * each other move together to the point closest to all their centerlines.
 */
function weldEnds(walls: PlanWall[]): void {
  type End = { w: PlanWall; end: 'start' | 'end' };
  const at = (e: End): Point => (e.end === 'start' ? { x: e.w.x1, y: e.w.y1 } : { x: e.w.x2, y: e.w.y2 });
  const ends: End[] = walls.flatMap((w) => [{ w, end: 'start' as const }, { w, end: 'end' as const }]);
  const used = new Set<End>();
  for (const seed of ends) {
    if (used.has(seed)) continue;
    const cluster = [seed];
    used.add(seed);
    // Grow transitively: a corner where three walls stop short is one cluster.
    for (let i = 0; i < cluster.length; i++) {
      const p = at(cluster[i]);
      for (const e of ends) {
        if (used.has(e) || e.w === cluster[i].w) continue;
        const q = at(e);
        const tol = Math.max(e.w.thicknessMm, cluster[i].w.thicknessMm, 100);
        if (Math.hypot(p.x - q.x, p.y - q.y) > tol) continue;
        // Parallel neighbours (a window band, a cabinet row) only weld when
        // they are practically touching; otherwise they are separate walls.
        if (angleCos(e.w, cluster[i].w) > Math.cos((15 * Math.PI) / 180) && Math.hypot(p.x - q.x, p.y - q.y) > 30) continue;
        cluster.push(e);
        used.add(e);
      }
    }
    weldCluster(cluster, at);
  }
}

/** Sideways slack an end may move when welded; more would tilt the wall. */
const WELD_SIDEWAYS_MM = 20;

function weldCluster(start: { w: PlanWall; end: 'start' | 'end' }[], at: (e: { w: PlanWall; end: 'start' | 'end' }) => Point): void {
  let cluster = start;
  // Drop the ends that cannot reach the shared point without tilting, then retry.
  for (let round = 0; round < 3; round++) {
    if (cluster.length < 2 || new Set(cluster.map((e) => e.w)).size < cluster.length) return;
    // Least-squares point nearest every centerline.
    let a = 0, b = 0, c = 0, rx = 0, ry = 0;
    for (const e of cluster) {
      const u = dir(e.w), p = at(e);
      const m00 = 1 - u.x * u.x, m01 = -u.x * u.y, m11 = 1 - u.y * u.y;
      a += m00; b += m01; c += m11;
      rx += m00 * p.x + m01 * p.y;
      ry += m01 * p.x + m11 * p.y;
    }
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-6) return; // all parallel: nothing to meet at
    const target = { x: (c * rx - b * ry) / det, y: (a * ry - b * rx) / det };
    const reach = Math.max(...cluster.map((e) => e.w.thicknessMm), 100) * 1.5;
    const fits = cluster.filter((e) => {
      const p = at(e), u = dir(e.w);
      const dx = target.x - p.x, dy = target.y - p.y;
      return Math.hypot(dx, dy) <= reach && Math.abs(dx * -u.y + dy * u.x) <= WELD_SIDEWAYS_MM;
    });
    if (fits.length === cluster.length) {
      for (const e of cluster) {
        if (e.end === 'start') { e.w.x1 = target.x; e.w.y1 = target.y; }
        else { e.w.x2 = target.x; e.w.y2 = target.y; }
      }
      return;
    }
    cluster = fits;
  }
}

/** Step 3: split walls wherever another wall touches or crosses their interior. */
function splitAtJunctions(walls: PlanWall[]): PlanWall[] {
  const cuts: number[][] = walls.map(() => []);
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      if (angleCos(a, b) > PARALLEL_COS) continue;
      const hit = intersect(a, b);
      if (!hit) continue;
      const la = len(a), lb = len(b);
      const ea = SNAP_MM / la, eb = SNAP_MM / lb;
      const onA = hit.ta > -ea && hit.ta < 1 + ea, onB = hit.tb > -eb && hit.tb < 1 + eb;
      if (!onA || !onB) continue;
      if (hit.ta > ea && hit.ta < 1 - ea) cuts[i].push(hit.ta);
      if (hit.tb > eb && hit.tb < 1 - eb) cuts[j].push(hit.tb);
    }
  }
  const out: PlanWall[] = [];
  walls.forEach((w, i) => {
    const ts = [0, ...cuts[i].sort((p, q) => p - q), 1];
    for (let k = 0; k < ts.length - 1; k++) {
      const piece = {
        x1: w.x1 + (w.x2 - w.x1) * ts[k], y1: w.y1 + (w.y2 - w.y1) * ts[k],
        x2: w.x1 + (w.x2 - w.x1) * ts[k + 1], y2: w.y1 + (w.y2 - w.y1) * ts[k + 1],
        thicknessMm: w.thicknessMm,
      };
      if (len(piece) >= MIN_WALL_MM) out.push(piece);
    }
  });
  return out;
}

const ENTRANCE_MM = [700, 1300];

/**
 * An entrance is drawn as a threshold with an arrow, no swing: the detector
 * calls it a passage. A door-wide opening in a wall with outdoors (the
 * stairwell) on one side is the front door; inside the home it stays an opening.
 */
function isEntrance(o: PlanOpening, walls: PlanWall[], rooms: Point[][]): boolean {
  if (!rooms.length || o.widthMm < ENTRANCE_MM[0] || o.widthMm > ENTRANCE_MM[1]) return false;
  const w = walls[o.wallIndex];
  const L = len(w);
  // o.t runs from the wall's first end towards its second; facesOutside measures along dir(), which flips a wall
  // drawn right to left (Treor's kitchen opening was probed past the wall's far end and read as the way out).
  const u = dir(w);
  const mid = ((w.x2 - w.x1) * u.x + (w.y2 - w.y1) * u.y >= 0 ? 1 : -1) * o.t * L;
  return facesOutside(w, w, mid - o.widthMm / 2, mid + o.widthMm / 2, rooms);
}

/** Step 4: host each opening on the wall it sits in. */
function hostOpenings(walls: PlanWall[], lines: LineMm[], kind: PlanOpening['kind'], reach = 150): PlanOpening[] {
  const out: PlanOpening[] = [];
  for (const d of lines) {
    const width = len(d);
    const mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
    let best: { wallIndex: number; t: number; dist: number } | null = null;
    for (let wallIndex = 0; wallIndex < walls.length; wallIndex++) {
      const w = walls[wallIndex];
      if (angleCos(w, d) < PARALLEL_COS) continue;
      const L = len(w);
      const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
      const along = (mx - w.x1) * ux + (my - w.y1) * uy;
      if (along < width / 2 - 1 || along > L - width / 2 + 1) continue;
      const dist = Math.abs((mx - w.x1) * -uy + (my - w.y1) * ux);
      if (dist > w.thicknessMm / 2 + reach) continue;
      if (!best || dist < best.dist) best = { wallIndex, t: along / L, dist };
    }
    if (!best) continue;
    const opening: PlanOpening = { wallIndex: best.wallIndex, t: best.t, widthMm: Math.round(width), kind };
    if (d.swing) {
      const w = walls[best.wallIndex];
      const L = len(w);
      const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
      const hingeAlong = (d.swing.hinge.x - w.x1) * ux + (d.swing.hinge.y - w.y1) * uy;
      opening.hingeAtStart = hingeAlong < best.t * L;
      opening.swingsLeft = (d.swing.leaf.x - d.swing.hinge.x) * -uy + (d.swing.leaf.y - d.swing.hinge.y) * ux > 0;
    }
    out.push(opening);
  }
  return out;
}

/**
 * Architects often draw both edges of a door's opening (one per wall face),
 * and both come back as thresholds on the same wall. One door per overlap:
 * the wider edge, which runs jamb to jamb.
 */
function dedupeOpenings(walls: PlanWall[], openings: PlanOpening[]): PlanOpening[] {
  const kept: PlanOpening[] = [];
  for (const o of [...openings].sort((a, b) => b.widthMm - a.widthMm)) {
    const L = len(walls[o.wallIndex]);
    const span = (p: PlanOpening) => [p.t * L - p.widthMm / 2, p.t * L + p.widthMm / 2];
    const [a0, a1] = span(o);
    const clash = kept.some((k) => {
      if (k.wallIndex !== o.wallIndex) return false;
      const [b0, b1] = span(k);
      return Math.min(a1, b1) - Math.max(a0, b0) > 0.5 * Math.min(a1 - a0, b1 - b0);
    });
    if (!clash) kept.push(o);
  }
  return kept;
}

/**
 * Wall ends that meet nothing: no other wall end at the same point and no
 * other wall's centerline through it. The planner only joins (miters) ends
 * that share a point, so each of these renders as an open square corner.
 */
export function unjoinedEnds(walls: PlanWall[], tolMm = 1): Point[] {
  const out: Point[] = [];
  walls.forEach((w, i) => {
    for (const p of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const met = walls.some((o, j) => {
        if (i === j) return false;
        if (Math.hypot(o.x1 - p.x, o.y1 - p.y) <= tolMm || Math.hypot(o.x2 - p.x, o.y2 - p.y) <= tolMm) return true;
        const L = len(o);
        const t = ((p.x - o.x1) * (o.x2 - o.x1) + (p.y - o.y1) * (o.y2 - o.y1)) / (L * L);
        if (t <= 0 || t >= 1) return false;
        return Math.abs((p.x - o.x1) * (o.y2 - o.y1) - (p.y - o.y1) * (o.x2 - o.x1)) / L <= tolMm;
      });
      if (!met) out.push(p);
    }
  });
  return out;
}

/** An end that meets no other end and stands on no other wall's centreline. */
function isLoose(walls: PlanWall[], self: PlanWall, p: Point): boolean {
  return !walls.some((o) => {
    if (o === self) return false;
    if (Math.hypot(o.x1 - p.x, o.y1 - p.y) <= SNAP_MM || Math.hypot(o.x2 - p.x, o.y2 - p.y) <= SNAP_MM) return true;
    const L = len(o);
    const t = ((p.x - o.x1) * (o.x2 - o.x1) + (p.y - o.y1) * (o.y2 - o.y1)) / (L * L);
    return t > 0 && t < 1 && Math.abs((p.x - o.x1) * (o.y2 - o.y1) - (p.y - o.y1) * (o.x2 - o.x1)) / L <= 1;
  });
}

/** Does the end p of wall `self` lie inside another wall's band, that wall running across it? */
export function inCrossingWall(walls: PlanWall[], self: PlanWall, p: Point): boolean {
  const COS_60 = 0.5;
  return walls.some((o) => {
    if (o === self || angleCos(self, o) > COS_60) return false;
    const L = len(o);
    if (L < 1) return false;
    const t = ((p.x - o.x1) * (o.x2 - o.x1) + (p.y - o.y1) * (o.y2 - o.y1)) / (L * L);
    if (t <= 0 || t >= 1) return false;
    const off = Math.abs((p.x - o.x1) * (o.y2 - o.y1) - (p.y - o.y1) * (o.x2 - o.x1)) / L;
    return off <= o.thicknessMm / 2 + 30;
  });
}

/** Widest gap in a wall line that is still an opening in that wall, not open floor. */
const BRIDGE_GAP_MM = 1200;
/** Narrower than this nobody walks through: the gap is filled with wall. */
const PASSAGE_MIN_MM = 500;

/**
 * Step 2c: two loose ends on one wall line, a door's width apart, are one
 * wall with an opening in it. Left apart, the planner's rooms never closed
 * and a room imported from the drawing did not follow its walls (Cowork F208:
 * Jossi's Layout sheet left 49 of 102 wall ends loose, 2 of 8 rooms bound).
 */
function closeLineGaps(walls: PlanWall[]): { walls: PlanWall[]; passages: LineMm[] } {
  const passages: LineMm[] = [];
  const out = walls.map((w) => ({ ...w }));
  let merged = true;
  while (merged) {
    merged = false;
    search: for (let i = 0; i < out.length; i++) {
      for (let j = 0; j < out.length; j++) {
        if (i === j) continue;
        const a = out[i];
        const b = out[j];
        if (angleCos(a, b) < PARALLEL_COS) continue;
        const aEnd = { x: a.x2, y: a.y2 };
        const aStart = { x: a.x1, y: a.y1 };
        // Orient both along the same direction, a before b.
        const d = dir(a);
        const along = (p: Point) => p.x * d.x + p.y * d.y;
        const [a0, a1] = along(aStart) <= along(aEnd) ? [aStart, aEnd] : [aEnd, aStart];
        const bs = { x: b.x1, y: b.y1 };
        const be = { x: b.x2, y: b.y2 };
        const [b0, b1] = along(bs) <= along(be) ? [bs, be] : [be, bs];
        const gap = along(b0) - along(a1);
        if (gap <= SNAP_MM || gap > BRIDGE_GAP_MM) continue;
        // On one line: b's near end sits on a's centreline, sideways.
        const side = Math.abs((b0.x - a0.x) * d.y - (b0.y - a0.y) * d.x);
        if (side > 30) continue;
        if (!isLoose(out, a, a1) || !isLoose(out, b, b0)) continue;
        // An end standing in a crossing wall is a T, not a jamb: bridging from
        // it runs the wall on across the next room (a partition carried over
        // a corridor, along the dashes of a wall being torn down).
        if (inCrossingWall(out, a, a1) || inCrossingWall(out, b, b0)) continue;
        if (gap >= PASSAGE_MIN_MM) passages.push({ x1: a1.x, y1: a1.y, x2: b0.x, y2: b0.y });
        out[i] = { x1: a0.x, y1: a0.y, x2: b1.x, y2: b1.y, thicknessMm: Math.max(a.thicknessMm, b.thicknessMm) };
        out.splice(j, 1);
        merged = true;
        break search;
      }
    }
  }
  return { walls: out, passages };
}

/**
 * Step 2d: an end that stops at another wall's face, or a few millimetres off
 * its centreline, goes onto the centreline — a T the room detection can see
 * (it joins within a millimetre, by design: it rewrites rooms from it).
 */
function seatTees(walls: PlanWall[]): void {
  const COS_30 = Math.cos((30 * Math.PI) / 180);
  for (const w of walls) {
    for (const end of ['start', 'end'] as const) {
      const p = end === 'start' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
      if (!isLoose(walls, w, p)) continue;
      let best: { p: Point; move: number } | null = null;
      for (const o of walls) {
        if (o === w || angleCos(w, o) > COS_30) continue;
        const hit = intersect(w, o);
        if (!hit || hit.tb <= 0 || hit.tb >= 1) continue;
        const move = Math.hypot(hit.p.x - p.x, hit.p.y - p.y);
        if (move > o.thicknessMm / 2 + 30) continue;
        if (!best || move < best.move) best = { p: hit.p, move };
      }
      if (!best) continue;
      if (end === 'start') {
        w.x1 = best.p.x;
        w.y1 = best.p.y;
      } else {
        w.x2 = best.p.x;
        w.y2 = best.p.y;
      }
    }
  }
}

const fixtureBox = (f: Fixture): Point[] => [
  { x: f.x - f.w / 2, y: f.y - f.h / 2 },
  { x: f.x + f.w / 2, y: f.y - f.h / 2 },
  { x: f.x + f.w / 2, y: f.y + f.h / 2 },
  { x: f.x - f.w / 2, y: f.y + f.h / 2 },
];

export function toPlanWalls(
  strips: WallStrip[],
  doors: LineMm[],
  passages: LineMm[],
  /** Detected room outlines; windows are only looked for in walls facing out. */
  rooms: Point[][] = [],
  /** Detected fixtures; a room edge along one is a cabinet front, not a wall. */
  fixtures: Fixture[] = [],
  /** Wall body the detector could not pair into strips; see DetectResult.bodies. */
  bodies: Point[][] = [],
  /**
   * How far (mm) beyond a wall's face an opening line may lie and still be in
   * that wall. A drawing puts its thresholds in the wall (150); a sketch's
   * doors come from where two grown rooms met, which can be a hand's width off.
   */
  hostReachMm = 150,
  /** The rooms (same objects as in `rooms`) that are balconies: outdoors for glass, rooms for walls. */
  balconies: Point[][] = [],
  /** A read picture: is there a line here? Room sides without one get no wall (see outlineWalls). */
  drawn?: (p: Point, along?: Point) => boolean,
  /** A read picture's windows (the gaps it closed): the wall runs on straight and the window is set in it. */
  glass: LineMm[] = [],
  /** A read picture: each wall's drawn band. The wall takes its place and thickness from it (fitToInk). */
  inkBand?: InkBandProbe,
): { walls: PlanWall[]; openings: PlanOpening[]; railings: number[]; balconiesWithoutDoor: number; inkShare: number[] } {
  const table = tableRows(strips);
  if (table.size) strips = strips.filter((s) => !table.has(s));
  // Glass toward a balcony looks out like glass toward the street.
  const indoor = rooms.filter((r) => !balconies.includes(r));
  // A wall stub between two built-in cabinets has no room on either side, yet
  // it looks into the home: the cabinets stand indoors.
  const lookIn = indoor.length ? [...indoor, ...fixtures.map(fixtureBox)] : indoor;
  // Glass drawn across a wall with unbroken faces: a window where the wall faces out.
  const glazed = strips.filter((s) => s.glazed && (!indoor.length || facesOutside(s, s, 0, len(s), lookIn)));
  const banded = mergeWindowBands(joinCollinear(strips, [...doors, ...passages]), lookIn);
  banded.windows.push(...glazed.map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 })));
  // Merged window walls now line up with the solid wall beside them: join
  // again, and merge again — a join can bring two halves of one band together.
  const again = mergeWindowBands(joinCollinear(banded.walls, [...doors, ...passages, ...banded.windows]), lookIn);
  banded.windows.push(...again.windows);
  const joined = joinCollinear(again.walls, [...doors, ...passages, ...banded.windows]);
  // A read picture's balcony is walled off by facade all along the home, its door the glass line in it.
  const facade = drawn && balconies.length ? balconyFacades(balconies, indoor, drawn) : { walls: [], doors: [] };
  joined.push(...facade.walls);
  // Room sides no wall covers were drawn with a single line: give them a wall.
  const outlined = outlineWalls(joined, rooms, fixtures, bodies, drawn);
  joined.push(...outlined);
  if (inkBand) fitToInk(joined, inkBand, [...doors, ...passages, ...banded.windows, ...glass]);
  extendThroughOpenings(joined, [...doors, ...passages]);
  snapEnds(joined);
  weldEnds(joined);
  const bridged = closeLineGaps(joined);
  seatTees(bridged.walls);
  const walls = evenRuns(splitAtJunctions(bridged.walls.filter((w) => len(w) >= MIN_WALL_MM)));
  const openings = dedupeOpenings(walls, [
    ...hostOpenings(walls, doors.filter((d) => !d.sliding), 'door', hostReachMm),
    ...hostOpenings(walls, doors.filter((d) => d.sliding), 'sliding', hostReachMm),
    ...hostOpenings(walls, [...passages, ...bridged.passages], 'passage', hostReachMm).map((o) => (isEntrance(o, walls, rooms) ? { ...o, kind: 'door' as const } : o)),
    ...hostOpenings(walls, banded.windows, 'window'),
    ...hostOpenings(walls, glass, 'window', hostReachMm),
  ]);
  openings.push(...facadeDoors(walls, openings, facade.doors, indoor, balconies, hostReachMm));
  const marked = markBalconyDoors(openings, walls, indoor, balconies);
  // Room sides a picture gives no line are boundaries already (outlineWalls asks `drawn`); a vector side is its own line.
  const ink = [...strips, ...(drawn ? [] : outlined), ...doors, ...passages, ...bridged.passages, ...banded.windows, ...glass];
  return {
    walls,
    openings: marked.openings,
    railings: railingWalls(walls, marked.openings, indoor, balconies),
    balconiesWithoutDoor: marked.withoutDoor,
    inkShare: inkShares(walls, ink, drawn),
  };
}

/** A band this far off the wall's line, mm, is another line (a cabinet front, a parallel wall), not its own. */
const INK_REACH_MM = 150;
/** Thinnest and thickest wall a drawn band makes, mm; outside, the read wall stays as it is. Thinner is a pen line
 * (ho04 draws its walls as single 40–60 mm lines), which says nothing about how thick the wall is. */
const INK_MIN_MM = 80;
const INK_MAX_MM = 400;
/** Thicknesses are written in steps of this, mm: a pixel is ~13 mm and the scale is known to a few per cent. */
const INK_STEP_MM = 10;

/**
 * A picture's wall is as thick as its ink and lies on it (beslut 13 dec § 7, S1). The reader gives every wall it
 * makes from a room's outline 100 mm, while the drawn band is 150 to 250: the wall stood thin, with a strip of
 * nothing between it and the room on its far side. Each wall whose band is clear takes the band's middle and width;
 * one whose band is not clear takes its neighbour's on the same line (alongNeighbour), else stays as read. Done
 * before the corners are welded, so the welds follow. Measured on 17 pictures (`--band-test`): walls more than
 * 20 mm thinner than their ink 223 → 6 of 309, the strip toward the far room median 59 → 2 mm.
 */
export function fitToInk(walls: PlanWall[], band: InkBandProbe, openings: LineMm[]): void {
  // Doors and windows are left out of the band: a window's thin frame is not the wall's ink.
  const read = walls.map((w) => {
    const b = band(w, holesIn(w, openings));
    return b && Math.abs(b.centre) <= INK_REACH_MM && b.width >= INK_MIN_MM && b.width <= INK_MAX_MM ? b : null;
  });
  // A piece with no clear band of its own (the stretch across a window) goes with the wall it continues, so the
  // run stays straight: left where it was, its neighbours moved, a gap opened that became a door.
  const fits = read.map((b, i) => b ?? alongNeighbour(walls, read, i));
  walls.forEach((w, i) => {
    const b = fits[i];
    if (!b) return;
    const L = len(w);
    const nx = -(w.y2 - w.y1) / L, ny = (w.x2 - w.x1) / L;
    w.x1 += nx * b.centre; w.y1 += ny * b.centre;
    w.x2 += nx * b.centre; w.y2 += ny * b.centre;
    w.thicknessMm = Math.round(b.width / INK_STEP_MM) * INK_STEP_MM;
  });
}

/** Two pieces of one straight wall: parallel, on one line within this, mm. */
const RUN_LINE_MM = 30;
/** ...and their ends at most this far apart, mm (a window or door between them). */
const RUN_GAP_MM = 2000;

/** The band of the nearest clear piece on the same line as wall i, given in wall i's own frame. */
function alongNeighbour(walls: PlanWall[], read: ({ centre: number; width: number } | null)[], i: number): { centre: number; width: number } | null {
  const w = walls[i];
  const L = len(w) || 1;
  const u = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L };
  let best: { gap: number; centre: number; width: number } | null = null;
  walls.forEach((o, j) => {
    const b = read[j];
    if (!b || j === i) return;
    const Lo = len(o) || 1;
    const uo = { x: (o.x2 - o.x1) / Lo, y: (o.y2 - o.y1) / Lo };
    const cos = u.x * uo.x + u.y * uo.y;
    if (Math.abs(cos) < PARALLEL_COS) return;
    // How far o's line is from w's, across w (positive along w's left normal).
    const across = -(o.x1 - w.x1) * u.y + (o.y1 - w.y1) * u.x;
    if (Math.abs(across) > RUN_LINE_MM) return;
    const a = (o.x1 - w.x1) * u.x + (o.y1 - w.y1) * u.y, c = (o.x2 - w.x1) * u.x + (o.y2 - w.y1) * u.y;
    const gap = Math.max(0, Math.min(a, c) - L, -Math.max(a, c));
    if (gap > RUN_GAP_MM || (best && best.gap <= gap)) return;
    // o's band centre is along o's normal; on w's normal it is the same with the sign of cos, plus where o's line is.
    best = { gap, centre: across + Math.sign(cos) * b.centre, width: b.width };
  });
  return best ? { centre: (best as { centre: number }).centre, width: (best as { width: number }).width } : null;
}

/** The openings lying in a wall, as stretches along it (0–1 from its start, and a width, mm). */
function holesIn(w: PlanWall, openings: LineMm[]): { t: number; widthMm: number }[] {
  const L = len(w) || 1;
  const u = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L };
  const out: { t: number; widthMm: number }[] = [];
  for (const o of openings) {
    const mx = (o.x1 + o.x2) / 2 - w.x1, my = (o.y1 + o.y2) / 2 - w.y1;
    const along = mx * u.x + my * u.y, across = Math.abs(mx * u.y - my * u.x);
    if (across > w.thicknessMm / 2 + INK_REACH_MM * 2 || along < -INK_REACH_MM || along > L + INK_REACH_MM) continue;
    out.push({ t: along / L, widthMm: len(o) });
  }
  return out;
}

/** Pieces of one straight run thinner than this many times the thickest are the same wall read unevenly. */
const EVEN_RUN_RATIO = 2;

/**
 * One straight wall read as pieces of three thicknesses (a wall, a window band, a wall) is one wall: pieces
 * end to end on the same line whose thicknesses differ by less than 2× take the run's length-weighted median
 * (BACKLOG planner-polish-after-import-2026-10-19 punkt 8). A facade beside a glass line (more than 2×) stays.
 */
function evenRuns(walls: PlanWall[]): PlanWall[] {
  const parent = walls.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const ends = (w: PlanWall) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }];
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const a = walls[i], b = walls[j];
    if (angleCos(a, b) < PARALLEL_COS) continue;
    if (Math.max(a.thicknessMm, b.thicknessMm) >= EVEN_RUN_RATIO * Math.min(a.thicknessMm, b.thicknessMm)) continue;
    if (!ends(a).some((p) => ends(b).some((q) => Math.hypot(p.x - q.x, p.y - q.y) <= 1))) continue;
    // End to end on one line, not a corner: the far ends lie on the same line too.
    const d = dir(a), n = { x: -d.y, y: d.x };
    if (ends(b).some((q) => Math.abs((q.x - a.x1) * n.x + (q.y - a.y1) * n.y) > 1)) continue;
    parent[root(j)] = root(i);
  }
  const runs = new Map<number, number[]>();
  walls.forEach((_, i) => runs.set(root(i), [...(runs.get(root(i)) ?? []), i]));
  const out = walls.slice();
  for (const run of runs.values()) {
    if (run.length < 2 || new Set(run.map((i) => walls[i].thicknessMm)).size < 2) continue;
    const byThickness = [...run].sort((x, y) => walls[x].thicknessMm - walls[y].thicknessMm);
    const total = run.reduce((sum, i) => sum + len(walls[i]), 0);
    let acc = 0, median = walls[byThickness[0]].thicknessMm;
    for (const i of byThickness) {
      acc += len(walls[i]);
      if (acc >= total / 2) { median = walls[i].thicknessMm; break; }
    }
    for (const i of run) out[i] = { ...walls[i], thicknessMm: median };
  }
  return out;
}

/**
 * The balcony doors balconyFacades read off a picture's facade, each where the balcony has no door
 * yet (the model's or the geometry's comes first), in what is left of the stretch once the other
 * openings in it are cut out: a glazed patio front is the model's windows, not one long door (ho01).
 */
function facadeDoors(walls: PlanWall[], openings: PlanOpening[], doors: (LineMm & { balcony: number })[], indoor: Point[][], balconies: Point[][], reach: number): PlanOpening[] {
  return doors.flatMap((d) => {
    const balcony = balconies[d.balcony];
    if (openings.some((o) => (DOOR_KINDS.has(o.kind) || (o.kind === 'passage' && o.widthMm >= BALCONY_DOOR_MIN_MM)) && between(o, walls[o.wallIndex], indoor, balcony))) return [];
    const [door] = hostOpenings(walls, [d], 'balcony_door', reach);
    if (!door) return [];
    // What else opens in the stretch is cut out of it (a window snapped to the facade's end); the longest piece left is the door.
    const L = len(walls[door.wallIndex]);
    let pieces: [number, number][] = [[door.t * L - door.widthMm / 2, door.t * L + door.widthMm / 2]];
    for (const o of openings.filter((q) => q.wallIndex === door.wallIndex)) {
      const lo = o.t * L - o.widthMm / 2, hi = o.t * L + o.widthMm / 2;
      pieces = pieces.flatMap(([a, b]): [number, number][] => {
        if (hi <= a || lo >= b) return [[a, b]];
        const left: [number, number] = [a, Math.min(lo, b)], right: [number, number] = [Math.max(hi, a), b];
        return [left, right].filter(([x, y]) => y > x);
      });
    }
    const [a, b] = pieces.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0] ?? [0, 0];
    return b - a >= BALCONY_DOOR_MIN_MM ? [{ ...door, t: (a + b) / 2 / L, widthMm: Math.round(b - a) }] : [];
  });
}

const BALCONY_DOOR_MIN_MM = 600;
/** A wall at most this share as thick as the facade beside it is glass drawn as a line. */
const GLASS_LINE_SHARE = 0.5;
const DOOR_KINDS: ReadonlySet<PlanOpening['kind']> = new Set(['door', 'sliding', 'balcony_door']);

/**
 * A balcony is reached through a door, but a plan without door leaves draws
 * that door as glass in the facade, the same as a window. Glass with panes
 * is therefore never guessed to be the door: in rev E the widest glass toward
 * each balcony was Rum 1's and Rum 3's window, while the doors are in Rum 2
 * and the living room (Carl 2026-10-15; the room that shares the longest edge
 * was tried and points at the same wrong rooms). What rev E does draw for
 * those two doors is ONE thin line between the facade pier and the next
 * facade, 100 mm against a 300–360 mm facade: a glass door seen from above,
 * no leaf. So the door is an opening without glass (a gap in the wall)
 * ≥ 600 mm, or else such a glass line (`glassLine`). A balcony left without
 * one is counted, and the import says so.
 */
function markBalconyDoors(
  openings: PlanOpening[],
  walls: PlanWall[],
  indoor: Point[][],
  balconies: Point[][]
): { openings: PlanOpening[]; withoutDoor: number } {
  const out = [...openings];
  let withoutDoor = 0;
  for (const balcony of balconies) {
    const toBalcony = (o: PlanOpening) => between(o, walls[o.wallIndex], indoor, balcony);
    if (out.some((o) => DOOR_KINDS.has(o.kind) && toBalcony(o))) continue;
    let best = -1;
    out.forEach((o, i) => {
      if (o.kind !== 'passage' || o.widthMm < BALCONY_DOOR_MIN_MM || !toBalcony(o)) return;
      if (best < 0 || o.widthMm > out[best].widthMm) best = i;
    });
    if (best >= 0) {
      out[best] = { ...out[best], kind: 'balcony_door' };
      continue;
    }
    const line = glassLine(walls, out, indoor, balcony);
    if (line >= 0) out.push({ wallIndex: line, t: 0.5, widthMm: len(walls[line]), kind: 'balcony_door' });
    else withoutDoor++;
  }
  return { openings: out, withoutDoor };
}

/**
 * The wall that is the balcony door drawn as a line: it runs between the
 * balcony and an indoor room along its whole length, holds no opening, is
 * ≥ 600 mm, and is at most half as thick as the thickest wall between that
 * balcony and the rooms (the facade). The longest such wall wins. A sketch
 * whose walls are all alike has no thin one, so it stays without door rather
 * than getting a guessed one.
 */
function glassLine(walls: PlanWall[], openings: PlanOpening[], indoor: Point[][], balcony: Point[]): number {
  const opened = new Set(openings.map((o) => o.wallIndex));
  const inRoom = (p: Point) => indoor.some((r) => insidePoly(p, r));
  const divides = walls.map((w) =>
    [0.25, 0.5, 0.75].every((t) => {
      const [a, b] = probes(w, t);
      return (insidePoly(a, balcony) && inRoom(b)) || (insidePoly(b, balcony) && inRoom(a));
    })
  );
  const facadeMm = Math.max(0, ...walls.filter((_, i) => divides[i]).map((w) => w.thicknessMm));
  let best = -1;
  walls.forEach((w, i) => {
    if (!divides[i] || opened.has(i) || len(w) < BALCONY_DOOR_MIN_MM || w.thicknessMm > facadeMm * GLASS_LINE_SHARE) return;
    if (best < 0 || len(w) > len(walls[best])) best = i;
  });
  return best;
}

/** The points either side of a wall at `t` (0–1), just past its faces. */
function probes(w: PlanWall, t: number): [Point, Point] {
  // The wall's own direction, not dir(): `t` runs from (x1, y1), and dir() may turn the wall round.
  const L = len(w) || 1;
  const u = { x: (w.x2 - w.x1) / L, y: (w.y2 - w.y1) / L }, n = { x: -u.y, y: u.x };
  const at = { x: w.x1 + u.x * t * L, y: w.y1 + u.y * t * L };
  const reach = w.thicknessMm / 2 + 300;
  return [
    { x: at.x + n.x * reach, y: at.y + n.y * reach },
    { x: at.x - n.x * reach, y: at.y - n.y * reach },
  ];
}

/** Does the opening have a room on one side of its wall and the balcony on the other? */
function between(o: PlanOpening, w: PlanWall, indoor: Point[][], balcony: Point[]): boolean {
  const inRoom = (p: Point) => indoor.some((r) => insidePoly(p, r));
  const [a, b] = probes(w, o.t);
  return (insidePoly(a, balcony) && inRoom(b)) || (insidePoly(b, balcony) && inRoom(a));
}

/**
 * The walls that are a balcony's railing: a balcony on one side, no indoor
 * room on the other, along their whole length, and nothing opening in them.
 * The facade between a room and its balcony stays a wall.
 */
function railingWalls(walls: PlanWall[], openings: PlanOpening[], indoor: Point[][], balconies: Point[][]): number[] {
  if (!balconies.length) return [];
  const opened = new Set(openings.map((o) => o.wallIndex));
  const inRoom = (p: Point) => indoor.some((r) => insidePoly(p, r));
  const onBalcony = (p: Point) => balconies.some((b) => insidePoly(p, b));
  return walls.flatMap((w, i) => {
    if (opened.has(i)) return [];
    const railing = [0.25, 0.5, 0.75].every((t) => {
      const [a, b] = probes(w, t);
      return (onBalcony(a) && !inRoom(b) && !onBalcony(b)) || (onBalcony(b) && !inRoom(a) && !onBalcony(a));
    });
    return railing ? [i] : [];
  });
}
