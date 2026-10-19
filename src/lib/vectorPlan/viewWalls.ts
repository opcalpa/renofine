/**
 * Which plan wall each view of an elevation sheet shows.
 *
 * Length alone is a weak key: a 890 mm WC wall is as long as a closet side in
 * the hall, and a 5.4 m kitchen wall as long as the corridor. But a sheet's
 * views are the walls of ONE room, side by side: the room whose walls explain
 * all the widths together is the room the sheet draws, and inside it each view
 * takes its own wall. Opposite walls are often exactly as long; a door drawn
 * in the view and an opening in the wall tell them apart.
 *
 * An architect draws a room's side as one view even where the wall steps: a
 * niche under the vanity, the alcove a door is set back in. The plan splits
 * such a side into several pages, so the pages of one side (same facing, a
 * step apart) are also tried together, as one wall as long as their span.
 *
 * Pure: widths and wall pages in, one page (or null) per view out.
 */

type Pt = { x: number; y: number };

export type Compass = 'north' | 'south' | 'east' | 'west';

export interface ViewPage {
  /** The room the page belongs to. */
  roomKey: string;
  lengthMm: number;
  /** A door (or an opening) in this wall, when known. */
  door?: boolean;
  /**
   * How much LONGER than the page a view may be and still fit, mm. A WC's
   * elevations run wall to wall behind the toilet's installation box, the
   * plan's room stops at the box (Jossi's WC: views 5–21 % longer).
   */
  slackMm?: number;
  /** Where the page runs (any units; `lengthMm` gives the scale) and which way it faces: lets a stepped side be read as one. */
  start?: Pt;
  end?: Pt;
  direction?: Compass;
}

/** A view: its width, or its width and whether a door stands in it. */
export type ViewIn = number | { widthMm: number; door?: boolean };

export interface ViewFit<P extends ViewPage> {
  /** The page to open: the longest page of the side the view matched. */
  page: P;
  /** The length the view was matched against: the page's, or the whole stepped side's. */
  spanMm: number;
  /** |view width − span| / span, a WC's installation box forgiven (`slackMm`). */
  off: number;
}

/** A view off by more than this share counts as unexplained when rooms are compared. */
const CAP = 0.25;
/** Two views this close in width are one wall drawn twice (a revision beside the original). */
const SAME_VIEW = 0.015;
/**
 * A door in the view but not in the wall (or the other way round) weighs like
 * this much length misfit: enough to swap two equally long opposite walls,
 * not enough to drag a view onto a wall of the wrong length.
 */
const DOOR_MISMATCH = 0.12;
/** Deepest installation box (the wall-hung toilet's cistern wall) an elevation may run behind, mm. */
export const INSTALLATION_BOX_MM = 250;
/** Pages of one side step at most this far in or out, mm (a niche, a door alcove). */
const STEP_MM = 700;

interface View {
  widthMm: number;
  door?: boolean;
}

/** One page, or the pages of one stepped side read as one wall. */
interface Candidate<P> {
  members: number[];
  rep: P;
  lengthMm: number;
  door?: boolean;
  slackMm: number;
}

const offOf = (width: number, lengthMm: number, slackMm = 0) =>
  (width > lengthMm ? Math.max(0, width - lengthMm - slackMm) : lengthMm - width) / lengthMm;
const costOf = <P extends ViewPage>(view: View, c: Candidate<P>) =>
  offOf(view.widthMm, c.lengthMm, c.slackMm) + (view.door !== undefined && c.door !== undefined && view.door !== c.door ? DOOR_MISMATCH : 0);

interface Span {
  i: number;
  lo: number;
  hi: number;
  n: number;
}

