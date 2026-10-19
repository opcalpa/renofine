/**
 * Which way a drawn door opens: the hinge (the jamb the leaf turns on) and the
 * point where the open leaf ends. Read the same way the detector decides that
 * a threshold IS a door (rooms.ts isDoorway): the open leaf's tip stands about
 * square to the threshold, a leaf's length from the hinge, and the arc traces
 * that circle through the quarter between.
 *
 * Pure, millimetres.
 */

type Pt = { x: number; y: number };

export interface DoorSwing {
  hinge: Pt;
  /** The open leaf's tip: hinge + leaf length, square to the threshold, on the side it opens to. */
  leaf: Pt;
}

export function doorSwing(a: Pt, b: Pt, ink: Pt[], maxRatio = 1.12): DoorSwing | null {
  const w = Math.hypot(b.x - a.x, b.y - a.y);
  if (!w) return null;
  let best: { swing: DoorSwing; score: number } | null = null;
  for (const [hinge, far] of [[a, b], [b, a]] as [Pt, Pt][]) {
    const ux = (far.x - hinge.x) / w, uy = (far.y - hinge.y) / w;
    for (const side of [1, -1]) {
      const nx = -uy * side, ny = ux * side;
      const polar: { deg: number; d: number }[] = [];
      for (const p of ink) {
        const vx = p.x - hinge.x, vy = p.y - hinge.y;
        const d = Math.hypot(vx, vy);
        if (d < 0.7 * w || d > maxRatio * w) continue;
        // On this side of the threshold (a point on the line itself belongs to both).
        if (vx * nx + vy * ny < -0.02 * w) continue;
        const deg = (Math.acos(Math.max(-1, Math.min(1, (vx * ux + vy * uy) / d))) * 180) / Math.PI;
        if (deg <= 100) polar.push({ deg, d });
      }
      for (const tip of polar) {
        if (tip.deg < 75) continue;
        const onCircle = (lo: number, hi: number) => polar.filter((q) => q.deg >= lo && q.deg < hi && Math.abs(q.d - tip.d) < 0.12 * w).length;
        const parts = [onCircle(15, 35), onCircle(35, 55), onCircle(55, 75)];
        if (parts.some((n) => n === 0)) continue;
        const score = parts.reduce((s, n) => s + n, 0);
        if (!best || score > best.score) best = { swing: { hinge, leaf: { x: hinge.x + nx * w, y: hinge.y + ny * w } }, score };
      }
    }
  }
  return best?.swing ?? null;
}

/**
 * The planner's door, set to swing as drawn. `openingDirection` puts the hinge
 * at the opening's start ('left') or end ('right') along the wall; `swingSide`
 * says which side of the wall the leaf opens to ('left' = the wall's left,
 * (−uy, ux)). Without a reading, nothing is set and the planner's default stays.
 */
export function plannerSwing(o: { hingeAtStart?: boolean; swingsLeft?: boolean }): { openingDirection: 'left' | 'right'; swingSide: 'left' | 'right' } | null {
  if (o.hingeAtStart === undefined || o.swingsLeft === undefined) return null;
  return { openingDirection: o.hingeAtStart ? 'left' : 'right', swingSide: o.swingsLeft ? 'left' : 'right' };
}
