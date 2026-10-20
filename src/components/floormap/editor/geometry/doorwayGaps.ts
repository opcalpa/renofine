/**
 * Dörrbreda glapp blir osynliga öppningar (BACKLOG room-boundaries-and-free-rooms, beslut 2, 20 okt): when a hand-drawn
 * wall chain ends a doorway's width from another wall, the gap is an opening between two rooms, as the import already
 * reads it. Up to 1 200 mm always; up to 2 000 mm when the gap is shorter than half the wall line it sits in (a hole in a
 * wall, not the end of one); wider is one floor (an open kitchen). Pure: the caller adds the boundaries.
 */
import type { FloorMapShape } from '../../types';
import { mmToWorld, worldToMm } from '../core/units';

type P = { x: number; y: number };
type Seg = { id: string; a: P; b: P; thicknessMm: number };

const ALWAYS_MM = 1200;
const AT_MOST_MM = 2000;
/** Narrower than this is a slip of the hand, closed by "Stäng glappet", never an opening. */
const MIN_MM = 400;
/** Ends this close (mm) meet: no gap. */
const MEET_MM = 20;
const PARALLEL_COS = Math.cos((5 * Math.PI) / 180);

export interface DoorwayGap {
  from: P;
  to: P;
  widthMm: number;
}

const segOf = (w: FloorMapShape): Seg | null => {
  const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
  if (typeof c.x1 !== 'number') return null;
  return { id: w.id, a: { x: c.x1, y: c.y1! }, b: { x: c.x2!, y: c.y2! }, thicknessMm: w.thicknessMM ?? 100 };
};
const len = (s: Seg) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
const dist = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);

/** Is this end of s free: no other wall's end or body within reach? */
function isFree(end: P, s: Seg, all: Seg[]): boolean {
  const reach = mmToWorld(MEET_MM);
  return !all.some((o) => {
    if (o.id === s.id) return false;
    if (dist(end, o.a) <= reach || dist(end, o.b) <= reach) return true;
    const L = len(o);
    if (!L) return false;
    const ux = (o.b.x - o.a.x) / L, uy = (o.b.y - o.a.y) / L;
    const t = (end.x - o.a.x) * ux + (end.y - o.a.y) * uy;
    const d = Math.abs((end.x - o.a.x) * -uy + (end.y - o.a.y) * ux);
    return t > 0 && t < L && d <= mmToWorld(o.thicknessMm / 2 + MEET_MM);
  });
}

const accept = (gapMm: number, runMm: number) => gapMm >= MIN_MM && (gapMm <= ALWAYS_MM || (gapMm <= AT_MOST_MM && gapMm < runMm / 2));

/** The doorway gaps at the free ends of `drawn`, against every wall on the plan (`walls` includes `drawn`). */
export function doorwayGaps(drawn: FloorMapShape[], walls: FloorMapShape[]): DoorwayGap[] {
  const all = walls.filter((w) => w.type === 'wall').map(segOf).filter((s): s is Seg => !!s);
  const out: DoorwayGap[] = [];
  for (const s of drawn.map(segOf).filter((x): x is Seg => !!x)) {
    const L = len(s);
    if (!L) continue;
    for (const [end, other] of [[s.b, s.a], [s.a, s.b]] as const) {
      if (!isFree(end, s, all)) continue;
      // Outward along the wall from this end.
      const ux = (end.x - other.x) / L, uy = (end.y - other.y) / L;
      let best: { to: P; gap: number; run: number } | null = null;
      for (const o of all) {
        if (o.id === s.id) continue;
        const oL = len(o);
        if (!oL) continue;
        const ox = (o.b.x - o.a.x) / oL, oy = (o.b.y - o.a.y) / oL;
        if (Math.abs(ux * ox + uy * oy) >= PARALLEL_COS) {
          // The same wall line, broken: the nearer end of o straight ahead.
          const near = dist(end, o.a) < dist(end, o.b) ? o.a : o.b;
          const ahead = (near.x - end.x) * ux + (near.y - end.y) * uy;
          const off = Math.abs((near.x - end.x) * -uy + (near.y - end.y) * ux);
          if (ahead <= 0 || off > mmToWorld(Math.max(s.thicknessMm, o.thicknessMm) / 2) || !isFree(near, o, all)) continue;
          const gap = worldToMm(ahead);
          if (!best || gap < best.gap) best = { to: near, gap, run: worldToMm(L + oL + ahead) };
        } else {
          // Straight ahead onto o's body: the gap runs to its face; the boundary ends on its centre line (the T).
          const den = ux * oy - uy * ox;
          const t = ((o.a.x - end.x) * oy - (o.a.y - end.y) * ox) / den;
          const u = ((o.a.x - end.x) * uy - (o.a.y - end.y) * ux) / den;
          if (t <= 0 || u <= 0 || u >= oL) continue;
          const gap = worldToMm(t) - o.thicknessMm / 2;
          if (!best || gap < best.gap) best = { to: { x: end.x + ux * t, y: end.y + uy * t }, gap, run: worldToMm(L + t) };
        }
      }
      if (best && accept(best.gap, best.run) && !out.some((g) => dist(g.from, best!.to) < mmToWorld(MEET_MM) && dist(g.to, end) < mmToWorld(MEET_MM))) {
        out.push({ from: end, to: best.to, widthMm: Math.round(best.gap) });
      }
    }
  }
  return out;
}
