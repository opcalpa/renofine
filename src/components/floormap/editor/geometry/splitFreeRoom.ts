/**
 * Dela rum on a room that does not live in a wall loop (the import's rooms
 * stage, a hand-shaped floor, a room drawn without walls): the line is carried
 * to the room's own outline, from the edge where it starts to the edge where it
 * ends, and the polygon is cut there in two (Carl 2026-10-19, beslut M).
 */

interface Point {
  x: number;
  y: number;
}

export interface Chord {
  from: Point;
  to: Point;
  /** Index of the outline edge (points[i] → points[i + 1]) each end lies on. */
  fromEdge: number;
  toEdge: number;
}

const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

/**
 * The stretch of the line through a and b that lies inside the polygon around
 * the middle of a–b: a line that stops short of the outline is extended along
 * its own direction to the nearest edge on each side. Null when the middle of
 * a–b is outside the room.
 */
export function chordThrough(points: Point[], a: Point, b: Point): Chord | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9 || points.length < 3) return null;
  const ux = dx / len, uy = dy / len;
  const mid = len / 2;
  const hits: { t: number; edge: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const ex = q.x - p.x, ey = q.y - p.y;
    const den = cross(ux, uy, ex, ey);
    if (Math.abs(den) < 1e-12) continue;
    const t = cross(p.x - a.x, p.y - a.y, ex, ey) / den;
    const s = cross(p.x - a.x, p.y - a.y, ux, uy) / den;
    if (s < -1e-9 || s > 1 + 1e-9) continue;
    hits.push({ t, edge: i });
  }
  hits.sort((h, k) => h.t - k.t);
  const before = hits.filter((h) => h.t < mid).pop();
  const after = hits.find((h) => h.t > mid);
  if (!before || !after) return null;
  // Inside: an odd number of crossings before the middle (a vertex hit counts once).
  const crossings = new Set(hits.filter((h) => h.t < mid).map((h) => h.t.toFixed(6))).size;
  if (crossings % 2 === 0) return null;
  const at = (t: number) => ({ x: a.x + ux * t, y: a.y + uy * t });
  return { from: at(before.t), to: at(after.t), fromEdge: before.edge, toEdge: after.edge };
}

/** The polygon cut along a chord, as two rings; null when the chord does not divide it. */
export function splitAlong(points: Point[], c: Chord): [Point[], Point[]] | null {
  if (c.fromEdge === c.toEdge) return null;
  const n = points.length;
  const walk = (fromEdge: number, toEdge: number, start: Point, end: Point) => {
    const ring = [start];
    for (let i = (fromEdge + 1) % n; ; i = (i + 1) % n) {
      ring.push(points[i]);
      if (i === toEdge) break;
    }
    ring.push(end);
    return ring;
  };
  const one = walk(c.fromEdge, c.toEdge, c.from, c.to);
  const two = walk(c.toEdge, c.fromEdge, c.to, c.from);
  const clean = (r: Point[]) => r.filter((p, i) => i === 0 || Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y) > 1e-6);
  const [r1, r2] = [clean(one), clean(two)];
  return r1.length >= 3 && r2.length >= 3 ? [r1, r2] : null;
}

/** The nearest corner within reach, else the nearest point on an edge within reach. */
export function snapToOutline(p: Point, points: Point[], reach: number): { point: Point; corner: boolean } | null {
  let corner: Point | null = null;
  let best = reach;
  for (const v of points) {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d <= best) { best = d; corner = v; }
  }
  if (corner) return { point: { ...corner }, corner: true };
  let onEdge: Point | null = null;
  best = reach;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1)));
    const q = { x: a.x + t * ex, y: a.y + t * ey };
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= best) { best = d; onEdge = q; }
  }
  return onEdge ? { point: onEdge, corner: false } : null;
}

export function ringArea(points: Point[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    a += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return Math.abs(a) / 2;
}
