/**
 * Plan rev B on top of plan rev A (BACKLOG twin-drawings-accumulate): what a
 * new revision of the same drawing changes, part by part, before anything is
 * placed. Pure: world-unit segments in, decisions out.
 *
 * 1. Lay rev B over rev A: the shift (and scale) that puts most of its walls
 *    on rev A's, found by letting every pair of parallel walls vote. A sheet
 *    the architect moved on the page still lands right.
 * 2. Rule before question: when every wall is off by the same factor, that is
 *    a scale error in one of the two drawings, asked once ("12 % större i
 *    allt"), never as a dozen local conflicts.
 * 3. Per wall and opening, one of four outcomes: stämmer (silent, origin
 *    becomes rev B) · nytt (added) · saknas (removed) · flyttat (updated).
 *    Changed by hand since rev A drew it: stands as the user left it, both
 *    when rev B moves it and when rev B leaves it out.
 *
 * Rooms are not diffed here: they follow the walls through the reconciler,
 * which keeps each room's name, floor and colour by its label point.
 */

export interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMM: number;
}

interface Pt {
  x: number;
  y: number;
}

/** Rev B into rev A's frame: p_A = k·p_B + d. */
export interface Fit {
  k: number;
  dx: number;
  dy: number;
  /** Rev B walls that land on a rev A wall. */
  matched: number;
  /** Of those, the ones a metre or longer: what the scale is judged on. */
  long: number;
  /** Of the long ones, those whose length agrees within 2 % (the scale holds for all of them). */
  agree: number;
}

export const placePoint = (p: Pt, f: Pick<Fit, 'k' | 'dx' | 'dy'>): Pt => ({ x: f.k * p.x + f.dx, y: f.k * p.y + f.dy });
export const placeSeg = (s: Seg, f: Pick<Fit, 'k' | 'dx' | 'dy'>): Seg => {
  const a = placePoint({ x: s.x1, y: s.y1 }, f), b = placePoint({ x: s.x2, y: s.y2 }, f);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, thicknessMM: s.thicknessMM };
};

/** Two walls this close to parallel can be the same wall (sin 3°). */
const PARALLEL = Math.sin((3 * Math.PI) / 180);
/** Closer than this, mm, a wall or opening stands as rev A drew it. */
const SAME_MM = 5;
/** Beyond its own half thickness, how far rev B's line may lie from rev A's and still be the same wall, mm. */
const SLACK_MM = 20;
/** How far a wall may have moved sideways and still be the wall rev A drew there, mm. */
const MOVE_MM = 1000;
/** Shorter walls do not vote on the scale: their length is mostly rounding. */
const VOTE_MIN_MM = 300;
/** Walls at least this long say whether one factor holds for the whole drawing, mm. */
const SCALE_WALL_MM = 1000;
/**
 * Share of those that must agree with the one factor. Not all: the same sheet read at another scale
 * splits a few walls elsewhere (Furusundsgatan 14 at 1:20 against 1:22,4: 24 of 33 within 2 %).
 */
const SCALE_HOLDS = 0.6;
/** Lengths this close are the same length. */
const SAME_LENGTH = 0.02;
/** A common factor further than this from 1 is a scale error, not rounding. */
const SCALE_FAULT = 0.01;

interface Info {
  a: Pt;
  b: Pt;
  mid: Pt;
  len: number;
  ux: number;
  uy: number;
  half: number;
}

const info = (s: Seg, wpm: number): Info => {
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1e-9;
  return {
    a: { x: s.x1, y: s.y1 },
    b: { x: s.x2, y: s.y2 },
    mid: { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 },
    len,
    ux: (s.x2 - s.x1) / len,
    uy: (s.y2 - s.y1) / len,
    half: (s.thicknessMM * wpm) / 2,
  };
};

const parallel = (p: Info, q: Info) => Math.abs(p.ux * q.uy - p.uy * q.ux) <= PARALLEL;

