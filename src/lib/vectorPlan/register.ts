/**
 * Where does this sheet sit on the plan we already have?
 *
 * An architect's sheets of one home (layout, flooring, electrical) share their
 * walls but not their place on the paper: Jossi's ceiling plan sits 25 pt left
 * and 55 pt down of her flooring plan. Read at the same scale, one shift puts
 * every wall of the new sheet on a wall of the plan. Each pair of parallel
 * walls votes for the shift that would put one on the other, weighted by the
 * length they share; the shift with most votes is checked by how much of the
 * sheet's walls it actually lands on the plan's.
 *
 * Translation only: sheets of one set are drawn at one scale and one rotation.
 * Pure, in mm, runs in the browser and in the evals.
 */

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Registration {
  dx: number;
  dy: number;
  /** Share of the sheet's axis-aligned wall length that lands on a plan wall. */
  fit: number;
}

/** Votes are counted in bins this wide, mm. */
const BIN_MM = 20;
/** A wall lands on a plan wall within this, mm (a wall's own thickness varies by sheet). */
const LAND_MM = 80;
/** Below this fit the sheet is not this plan, or not at this scale. */
export const REGISTER_MIN_FIT = 0.5;

type Axis = { at: number; lo: number; hi: number };

/** Vertical and horizontal walls as position + extent; slanted walls do not vote. */
function axes(lines: Line[]): { v: Axis[]; h: Axis[] } {
  const v: Axis[] = [], h: Axis[] = [];
  for (const l of lines) {
    const dx = Math.abs(l.x2 - l.x1), dy = Math.abs(l.y2 - l.y1);
    if (dx < 0.02 * dy) v.push({ at: (l.x1 + l.x2) / 2, lo: Math.min(l.y1, l.y2), hi: Math.max(l.y1, l.y2) });
    else if (dy < 0.02 * dx) h.push({ at: (l.y1 + l.y2) / 2, lo: Math.min(l.x1, l.x2), hi: Math.max(l.x1, l.x2) });
  }
  return { v, h };
}

/**
 * Best shift along one axis. `cross` is the shift already found along the
 * other axis (0 on the first pass): walls only vote when they also overlap
 * along their length once that shift is applied.
 */
function vote(sheet: Axis[], plan: Axis[], cross: number | null): Map<number, number> {
  const votes = new Map<number, number>();
  for (const a of sheet) {
    for (const b of plan) {
      const lo = cross === null ? 0 : Math.max(a.lo + cross, b.lo);
      const hi = cross === null ? Math.min(a.hi - a.lo, b.hi - b.lo) : Math.min(a.hi + cross, b.hi);
      const w = hi - lo;
      if (w <= 0) continue;
      const bin = Math.round((b.at - a.at) / BIN_MM);
      votes.set(bin, (votes.get(bin) ?? 0) + w);
    }
  }
  return votes;
}

/** The peak bin, refined to the weighted mean of it and its neighbours. */
function peak(votes: Map<number, number>): number | null {
  let best: number | null = null, bw = 0;
  for (const [bin, w] of votes) {
    const around = w + (votes.get(bin - 1) ?? 0) + (votes.get(bin + 1) ?? 0);
    if (around > bw) { bw = around; best = bin; }
  }
  if (best === null) return null;
  let s = 0, n = 0;
  for (const b of [best - 1, best, best + 1]) {
    const w = votes.get(b) ?? 0;
    s += b * w;
    n += w;
  }
  return (s / n) * BIN_MM;
}

/**
 * How much of the sheet's wall length lands on a plan wall after the shift,
 * counting the walls that fall where the plan is. A sheet can hold more than
 * the plan: the US set's E-100 draws the basement beside the first floor that
 * A-101 has, and its basement walls have nothing to land on (2026-10-15). As
 * long as most of the sheet lies elsewhere, though, it is measured whole: a
 * corner of overlap is no evidence.
 */
function landed(sheet: { v: Axis[]; h: Axis[] }, plan: { v: Axis[]; h: Axis[] }, dx: number, dy: number): number {
  const xs = [...plan.v.map((a) => a.at), ...plan.h.flatMap((a) => [a.lo, a.hi])];
  const ys = [...plan.h.map((a) => a.at), ...plan.v.flatMap((a) => [a.lo, a.hi])];
  const box = { x0: Math.min(...xs) - BOX_MARGIN_MM, x1: Math.max(...xs) + BOX_MARGIN_MM, y0: Math.min(...ys) - BOX_MARGIN_MM, y1: Math.max(...ys) + BOX_MARGIN_MM };
  const inBox = (x: number, y: number) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;
  let hit = 0, total = 0, hitIn = 0, totalIn = 0;
  const one = (as: Axis[], bs: Axis[], along: number, across: number, vertical: boolean) => {
    for (const a of as) {
      const len = a.hi - a.lo;
      let best = 0;
      for (const b of bs) {
        if (Math.abs(a.at + across - b.at) > LAND_MM) continue;
        best = Math.max(best, Math.min(a.hi + along, b.hi) - Math.max(a.lo + along, b.lo));
      }
      const got = Math.max(0, Math.min(len, best));
      total += len;
      hit += got;
      const mid = (a.lo + a.hi) / 2 + along, at = a.at + across;
      if (vertical ? inBox(at, mid) : inBox(mid, at)) {
        totalIn += len;
        hitIn += got;
      }
    }
  };
  one(sheet.v, plan.v, dy, dx, true);
  one(sheet.h, plan.h, dx, dy, false);
  if (!total) return 0;
  return totalIn >= total * MIN_INSIDE ? hitIn / totalIn : hit / total;
}

/** The plan's extent grows by this before a sheet wall counts as "where the plan is". */
const BOX_MARGIN_MM = 600;
/** At least this share of the sheet must lie where the plan is to be measured there alone. */
const MIN_INSIDE = 0.3;

export function registerSheet(sheetWalls: Line[], planWalls: Line[]): Registration | null {
  const sheet = axes(sheetWalls), plan = axes(planWalls);
  if (!sheet.v.length || !sheet.h.length || !plan.v.length || !plan.h.length) return null;
  // First a rough shift per axis from positions alone, then each refined with
  // the other applied, so walls far apart along their length stop voting.
  let dx = peak(vote(sheet.v, plan.v, null));
  let dy = peak(vote(sheet.h, plan.h, null));
  if (dx === null || dy === null) return null;
  for (let pass = 0; pass < 2; pass++) {
    dx = peak(vote(sheet.v, plan.v, dy)) ?? dx;
    dy = peak(vote(sheet.h, plan.h, dx)) ?? dy;
  }
  return { dx, dy, fit: landed(sheet, plan, dx, dy) };
}
