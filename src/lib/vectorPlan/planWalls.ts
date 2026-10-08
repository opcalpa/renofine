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

import type { Point, WallStrip } from './rooms.ts';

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
  kind: 'door' | 'passage';
}

type LineMm = { x1: number; y1: number; x2: number; y2: number };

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

/** Step 4: host each opening on the wall it sits in. */
function hostOpenings(walls: PlanWall[], lines: LineMm[], kind: PlanOpening['kind']): PlanOpening[] {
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
      if (dist > w.thicknessMm / 2 + 150) continue;
      if (!best || dist < best.dist) best = { wallIndex, t: along / L, dist };
    }
    if (best) out.push({ wallIndex: best.wallIndex, t: best.t, widthMm: Math.round(width), kind });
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

export function toPlanWalls(
  strips: WallStrip[],
  doors: LineMm[],
  passages: LineMm[],
): { walls: PlanWall[]; openings: PlanOpening[] } {
  const joined = joinCollinear(strips, [...doors, ...passages]);
  extendThroughOpenings(joined, [...doors, ...passages]);
  snapEnds(joined);
  const walls = splitAtJunctions(joined.filter((w) => len(w) >= MIN_WALL_MM));
  const openings = dedupeOpenings(walls, [...hostOpenings(walls, doors, 'door'), ...hostOpenings(walls, passages, 'passage')]);
  return { walls, openings };
}