/** Where `q` lies along and across `p`: its ends' positions along p (world) and distances from p's line. */
function against(p: Info, q: Info) {
  const along = (r: Pt) => (r.x - p.a.x) * p.ux + (r.y - p.a.y) * p.uy;
  const across = (r: Pt) => (r.x - p.a.x) * -p.uy + (r.y - p.a.y) * p.ux;
  const t0 = along(q.a), t1 = along(q.b);
  const overlap = Math.min(p.len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
  return { overlap, d0: across(q.a), d1: across(q.b) };
}

interface Pair {
  o: number;
  n: number;
  score: number;
}

/**
 * Rev A wall for each rev B wall, one to one, best first. Tight: on the same
 * line (within the thicker wall's half + 20 mm), overlapping at least half the
 * shorter. Loose (`moved`): parallel and beside it, up to a metre away, about
 * as long: the same wall moved.
 */
function pairUp(O: Info[], N: Info[], wpm: number, loose: boolean, takenO = new Set<number>(), takenN = new Set<number>()): Pair[] {
  const candidates: Pair[] = [];
  for (let o = 0; o < O.length; o++) {
    if (takenO.has(o)) continue;
    for (let n = 0; n < N.length; n++) {
      if (takenN.has(n) || !parallel(O[o], N[n])) continue;
      const { overlap, d0, d1 } = against(O[o], N[n]);
      const shorter = Math.min(O[o].len, N[n].len);
      if (overlap < 0.5 * shorter) continue;
      const off = Math.max(Math.abs(d0), Math.abs(d1));
      if (!loose) {
        if (off > Math.max(O[o].half, N[n].half) + SLACK_MM * wpm) continue;
      } else {
        const ratio = O[o].len / N[n].len;
        if (off > MOVE_MM * wpm || Math.abs(d0 - d1) > 50 * wpm || ratio < 0.7 || ratio > 1 / 0.7) continue;
      }
      candidates.push({ o, n, score: overlap / shorter - off / (MOVE_MM * wpm) });
    }
  }
  candidates.sort((p, q) => q.score - p.score);
  const out: Pair[] = [];
  for (const c of candidates) {
    if (takenO.has(c.o) || takenN.has(c.n)) continue;
    takenO.add(c.o);
    takenN.add(c.n);
    out.push(c);
  }
  return out;
}

/** The shift and scale that lay rev B's walls on rev A's: every pair of parallel walls votes. */
/**
 * Walls cut where another's end meets them (a T), for laying rev B on rev A only: the import makes a wall cut at a
 * T whole again, the reader of rev B does not, and the votes below pair walls of the same length.
 */
function cutAtTees(segs: Seg[], wpm: number): Seg[] {
  const tol = SAME_MM * wpm;
  return segs.flatMap((s) => {
    const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    if (L === 0) return [s];
    const u = { x: (s.x2 - s.x1) / L, y: (s.y2 - s.y1) / L };
    const ts = segs
      .filter((o) => o !== s)
      .flatMap((o) => [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }])
      .filter((p) => Math.abs((p.x - s.x1) * -u.y + (p.y - s.y1) * u.x) <= tol)
      .map((p) => (p.x - s.x1) * u.x + (p.y - s.y1) * u.y)
      .filter((t) => t > tol && t < L - tol)
      .sort((a, b) => a - b);
    const cuts = [0, ...ts.filter((t, i) => i === 0 || t - ts[i - 1] > tol), L];
    return cuts.slice(1).map((t, i) => ({ ...s, x1: s.x1 + u.x * cuts[i], y1: s.y1 + u.y * cuts[i], x2: s.x1 + u.x * t, y2: s.y1 + u.y * t }));
  });
}

