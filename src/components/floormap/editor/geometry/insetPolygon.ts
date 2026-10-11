/**
 * Shrink a simple polygon by a fixed distance: each edge moves inward and the
 * new corners are where neighbouring moved edges meet. Used to draw a zone
 * (underfloor heating) inside a room whose outline runs along the walls'
 * centre lines, so the dashed edge is not hidden under the wall.
 *
 * Very sharp corners are clamped so a spike cannot shoot out of the room;
 * a polygon too small for the inset comes back unchanged.
 */

interface Pt {
  x: number;
  y: number;
}

function signedArea(points: Pt[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function insetPolygon(points: Pt[], distance: number): Pt[] {
  const n = points.length;
  if (n < 3 || distance <= 0) return points;
  // Inward normal side depends on winding.
  const sign = signedArea(points) > 0 ? 1 : -1;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const cur = points[i];
    const next = points[(i + 1) % n];
    const n1 = inwardNormal(prev, cur, sign);
    const n2 = inwardNormal(cur, next, sign);
    if (!n1 || !n2) {
      out.push(cur);
      continue;
    }
    // Corner bisector; its length makes both edges move exactly `distance`.
    const bx = n1.x + n2.x;
    const by = n1.y + n2.y;
    const dot = n1.x * n2.x + n1.y * n2.y;
    const scale = distance / Math.max(0.25, (1 + dot) / 2) / 2;
    out.push({ x: cur.x + bx * scale, y: cur.y + by * scale });
  }
  // Too deep an inset turns edges around: every edge must keep its direction.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dot = (points[j].x - points[i].x) * (out[j].x - out[i].x) + (points[j].y - points[i].y) * (out[j].y - out[i].y);
    if (dot <= 0) return points;
  }
  return out;
}

function inwardNormal(a: Pt, b: Pt, sign: number): Pt | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return null;
  // For a counter-clockwise polygon (positive area) the inside is on the left.
  return { x: (-dy / len) * sign, y: (dx / len) * sign };
}
