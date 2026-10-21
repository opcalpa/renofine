/**
 * Rounded corners (BACKLOG rounded-corners-on-polygons): a radius per corner
 * of a polygon — the funkis flat's rounded outer corners, the D-shaped end of
 * a niche, the round end of a bench. Flattened here into short segments, so
 * area, snapping, 3D and everything else that reads points keeps working on a
 * plain polygon.
 *
 * Pure. Points and radii in the same unit (world or mm).
 */

type Pt = { x: number; y: number };

/** Segments per quarter circle: smooth on screen, cheap for area and 3D. */
const SEGMENTS_PER_QUARTER = 8;

/**
 * The polygon with corner `i` rounded by `radii[i]` (0, null or missing =
 * sharp). A radius larger than the corner's two edges allow is shrunk to fit,
 * sharing an edge fairly with the neighbour's own radius.
 */
export function roundPolygon(
  points: Pt[],
  radii: ReadonlyArray<number | null | undefined> | null | undefined,
  segmentsPerQuarter = SEGMENTS_PER_QUARTER,
): Pt[] {
  const n = points.length;
  if (!radii || n < 3 || !radii.some((r) => (r ?? 0) > 0)) return points;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const r = radii[i] ?? 0;
    if (r <= 0) {
      out.push(p);
      continue;
    }
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const a = { x: prev.x - p.x, y: prev.y - p.y };
    const b = { x: next.x - p.x, y: next.y - p.y };
    const la = Math.hypot(a.x, a.y);
    const lb = Math.hypot(b.x, b.y);
    if (la === 0 || lb === 0) {
      out.push(p);
      continue;
    }
    const ua = { x: a.x / la, y: a.y / la };
    const ub = { x: b.x / lb, y: b.y / lb };
    const cos = Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y));
    const angle = Math.acos(cos); // interior angle between the two edges
    if (angle < 1e-3 || Math.PI - angle < 1e-3) {
      out.push(p);
      continue;
    }
    // Each edge is shared with the neighbouring corner: this corner may use its share of it.
    const share = (len: number, otherR: number | null | undefined) => ((otherR ?? 0) > 0 ? len / 2 : len);
    const maxTangent = Math.min(share(la, radii[(i - 1 + n) % n]), share(lb, radii[(i + 1) % n]));
    let tangent = r / Math.tan(angle / 2);
    let radius = r;
    if (tangent > maxTangent) {
      tangent = maxTangent;
      radius = tangent * Math.tan(angle / 2);
    }
    const start = { x: p.x + ua.x * tangent, y: p.y + ua.y * tangent };
    const end = { x: p.x + ub.x * tangent, y: p.y + ub.y * tangent };
    const bis = { x: ua.x + ub.x, y: ua.y + ub.y };
    const bl = Math.hypot(bis.x, bis.y);
    const centreDist = radius / Math.sin(angle / 2);
    const c = { x: p.x + (bis.x / bl) * centreDist, y: p.y + (bis.y / bl) * centreDist };
    const a0 = Math.atan2(start.y - c.y, start.x - c.x);
    const a1 = Math.atan2(end.y - c.y, end.x - c.x);
    // The short way round: the arc turns through π − angle.
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    const steps = Math.max(2, Math.ceil((Math.abs(sweep) / (Math.PI / 2)) * segmentsPerQuarter));
    for (let k = 0; k <= steps; k++) {
      const t = a0 + (sweep * k) / steps;
      out.push({ x: c.x + Math.cos(t) * radius, y: c.y + Math.sin(t) * radius });
    }
  }
  return out;
}

/**
 * Whether point i lies on a flattened arc rather than at a corner: the outline
 * turns less than 20° there. A room that follows a rounded wall corner carries
 * such points; they are no corners to grip or to weigh the middle by.
 */
export function isOnBend(points: Pt[], i: number): boolean {
  const n = points.length;
  if (n < 3) return false;
  const a = points[(i - 1 + n) % n], p = points[i], b = points[(i + 1) % n];
  const t1 = Math.atan2(p.y - a.y, p.x - a.x), t2 = Math.atan2(b.y - p.y, b.x - p.x);
  let turn = Math.abs(t2 - t1);
  if (turn > Math.PI) turn = 2 * Math.PI - turn;
  return turn < (20 * Math.PI) / 180;
}

/** Whether any corner is rounded. */
export function hasRoundedCorners(radii: ReadonlyArray<number | null | undefined> | null | undefined): boolean {
  return !!radii && radii.some((r) => (r ?? 0) > 0);
}