/** Pages facing one way, as spans along that way (mm), in order. */
function spansOf<P extends ViewPage>(pages: P[], idx: number[]): Span[] {
  const first = pages[idx[0]];
  const s0 = first.start as Pt, e0 = first.end as Pt;
  const L0 = Math.hypot(e0.x - s0.x, e0.y - s0.y) || 1;
  const ux = (e0.x - s0.x) / L0, uy = (e0.y - s0.y) / L0;
  const perUnit = first.lengthMm / L0;
  const at = (p: Pt) => ({ t: (p.x * ux + p.y * uy) * perUnit, n: (p.x * -uy + p.y * ux) * perUnit });
  return idx
    .map((i) => {
      const a = at(pages[i].start as Pt), b = at(pages[i].end as Pt);
      return { i, lo: Math.min(a.t, b.t), hi: Math.max(a.t, b.t), n: (a.n + b.n) / 2 };
    })
    .sort((p, q) => p.lo - q.lo);
}

/** The room's pages, plus each stepped side as one candidate spanning its pages. */
function candidates<P extends ViewPage>(pages: P[]): Candidate<P>[] {
  const out = pages.map((p, i): Candidate<P> => ({ members: [i], rep: p, lengthMm: p.lengthMm, door: p.door, slackMm: p.slackMm ?? 0 }));
  const byFacing = new Map<Compass, number[]>();
  pages.forEach((p, i) => {
    if (p.start && p.end && p.direction) byFacing.set(p.direction, [...(byFacing.get(p.direction) ?? []), i]);
  });
  const side = (group: Span[]) => {
    if (group.length < 2) return;
    const members = group.map((g) => g.i);
    const rep = members.reduce((best, i) => (pages[i].lengthMm > pages[best].lengthMm ? i : best), members[0]);
    const known = members.filter((i) => pages[i].door !== undefined);
    out.push({
      members,
      rep: pages[rep],
      lengthMm: group[group.length - 1].hi - group[0].lo,
      door: known.length ? known.some((i) => pages[i].door) : undefined,
      slackMm: Math.max(...members.map((i) => pages[i].slackMm ?? 0)),
    });
  };
  for (const idx of byFacing.values()) {
    if (idx.length < 2) continue;
    const spans = spansOf(pages, idx);
    // Neighbours along the side, a step apart and not overlapping, join.
    let group = [spans[0]];
    for (const s of spans.slice(1)) {
      const prev = group[group.length - 1];
      if (s.lo >= prev.hi - 50 && s.lo - prev.hi <= STEP_MM && Math.abs(s.n - prev.n) <= STEP_MM) group.push(s);
      else {
        side(group);
        group = [s];
      }
    }
    side(group);
  }
  return out;
}

/**
 * Each view its own wall in one room, closest fits first. Opposite walls of a
 * rectangle are equally long, so a second view of the same width takes the
 * next free wall; only when the room has no free wall left does a view share
 * one (a revised view drawn beside the original).
 */
function assignInRoom<P extends ViewPage>(views: View[], pages: P[], fillRest = false): { fits: (ViewFit<P> | null)[]; shown: Set<number> } {
  const cands = candidates(pages);
  const pairs = views.flatMap((view, v) => cands.map((c, k) => ({ v, k, off: offOf(view.widthMm, c.lengthMm, c.slackMm), cost: costOf(view, c) })));
  pairs.sort((a, b) => a.cost - b.cost);
  const fits: (ViewFit<P> | null)[] = views.map(() => null);
  const holder = new Map<number, number[]>();
  const take = (v: number, k: number, off: number) => {
    fits[v] = { page: cands[k].rep, spanMm: cands[k].lengthMm, off };
    for (const m of cands[k].members) holder.set(m, [...(holder.get(m) ?? []), v]);
  };
  for (const { v, k, off } of pairs) {
    if (fits[v] || off > CAP || cands[k].members.some((m) => holder.has(m))) continue;
    take(v, k, off);
  }
  // In the room the sheet draws, a view no wall fits well still gets a free
  // wall of THAT room: the one whose door agrees first, then the closest.
  if (fillRest) {
    const doorOff = (v: number, k: number) => (costOf(views[v], cands[k]) - offOf(views[v].widthMm, cands[k].lengthMm, cands[k].slackMm) > 0 ? 1 : 0);
    const byDoor = [...pairs].sort((a, b) => doorOff(a.v, a.k) - doorOff(b.v, b.k) || a.off - b.off);
    for (const { v, k, off } of byDoor) {
      if (fits[v] || cands[k].members.some((m) => holder.has(m))) continue;
      take(v, k, off);
    }
  }
  for (const { v, k, off } of pairs) {
    if (fits[v] || off > CAP) continue;
    const holders = cands[k].members.flatMap((m) => holder.get(m) ?? []);
    if (!holders.every((h) => Math.abs(views[h].widthMm - views[v].widthMm) <= SAME_VIEW * views[v].widthMm)) continue;
    take(v, k, off);
  }
  return { fits, shown: new Set(holder.keys()) };
}

