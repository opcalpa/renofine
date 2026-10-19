/**
 * Stairs in a drawing's line work (BACKLOG library-stairs-and-recurring-objects-2026-10-19, beslut E
 * del 2): a flight is a row of evenly spaced, equally long parallel lines, its treads' nosings,
 * a step's going apart (200–340 mm) and a stair's width long (600–1 600 mm). The walking line's
 * arrow, where it is drawn, says which way it climbs: its tip is the top. Becomes the library's
 * straight stair at the flight's size; an L or a U is two flights, two stairs.
 *
 * A floor's tile grid is the same kind of row, crossed by a second row the other way: no stair.
 *
 * Pure: no DOM. Millimetres, plan space (y down).
 */

export interface StairLine {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  len: number;
}

export interface FoundStair {
  /** Centre, mm. */
  x: number;
  y: number;
  /** Width of the flight (the treads' length) and its run, mm. */
  across: number;
  along: number;
  /**
   * The library stair's rotation: 0 climbs toward -y (up the sheet), 90 toward +x, 180 toward +y,
   * 270 toward -x. Up the sheet or to the right when no arrow says.
   */
  rotationDeg: 0 | 90 | 180 | 270;
  /** The arrow was found (the direction is read, not assumed). */
  arrow: boolean;
  steps: number;
}

const TREAD_MIN = 600;
const TREAD_MAX = 1600;
const GOING_MIN = 200;
const GOING_MAX = 340;
/** A flight has at least this many nosings. */
const MIN_LINES = 5;
/** Steps equal to this share of their median. */
const SLACK = 0.15;
/** Nosings this close are one line drawn twice. */
const SAME = 20;
/** Lines this far off an axis are no stair's (plans are drawn square). */
const AXIS_TOL = Math.sin((3 * Math.PI) / 180);

interface Rung {
  /** Position across the run (y for a line along x), and the line's extent along itself. */
  at: number;
  lo: number;
  hi: number;
}

export function findStairs(lines: StairLine[]): FoundStair[] {
  const out: FoundStair[] = [];
  for (const alongX of [true, false]) {
    // Nosings along x make a flight that runs along y, and the other way round.
    const rungs: Rung[] = [];
    const cross: Rung[] = [];
    for (const l of lines) {
      const dx = l.bx - l.ax, dy = l.by - l.ay;
      const len = Math.hypot(dx, dy) || 1;
      const isAlong = alongX ? Math.abs(dy) <= AXIS_TOL * len : Math.abs(dx) <= AXIS_TOL * len;
      const isCross = alongX ? Math.abs(dx) <= AXIS_TOL * len : Math.abs(dy) <= AXIS_TOL * len;
      const r = alongX
        ? { at: (l.ay + l.by) / 2, lo: Math.min(l.ax, l.bx), hi: Math.max(l.ax, l.bx) }
        : { at: (l.ax + l.bx) / 2, lo: Math.min(l.ay, l.by), hi: Math.max(l.ay, l.by) };
      if (isAlong && len >= TREAD_MIN && len <= TREAD_MAX) rungs.push(r);
      else if (isCross) cross.push(alongX ? { at: (l.ax + l.bx) / 2, lo: Math.min(l.ay, l.by), hi: Math.max(l.ay, l.by) } : { at: (l.ay + l.by) / 2, lo: Math.min(l.ax, l.bx), hi: Math.max(l.ax, l.bx) });
    }
    for (const flight of flights(rungs)) {
      const first = flight[0].at, last = flight[flight.length - 1].at;
      const going = (last - first) / (flight.length - 1);
      const lo = median(flight.map((r) => r.lo)), hi = median(flight.map((r) => r.hi));
      const across = hi - lo;
      // A tile grid: more lines the other way that run the flight's whole length inside it.
      const crossing = cross.filter((c) => c.at > lo + 0.1 * across && c.at < hi - 0.1 * across && c.lo <= first + going && c.hi >= last - going);
      if (crossing.length >= 3) continue;
      const along = last - first + going;
      const mid = (first + last) / 2, centre = (lo + hi) / 2;
      const climbs = arrowTip(lines, alongX, centre, first - going, last + going, across);
      const toLow = climbs === null ? alongX : climbs < mid;
      const rotationDeg = alongX ? (toLow ? 0 : 180) : toLow ? 270 : 90;
      out.push({
        x: alongX ? centre : mid,
        y: alongX ? mid : centre,
        across,
        along,
        rotationDeg,
        arrow: climbs !== null,
        steps: flight.length,
      });
    }
  }
  return out;
}

/** Runs of rungs: equally long, lying over each other, a going apart. */
function flights(rungs: Rung[]): Rung[][] {
  const sorted = [...rungs].sort((a, b) => a.at - b.at);
  const used = new Set<Rung>();
  const out: Rung[][] = [];
  for (const start of sorted) {
    if (used.has(start)) continue;
    const run = [start];
    let step = 0;
    for (const r of sorted) {
      if (r.at <= run[run.length - 1].at + SAME || used.has(r)) continue;
      const prev = run[run.length - 1];
      const d = r.at - prev.at;
      if (d > GOING_MAX * (1 + SLACK)) break;
      if (d < GOING_MIN) continue;
      if (step && Math.abs(d - step) > SLACK * step) continue;
      const overlap = Math.min(r.hi, prev.hi) - Math.max(r.lo, prev.lo);
      if (overlap < 0.85 * Math.max(r.hi - r.lo, prev.hi - prev.lo)) continue;
      run.push(r);
      step = step ? (step * (run.length - 2) + d) / (run.length - 1) : d;
    }
    if (run.length >= MIN_LINES) {
      run.forEach((r) => used.add(r));
      out.push(run);
    }
  }
  return out;
}

/**
 * The tip of the walking line's arrow: two short strokes meeting at a point near the flight's
 * middle line, leaning back from it on both sides. Its position along the run, or null.
 */
function arrowTip(lines: StairLine[], alongX: boolean, centre: number, from: number, to: number, across: number): number | null {
  const ends = new Map<string, { at: number; off: number; side: number }[]>();
  for (const l of lines) {
    if (l.len < 40 || l.len > 0.5 * across) continue;
    for (const [px, py, qx, qy] of [[l.ax, l.ay, l.bx, l.by], [l.bx, l.by, l.ax, l.ay]]) {
      const at = alongX ? py : px, off = alongX ? px - centre : py - centre;
      if (at < from || at > to || Math.abs(off) > 60) continue;
      // The stroke leans away from the tip, to one side of the walking line.
      const dAt = (alongX ? qy : qx) - at, dOff = (alongX ? qx : qy) - (alongX ? px : py);
      if (Math.abs(dOff) < 0.25 * l.len || Math.abs(dAt) < 0.25 * l.len) continue;
      const key = `${Math.round(px / 25)},${Math.round(py / 25)}`;
      ends.set(key, [...(ends.get(key) ?? []), { at, off: Math.sign(dAt), side: Math.sign(dOff) }]);
    }
  }
  for (const list of ends.values()) {
    for (const a of list) for (const b of list) {
      // Both lean back the same way along the run, out to opposite sides.
      if (a.side !== b.side && a.off === b.off) return a.at;
    }
  }
  return null;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