export function alignRevision(oldWalls: Seg[], incomingWalls: Seg[], wpm: number): Fit {
  const old = cutAtTees(oldWalls, wpm);
  const incoming = cutAtTees(incomingWalls, wpm);
  const O = old.map((s) => info(s, wpm));
  const N = incoming.map((s) => info(s, wpm));
  const minLen = VOTE_MIN_MM * wpm;
  const bin = Math.log(1.005);
  const logs: number[] = [];
  for (const o of O) for (const n of N) if (o.len > minLen && n.len > minLen && parallel(o, n)) logs.push(Math.log(o.len / n.len));
  const counts = new Map<number, number>();
  for (const l of logs) counts.set(Math.round(l / bin), (counts.get(Math.round(l / bin)) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => b);
  const ks = [1, ...top.map((b) => {
    const near = logs.filter((l) => Math.abs(Math.round(l / bin) - b) <= 1);
    return Math.exp(near.reduce((s, l) => s + l, 0) / near.length);
  })];

  let best: Fit | null = null;
  for (const k of ks) {
    const step = 50 * wpm;
    const votes = new Map<string, Pt[]>();
    for (const o of O) {
      for (const n of N) {
        if (!parallel(o, n) || Math.abs(Math.log(o.len / (k * n.len))) > SAME_LENGTH) continue;
        const d = { x: o.mid.x - k * n.mid.x, y: o.mid.y - k * n.mid.y };
        const key = `${Math.round(d.x / step)},${Math.round(d.y / step)}`;
        const list = votes.get(key);
        if (list) list.push(d);
        else votes.set(key, [d]);
      }
    }
    let top: { d: Pt; count: number } | null = null;
    for (const key of votes.keys()) {
      const [i, j] = key.split(',').map(Number);
      const near: Pt[] = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.push(...(votes.get(`${i + a},${j + b}`) ?? []));
      if (!top || near.length > top.count) {
        top = { d: { x: near.reduce((s, p) => s + p.x, 0) / near.length, y: near.reduce((s, p) => s + p.y, 0) / near.length }, count: near.length };
      }
    }
    if (!top) continue;
    const fit = { k, dx: top.d.x, dy: top.d.y };
    const placed = incoming.map((s) => info(placeSeg(s, fit), wpm));
    const pairs = pairUp(O, placed, wpm, false);
    // The scale is judged on the walls long enough to hold it: a short wall's length is mostly the reader's rounding.
    const long = pairs.filter((p) => O[p.o].len >= SCALE_WALL_MM * wpm);
    const agree = long.filter((p) => Math.abs(O[p.o].len / placed[p.n].len - 1) <= SAME_LENGTH).length;
    const candidate: Fit = { ...fit, matched: pairs.length, long: long.length, agree };
    if (!best || candidate.matched > best.matched || (candidate.matched === best.matched && Math.abs(Math.log(k)) < Math.abs(Math.log(best.k)))) {
      best = candidate;
    }
  }
  return best ?? { k: 1, dx: 0, dy: 0, matched: 0, long: 0, agree: 0 };
}

/** Rev B lies on rev A at all: enough of its walls land on rev A's to call it the same drawing. */
export const fitsRevision = (fit: Fit, oldWalls: number, newWalls: number): boolean =>
  fit.matched >= 3 && fit.matched >= 0.4 * Math.min(oldWalls, newWalls);

/**
 * Rev B's size against rev A's when every wall is off by the same factor
 * (1.12 = rev B is 12 % larger in everything), else null.
 */
export function scaleFault(fit: Fit, oldWalls: number, newWalls: number): number | null {
  if (!fitsRevision(fit, oldWalls, newWalls) || fit.long < 3 || fit.agree < SCALE_HOLDS * fit.long) return null;
  const f = 1 / fit.k;
  return Math.abs(f - 1) > SCALE_FAULT ? f : null;
}

/** The same fit after rev A was scaled by `f` about `about`: rev B then lands at its own size. */
export function fitAfterScalingOld(fit: Fit, f: number, about: Pt): Fit {
  return { ...fit, k: fit.k * f, dx: about.x + f * (fit.dx - about.x), dy: about.y + f * (fit.dy - about.y) };
}

export interface OldWall {
  id: string;
  /** As rev A's drawing says (readAs), or as it stands when nothing was remembered. */
  as: Seg;
  handEdited: boolean;
}

export interface NewOpening {
  wall: number;
  t: number;
  kind: string;
  widthMM: number;
}

export interface OldOpening {
  id: string;
  wallId: string;
  /** Its middle as rev A's drawing says, world units. */
  at: Pt;
  kind: string;
  widthMM: number;
  handEdited: boolean;
}

export interface Matched {
  id: string;
  n: number;
}

export interface Outcomes {
  same: Matched[];
  moved: Matched[];
  added: number[];
  removed: string[];
  /** Changed by hand since rev A: stands as the user left it. */
  kept: string[];
  /** Of those, the ones rev B would have moved or taken away: what the person is told stays. */
  overruled: string[];
}

export interface RevisionDiff {
  walls: Outcomes;
  openings: Outcomes;
  /** Rev B's walls in rev A's frame, each running the way the rev A wall it matched runs. */
  placed: Seg[];
  /** Rev B walls turned to run like their rev A wall: their openings' `t` counts from the other end. */
  flipped: ReadonlySet<number>;
  /** The rev A wall each matched rev B wall is (kept ones too): what its openings hang on. */
  hostOf: ReadonlyMap<number, string>;
  /**
   * Rev A walls rev B only cut in two where a new wall meets them, and the rev B pieces that do
   * it: placed like any change, but said as nothing changed ("1 ny vägg", not "3 väggar ändras").
   */
  split: { old: ReadonlySet<string>; grown: ReadonlySet<string>; pieces: ReadonlySet<number>; pieceOf: ReadonlyMap<number, string> };
}

const samePoint = (p: Pt, q: Pt, tol: number) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;

/** Per wall and opening: stämmer, flyttat, nytt, saknas, or changed by hand and kept. */
export function diffPlanRevision(
  oldWalls: OldWall[],
  oldOpenings: OldOpening[],
  incoming: Seg[],
  incomingOpenings: NewOpening[],
  fit: Pick<Fit, 'k' | 'dx' | 'dy'>,
  wpm: number,
): RevisionDiff {
  const placed = incoming.map((s) => placeSeg(s, fit));
  const O = oldWalls.map((w) => info(w.as, wpm));
  const N = placed.map((s) => info(s, wpm));
  const takenO = new Set<number>(), takenN = new Set<number>();
  const tight = pairUp(O, N, wpm, false, takenO, takenN);
  const pairs = [...tight, ...pairUp(O, N, wpm, true, takenO, takenN)];
  const walls: Outcomes = { same: [], moved: [], added: [], removed: [], kept: [], overruled: [] };
  const tol = SAME_MM * wpm;
  const flipped = new Set<number>();
  const hostOf = new Map<number, string>();
  for (const { o, n } of pairs) {
    const was = oldWalls[o];
    hostOf.set(n, was.id);
    // Run the way rev A's wall runs, so what hangs on it keeps its measure from the same end.
    if (O[o].ux * N[n].ux + O[o].uy * N[n].uy < 0) {
      const s = placed[n];
      placed[n] = { ...s, x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1 };
      flipped.add(n);
    }
    const s = placed[n];
    const same =
      Math.abs(was.as.thicknessMM - s.thicknessMM) <= SAME_MM &&
      samePoint({ x: was.as.x1, y: was.as.y1 }, { x: s.x1, y: s.y1 }, tol) &&
      samePoint({ x: was.as.x2, y: was.as.y2 }, { x: s.x2, y: s.y2 }, tol);
    if (was.handEdited) {
      walls.kept.push(was.id);
      if (!same) walls.overruled.push(was.id);
    } else (same ? walls.same : walls.moved).push({ id: was.id, n });
  }
  for (let n = 0; n < placed.length; n++) if (!takenN.has(n)) walls.added.push(n);
  const split = splitsOf(O, N, oldWalls, tight, walls.added, wpm);
  // A wall changed by hand that rev B only draws cut in pieces is no clash: rev B says what rev A said.
  walls.overruled = walls.overruled.filter((id) => !split.old.has(id) || split.grown.has(id));

  // Openings: each rev B opening to the rev A one nearest its middle, within half the wider.
  const openings: Outcomes = { same: [], moved: [], added: [], removed: [], kept: [], overruled: [] };
  const middles = incomingOpenings.map((o) => {
    const s = placed[o.wall];
    // `t` runs along rev B's own wall, which may have been turned above.
    const t = flipped.has(o.wall) ? 1 - o.t : o.t;
    return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
  });
  const cands: { i: number; j: number; d: number }[] = [];
  incomingOpenings.forEach((o, i) => {
    oldOpenings.forEach((q, j) => {
      const d = Math.hypot(middles[i].x - q.at.x, middles[i].y - q.at.y);
      if (d <= (Math.max(o.widthMM, q.widthMM) / 2) * wpm) cands.push({ i, j, d });
    });
  });
  cands.sort((a, b) => a.d - b.d);
  const usedI = new Set<number>(), usedJ = new Set<number>();
  for (const { i, j, d } of cands) {
    if (usedI.has(i) || usedJ.has(j)) continue;
    usedI.add(i);
    usedJ.add(j);
    const q = oldOpenings[j], o = incomingOpenings[i];
    const same = d <= tol && Math.abs(q.widthMM - o.widthMM) <= SAME_MM && q.kind === o.kind;
    if (q.handEdited) {
      openings.kept.push(q.id);
      if (!same) openings.overruled.push(q.id);
    } else if (d <= tol && Math.abs(q.widthMM - o.widthMM) <= SAME_MM && q.kind === o.kind) openings.same.push({ id: q.id, n: i });
    else openings.moved.push({ id: q.id, n: i });
  }
  incomingOpenings.forEach((_, i) => !usedI.has(i) && openings.added.push(i));

  const goingWalls = new Set<string>();
  oldWalls.forEach((w, o) => {
    if (takenO.has(o)) return;
    if (w.handEdited) {
      walls.kept.push(w.id);
      walls.overruled.push(w.id);
    } else goingWalls.add(w.id);
  });
  oldOpenings.forEach((q, j) => {
    if (usedJ.has(j)) return;
    if (q.handEdited) {
      openings.kept.push(q.id);
      openings.overruled.push(q.id);
      // A door the user placed by hand keeps its wall: the wall goes only with what hangs on it.
      if (goingWalls.delete(q.wallId)) {
        walls.kept.push(q.wallId);
        walls.overruled.push(q.wallId);
      }
    } else openings.removed.push(q.id);
  });
  walls.removed.push(...goingWalls);
  return { walls, openings, placed, flipped, hostOf, split };
}

/**
 * A rev A wall that rev B draws as two or more pieces end to end on its line, together at least as long as it:
 * cut where a new wall meets it (no change), or cut and grown past an end (one wall moved, not new walls). The
 * import makes such pieces one wall again afterwards (tidyImport), so a merged rev A wall meets rev B's cuts here.
 */
function splitsOf(O: Info[], N: Info[], oldWalls: OldWall[], tight: Pair[], added: number[], wpm: number) {
  const old = new Set<string>(), grown = new Set<string>(), pieces = new Set<number>();
  const pieceOf = new Map<number, string>();
  const tol = 2 * SAME_MM * wpm;
  for (const { o, n } of tight) {
    const along = (r: Pt) => (r.x - O[o].a.x) * O[o].ux + (r.y - O[o].a.y) * O[o].uy;
    const spanOf = (m: number) => {
      const t0 = along(N[m].a), t1 = along(N[m].b);
      return [Math.min(t0, t1), Math.max(t0, t1)] as const;
    };
    const onLine = added.filter((m) => {
      if (pieces.has(m) || !parallel(O[o], N[m])) return false;
      const { overlap, d0, d1 } = against(O[o], N[m]);
      return Math.max(Math.abs(d0), Math.abs(d1)) <= O[o].half + SLACK_MM * wpm && overlap >= -tol;
    });
    if (!onLine.length) continue;
    // The run through the paired piece, end to end without a gap.
    const run = [n, ...onLine].map((m) => ({ m, span: spanOf(m) })).sort((a, b) => a.span[0] - b.span[0]);
    const at = run.findIndex((r) => r.m === n);
    let lo = at, hi = at;
    while (lo > 0 && run[lo - 1].span[1] >= run[lo].span[0] - tol) lo--;
    while (hi < run.length - 1 && run[hi + 1].span[0] <= Math.max(...run.slice(lo, hi + 1).map((r) => r.span[1])) + tol) hi++;
    const chain = run.slice(lo, hi + 1);
    if (chain.length < 2) continue;
    const start = chain[0].span[0];
    const end = Math.max(...chain.map((r) => r.span[1]));
    if (start > tol || end < O[o].len - tol) continue;
    old.add(oldWalls[o].id);
    if (start < -tol || end > O[o].len + tol) grown.add(oldWalls[o].id);
    for (const { m } of chain) {
      if (m === n) continue;
      pieces.add(m);
      pieceOf.set(m, oldWalls[o].id);
    }
  }
  return { old, grown, pieces, pieceOf };
}

/** Rev B's rooms that are no room of the plan's: neither holds the other's label point. Index into `incoming`. */
export function newRooms(existing: Pt[][], incoming: Pt[][]): number[] {
  const centroid = (pts: Pt[]) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
  const inside = (p: Pt, poly: Pt[]) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  const out: number[] = [];
  incoming.forEach((room, i) => {
    if (room.length < 3) return;
    const c = centroid(room);
    const known = existing.some((e) => e.length >= 3 && inside(c, e) && inside(centroid(e), room));
    if (!known) out.push(i);
  });
  return out;
}

/** The revision in numbers, as the person is told: a wall only cut in two by a new one is no change, one cut and grown is one move. */
export function changeCounts(diff: RevisionDiff) {
  const { walls, openings, split } = diff;
  return {
    moved: walls.moved.filter((m) => !split.old.has(m.id) || split.grown.has(m.id)).length,
    added: walls.added.filter((n) => !split.pieces.has(n)).length,
    removed: walls.removed.length,
    openingsMoved: openings.moved.length,
    openingsAdded: openings.added.length,
    openingsRemoved: openings.removed.length,
    kept: walls.overruled.length + openings.overruled.length,
  };
}
