import type { Point } from './rooms.ts';

/** Douglas–Peucker on a closed ring, split at the point farthest from the first. */
export function simplifyRing(points: Point[], tol: number): Point[] {
  if (points.length < 4) return points;
  const ring = [...points, points[0]];
  const keep = new Uint8Array(ring.length);
  const rec = (a: number, b: number) => {
    const p = ring[a], q = ring[b];
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    let best = -1, dist = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((ring[i].x - p.x) * (q.y - p.y) - (ring[i].y - p.y) * (q.x - p.x)) / L;
      if (d > dist) { dist = d; best = i; }
    }
    if (best < 0 || dist <= tol) return;
    keep[best] = 1;
    rec(a, best);
    rec(best, b);
  };
  let far = 0;
  const d0 = (p: Point) => Math.hypot(p.x - points[0].x, p.y - points[0].y);
  points.forEach((p, i) => { if (d0(p) > d0(points[far])) far = i; });
  keep[0] = keep[far] = keep[ring.length - 1] = 1;
  rec(0, far);
  rec(far, ring.length - 1);
  return ring.filter((_, i) => keep[i]).slice(0, -1);
}
