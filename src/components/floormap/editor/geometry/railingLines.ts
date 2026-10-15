/**
 * A railing on the plan: two hairlines, round where two railings meet
 * (BACKLOG balcony-railing-and-rounded-corners).
 *
 * Railings that meet end to end, with nothing else at the joint, are one run;
 * each inner corner of a run is bent with the given radius (clamped so a
 * short piece is never overshot). The run's centre line is then offset half
 * the railing's thickness to each side. A run that ends on a wall simply
 * stops there (the wall is drawn over it); a free end gets a short cap.
 *
 * Pure: world points in, polylines out. The room keeps its straight corners;
 * the bend is drawing only.
 */

import type { Junction, Point } from './wallGraph';

export interface RailingSeg {
  id: string;
  a: Point;
  b: Point;
  /** World units. */
  thickness: number;
}

const ARC_STEPS = 8;

const sub = (p: Point, q: Point): Point => ({ x: p.x - q.x, y: p.y - q.y });
const add = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y });
const mul = (p: Point, k: number): Point => ({ x: p.x * k, y: p.y * k });
const len = (p: Point) => Math.hypot(p.x, p.y);
const unit = (p: Point): Point => {
  const l = len(p) || 1;
  return { x: p.x / l, y: p.y / l };
};

/** Runs of railings joined only to each other, as centre-line polylines. */
export function railingRuns(segs: RailingSeg[], junctionAt: (id: string, end: 'start' | 'end') => Junction | undefined) {
  const byId = new Map(segs.map((s) => [s.id, s]));
  const used = new Set<string>();
  // The other railing at this end, when the joint holds exactly two railings.
  const next = (id: string, end: 'start' | 'end') => {
    const j = junctionAt(id, end);
    if (!j || j.ends.length !== 2) return null;
    const other = j.ends.find((e) => e.wallId !== id);
    return other && byId.has(other.wallId) ? other : null;
  };
  const runs: { points: Point[]; closed: boolean; thickness: number; freeStart: boolean; freeEnd: boolean }[] = [];
  for (const seg of segs) {
    if (used.has(seg.id)) continue;
    // Walk back to the run's first piece (or all the way round a loop).
    let first = { wallId: seg.id, end: 'start' as 'start' | 'end' };
    const seen = new Set([seg.id]);
    for (;;) {
      const prev = next(first.wallId, first.end);
      if (!prev || seen.has(prev.wallId)) break;
      seen.add(prev.wallId);
      first = { wallId: prev.wallId, end: prev.end === 'start' ? 'end' : 'start' };
    }
    const points: Point[] = [];
    let cur: { wallId: string; end: 'start' | 'end' } | null = first;
    let closed = false;
    const startJunction = junctionAt(first.wallId, first.end);
    let lastExit: { wallId: string; end: 'start' | 'end' } = first;
    while (cur && !used.has(cur.wallId)) {
      used.add(cur.wallId);
      const s = byId.get(cur.wallId)!;
      const [from, to] = cur.end === 'start' ? [s.a, s.b] : [s.b, s.a];
      if (points.length === 0) points.push(from);
      points.push(to);
      const exit: 'start' | 'end' = cur.end === 'start' ? 'end' : 'start';
      lastExit = { wallId: cur.wallId, end: exit };
      const after = next(cur.wallId, exit);
      if (after && after.wallId === first.wallId) {
        closed = true;
        break;
      }
      cur = after ? { wallId: after.wallId, end: after.end } : null;
    }
    if (closed) points.pop();
    const endJunction = junctionAt(lastExit.wallId, lastExit.end);
    runs.push({
      points,
      closed,
      thickness: seg.thickness,
      freeStart: !closed && (!startJunction || startJunction.ends.length === 1),
      freeEnd: !closed && (!endJunction || endJunction.ends.length === 1),
    });
  }
  return runs;
}

/** Replace each inner corner with an arc of radius `r` (clamped to half the shorter neighbour). */
export function filletCorners(points: Point[], r: number, closed: boolean): Point[] {
  if (points.length < 3 || r <= 0) return points;
  const out: Point[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const inner = closed || (i > 0 && i < n - 1);
    if (!inner) {
      out.push(p);
      continue;
    }
    const prev = points[(i - 1 + n) % n];
    const nxt = points[(i + 1) % n];
    const u = unit(sub(prev, p));
    const v = unit(sub(nxt, p));
    const cos = Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y));
    const half = Math.acos(cos) / 2;
    // Straight on (or folded back): no corner to bend.
    if (half > Math.PI / 2 - 1e-3 || half < 1e-3) {
      out.push(p);
      continue;
    }
    const maxTangent = Math.min(len(sub(prev, p)), len(sub(nxt, p))) / 2;
    const tangent = Math.min(r / Math.tan(half), maxTangent);
    const radius = tangent * Math.tan(half);
    const t1 = add(p, mul(u, tangent));
    const t2 = add(p, mul(v, tangent));
    const centre = add(p, mul(unit(add(u, v)), radius / Math.sin(half)));
    const a1 = Math.atan2(t1.y - centre.y, t1.x - centre.x);
    let a2 = Math.atan2(t2.y - centre.y, t2.x - centre.x);
    // The short way round.
    while (a2 - a1 > Math.PI) a2 -= 2 * Math.PI;
    while (a1 - a2 > Math.PI) a2 += 2 * Math.PI;
    for (let k = 0; k <= ARC_STEPS; k++) {
      const a = a1 + ((a2 - a1) * k) / ARC_STEPS;
      out.push({ x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) });
    }
  }
  return out;
}

/** The polyline moved `d` to its left (negative: right), mitred at each vertex. */
export function offsetPolyline(points: Point[], d: number, closed: boolean): Point[] {
  const n = points.length;
  const normal = (a: Point, b: Point): Point => {
    const t = unit(sub(b, a));
    return { x: -t.y, y: t.x };
  };
  return points.map((p, i) => {
    const hasPrev = closed || i > 0;
    const hasNext = closed || i < n - 1;
    const nIn = hasPrev ? normal(points[(i - 1 + n) % n], p) : null;
    const nOut = hasNext ? normal(p, points[(i + 1) % n]) : null;
    if (!nIn) return add(p, mul(nOut!, d));
    if (!nOut) return add(p, mul(nIn, d));
    const m = unit(add(nIn, nOut));
    const cos = m.x * nOut.x + m.y * nOut.y;
    return add(p, mul(m, d / Math.max(cos, 0.3)));
  });
}

/** Everything to stroke for the railings: two lines per run plus caps at free ends. */
export function railingLines(
  segs: RailingSeg[],
  junctionAt: (id: string, end: 'start' | 'end') => Junction | undefined,
  radius: number
): { points: Point[]; closed: boolean }[] {
  const lines: { points: Point[]; closed: boolean }[] = [];
  for (const run of railingRuns(segs, junctionAt)) {
    const centre = filletCorners(run.points, radius, run.closed);
    const h = run.thickness / 2;
    const left = offsetPolyline(centre, h, run.closed);
    const right = offsetPolyline(centre, -h, run.closed);
    lines.push({ points: left, closed: run.closed }, { points: right, closed: run.closed });
    if (run.freeStart) lines.push({ points: [left[0], right[0]], closed: false });
    if (run.freeEnd) lines.push({ points: [left[left.length - 1], right[right.length - 1]], closed: false });
  }
  return lines;
}