/**
 * How well a room explains the sheet: each view's misfit (capped), plus the
 * share of the room's walls no view shows. A big room has a wall of almost
 * any length, but a sheet of four WC walls leaves most of it unexplained.
 */
function roomScore<P extends ViewPage>(fits: (ViewFit<P> | null)[], shown: Set<number>, pages: P[]): number {
  const perimeter = pages.reduce((s, p) => s + p.lengthMm, 0);
  const explained = [...shown].reduce((s, i) => s + pages[i].lengthMm, 0);
  const misfit = fits.reduce((s, f) => s + Math.min(f?.off ?? CAP, CAP), 0);
  return misfit + (perimeter ? 1 - explained / perimeter : 1);
}

export function assignViews<P extends ViewPage>(input: ViewIn[], pages: P[]): (ViewFit<P> | null)[] {
  const views: View[] = input.map((v) => (typeof v === 'number' ? { widthMm: v } : v));
  if (!pages.length) return views.map(() => null);
  const global = views.map((view) =>
    pages.reduce<ViewFit<P> | null>((best, page) => {
      const off = offOf(view.widthMm, page.lengthMm, page.slackMm);
      return !best || off < best.off ? { page, spanMm: page.lengthMm, off } : best;
    }, null),
  );
  const rooms = new Map<string, P[]>();
  for (const p of pages) rooms.set(p.roomKey, [...(rooms.get(p.roomKey) ?? []), p]);
  let best: { pages: P[]; score: number } | null = null;
  for (const roomPages of rooms.values()) {
    // The room is chosen on plain lengths; the installation box is forgiven only inside it (slack makes every view fit somewhere).
    const { fits, shown } = assignInRoom(views, roomPages.map((p) => (p.slackMm ? { ...p, slackMm: 0 } : p)));
    const score = roomScore(fits, shown, roomPages);
    if (!best || score < best.score) best = { pages: roomPages, score };
  }
  // Every view stays in the chosen room: a WC view is never offered a corridor wall that happens to be as long.
  const chosen = best ? assignInRoom(views, best.pages, true).fits : [];
  return views.map((_, v) => chosen[v] ?? global[v]);
}

function insidePoly(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/**
 * The way a room's wall faces, seen from inside (screen up = north): its
 * outward normal, not the direction to the room's centre — in an L-shaped room
 * or one with a niche, the centre lies off to one side and a south wall reads
 * as east.
 */
export function wallFacing(start: Pt, end: Pt, room: Pt[]): Compass {
  const L = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  let nx = (end.y - start.y) / L, ny = -(end.x - start.x) / L;
  const probe = Math.min(20, L / 4);
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  if (insidePoly({ x: mid.x + nx * probe, y: mid.y + ny * probe }, room)) [nx, ny] = [-nx, -ny];
  if (Math.abs(ny) >= Math.abs(nx)) return ny < 0 ? 'north' : 'south';
  return nx > 0 ? 'east' : 'west';
}
