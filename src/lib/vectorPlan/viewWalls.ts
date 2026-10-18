/**
 * Which plan wall each view of an elevation sheet shows.
 *
 * Length alone is a weak key: a 890 mm WC wall is as long as a closet side in
 * the hall, and a 5.4 m kitchen wall as long as the corridor. But a sheet's
 * views are the walls of ONE room, side by side: the room whose walls explain
 * all the widths together is the room the sheet draws, and inside it each view
 * takes its own wall.
 *
 * Pure: widths and wall pages in, one page (or null) per view out.
 */

export interface ViewPage {
  /** The room the page belongs to. */
  roomKey: string;
  lengthMm: number;
}

export interface ViewFit<P extends ViewPage> {
  page: P;
  /** |view width − wall length| / wall length. */
  off: number;
}

/** A view off by more than this share counts as unexplained when rooms are compared. */
const CAP = 0.25;
/** Two views this close in width are one wall drawn twice (a revision beside the original). */
const SAME_VIEW = 0.015;

const offOf = (width: number, page: ViewPage) => Math.abs(width - page.lengthMm) / page.lengthMm;

/**
 * Each view its own wall in one room, closest fits first. Opposite walls of a
 * rectangle are equally long, so a second view of the same width takes the
 * next free wall; only when the room has no free wall left does a view share
 * one (a revised view drawn beside the original).
 */
function assignInRoom<P extends ViewPage>(widths: number[], pages: P[]): (ViewFit<P> | null)[] {
  const pairs = widths.flatMap((w, v) => pages.map((page, p) => ({ v, p, off: offOf(w, page) })));
  pairs.sort((a, b) => a.off - b.off);
  const out: (ViewFit<P> | null)[] = widths.map(() => null);
  const taken = new Map<number, number[]>();
  for (const { v, p, off } of pairs) {
    if (out[v] || taken.has(p) || off > CAP) continue;
    out[v] = { page: pages[p], off };
    taken.set(p, [v]);
  }
  for (const { v, p, off } of pairs) {
    if (out[v] || off > CAP) continue;
    const holders = taken.get(p) ?? [];
    if (!holders.every((h) => Math.abs(widths[h] - widths[v]) <= SAME_VIEW * widths[v])) continue;
    out[v] = { page: pages[p], off };
    taken.set(p, [...holders, v]);
  }
  return out;
}

/**
 * How well a room explains the sheet: each view's misfit (capped), plus the
 * share of the room's walls no view shows. A big room has a wall of almost
 * any length, but a sheet of four WC walls leaves most of it unexplained.
 */
function roomScore<P extends ViewPage>(fits: (ViewFit<P> | null)[], roomPages: P[]): number {
  const perimeter = roomPages.reduce((s, p) => s + p.lengthMm, 0);
  const shown = new Set(fits.flatMap((f) => (f ? [f.page] : [])));
  const explained = [...shown].reduce((s, p) => s + p.lengthMm, 0);
  const misfit = fits.reduce((s, f) => s + Math.min(f?.off ?? CAP, CAP), 0);
  return misfit + (perimeter ? 1 - explained / perimeter : 1);
}

export function assignViews<P extends ViewPage>(widths: number[], pages: P[]): (ViewFit<P> | null)[] {
  if (!pages.length) return widths.map(() => null);
  const global = widths.map((w) => pages.reduce<ViewFit<P> | null>((best, page) => {
    const off = offOf(w, page);
    return !best || off < best.off ? { page, off } : best;
  }, null));
  const rooms = new Map<string, P[]>();
  for (const p of pages) rooms.set(p.roomKey, [...(rooms.get(p.roomKey) ?? []), p]);
  let best: { fits: (ViewFit<P> | null)[]; score: number } | null = null;
  for (const roomPages of rooms.values()) {
    const fits = assignInRoom(widths, roomPages);
    const score = roomScore(fits, roomPages);
    if (!best || score < best.score) best = { fits, score };
  }
  // A view no wall of the chosen room explains (a sheet that also shows the hall) keeps its closest wall anywhere.
  return widths.map((_, v) => best?.fits[v] ?? global[v]);
}
