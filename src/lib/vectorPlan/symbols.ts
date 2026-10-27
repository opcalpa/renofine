/**
 * Read the electrical symbols off a ceiling/electrical plan (RCP).
 *
 * Architects draw these to SS-EN 60617 / SEK handbok 406, the same symbols our
 * El & tak sheet draws (`editor/render/ElectricalSymbol.tsx`): a ceiling lamp
 * is a circle with a cross reaching past it, a downlight the same small, a
 * switch a small ring with one slanted stroke, an outlet a half dome on the
 * wall with one stroke per socket into the room, and a grey dashed line runs
 * from each switch to the lamps it controls.
 *
 * Circles are found from their pieces, solid or dashed: every curve piece and
 * every chain of short strokes fixes the circle it lies on (three points), and
 * pieces that agree on centre and radius vote together. How much of the round
 * they cover says circle (lamp, ring) or half (outlet).
 *
 * Sizes are paper sizes (page points): symbols are drawn at a fixed size on
 * the sheet whatever the plan's scale. Measured on Jossi's RCP (2026-10-14):
 * lamp r 14–15, downlight r 6, outlet dome r 12, switch ring r 3–4.
 * Pure, no imports at runtime: runs in the browser and in the evals.
 */
import type { PageLines, Segment } from './segments.ts';

export type ElKind = 'ceiling_lamp' | 'downlight' | 'spot_track' | 'single_outlet' | 'double_outlet' | 'tv_outlet' | 'light_switch';

export interface ElSymbol {
  kind: ElKind;
  /** Page points. */
  x: number;
  y: number;
  /** Outlets and switches: unit vector from the wall into the room, when known. */
  facing?: { x: number; y: number };
  /** Radius of the drawn round, page points (lamps): how far its cross reaches. */
  r?: number;
  /** A spot track: its length (page points) and direction (degrees). */
  length?: number;
  angleDeg?: number;
}

export interface ElLink {
  /** Index into the symbols: the switch… */
  switchAt: number;
  /** …and the lamps its dashed line reaches. */
  lamps: number[];
}

export interface ElReading {
  symbols: ElSymbol[];
  links: ElLink[];
}

interface Circle {
  x: number;
  y: number;
  r: number;
  /** Share of the round drawn, 0–1 (a dashed circle ~0.6, a dome ~0.5). */
  cover: number;
  /** Angle (rad) of the middle of the drawn part: a dome's apex direction. */
  mid: number;
}

/** Strokes shorter than this, joined end to end, are pieces of a curve. */
const PIECE_PT = 4;
const LAMP_R: [number, number] = [10, 20];
const DOWNLIGHT_R: [number, number] = [4, 8];
const RING_R: [number, number] = [2.2, 4.5];
const DOME_R: [number, number] = [8, 16];
/** A switch line ends this close to its switch (page points); Jossi leaves 10–30. */
const SWITCH_REACH = 35;
/** A line with no switch at its ends belongs to the one it passes this close. */
const SWITCH_PASS = 18;

const within = (v: number, [lo, hi]: [number, number]) => v >= lo && v <= hi;

/** Circle through three points, or null when they are in line. */
function circleThrough(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-6) return null;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const x = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
  const y = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  return { x, y, r: Math.hypot(ax - x, ay - y) };
}

const TAU = 2 * Math.PI;
const norm = (a: number) => ((a % TAU) + TAU) % TAU;
// No "TAU / n" in the loop below: minified, TAU can be named `of`, and Vite's import lexer reads
// "of/144)…/(of/72)" as a regular expression and stops the build (Cloudflare, 28 okt).
const BIN_WIDTH = (2 * Math.PI) * (1 / 72);
const BIN_STEP = BIN_WIDTH * 0.5;
const BINS_PER_RADIAN = 72 * (1 / (2 * Math.PI));

/** Three points (start, middle, end) of every curve piece and every chain of short strokes. */
function pieces(lines: PageLines): [number, number, number, number, number, number][] {
  const out: [number, number, number, number, number, number][] = (lines.curves ?? []).map((c) => [c.x0, c.y0, c.xm, c.ym, c.x1, c.y1]);
  let chain: Segment[] = [];
  const flush = () => {
    if (chain.length >= 2) {
      const pts = [[chain[0].x1, chain[0].y1], ...chain.map((s) => [s.x2, s.y2])];
      const n = pts.length - 1;
      // A closed ring ends where it starts: fit through thirds of it instead.
      const closed = Math.hypot(pts[0][0] - pts[n][0], pts[0][1] - pts[n][1]) < 1e-3;
      const [a, b, c] = closed ? [0, Math.floor(n / 3), Math.floor((2 * n) / 3)] : [0, Math.floor(pts.length / 2), n];
      out.push([pts[a][0], pts[a][1], pts[b][0], pts[b][1], pts[c][0], pts[c][1]]);
    }
    chain = [];
  };
  for (const s of lines.segments) {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const prev = chain[chain.length - 1];
    if (len < PIECE_PT && prev && Math.abs(prev.x2 - s.x1) < 1e-3 && Math.abs(prev.y2 - s.y1) < 1e-3) chain.push(s);
    else {
      flush();
      if (len < PIECE_PT) chain = [s];
    }
  }
  flush();
  return out;
}

export function findCircles(lines: PageLines): Circle[] {
  type Acc = { x: number; y: number; r: number; n: number; arcs: [number, number][] };
  const acc: Acc[] = [];
  const grid = new Map<string, Acc[]>();
  const key = (x: number, y: number) => `${Math.round(x / 4)},${Math.round(y / 4)}`;
  for (const [ax, ay, bx, by, cx, cy] of pieces(lines)) {
    const c = circleThrough(ax, ay, bx, by, cx, cy);
    if (!c || c.r < 1.5 || c.r > 25) continue;
    const a0 = norm(Math.atan2(ay - c.y, ax - c.x)), a1 = norm(Math.atan2(cy - c.y, cx - c.x)), am = norm(Math.atan2(by - c.y, bx - c.x));
    // The arc from a0 to a1 that passes through am.
    let sweep = norm(a1 - a0);
    const ccw = norm(am - a0) <= sweep;
    if (!ccw) sweep = TAU - sweep;
    const start = ccw ? a0 : a1;
    let hit: Acc | undefined;
    for (let dx = -1; dx <= 1 && !hit; dx++) {
      for (let dy = -1; dy <= 1 && !hit; dy++) {
        hit = grid.get(key(c.x + dx * 4, c.y + dy * 4))?.find((k) => Math.hypot(k.x - c.x, k.y - c.y) < 0.25 * k.r + 0.6 && Math.abs(k.r - c.r) < 0.15 * k.r + 0.3);
      }
    }
    if (hit) {
      hit.n++;
      hit.arcs.push([start, sweep]);
    } else {
      const k = { x: c.x, y: c.y, r: c.r, n: 1, arcs: [[start, sweep]] as [number, number][] };
      acc.push(k);
      const g = key(c.x, c.y);
      grid.set(g, [...(grid.get(g) ?? []), k]);
    }
  }
  return acc.map((k) => {
    // Coverage on 72 bins of the round, so overlapping pieces count once.
    const bins = new Uint8Array(72);
    for (const [s, w] of k.arcs) for (let t = 0; t <= w; t += BIN_STEP) bins[Math.floor(norm(s + t) * BINS_PER_RADIAN) % 72] = 1;
    let sx = 0, sy = 0, n = 0;
    bins.forEach((b, i) => {
      if (!b) return;
      n++;
      sx += Math.cos((i + 0.5) * BIN_WIDTH);
      sy += Math.sin((i + 0.5) * BIN_WIDTH);
    });
    return { x: k.x, y: k.y, r: k.r, cover: n / 72, mid: Math.atan2(sy, sx) };
  });
}

/** Does a cross run through the centre and past the round (a lamp, not a letter O)? */
function hasCross(c: Circle, segments: Segment[]): boolean {
  let h = 0, v = 0;
  for (const s of segments) {
    const mx = (s.x1 + s.x2) / 2 - c.x, my = (s.y1 + s.y2) / 2 - c.y;
    if (Math.abs(mx) > c.r * 1.6 || Math.abs(my) > c.r * 1.6) continue;
    const dx = Math.abs(s.x2 - s.x1), dy = Math.abs(s.y2 - s.y1);
    // A dashed round puts the fitted centre a point or two off the drawn one.
    const off = Math.max(0.6, 0.15 * c.r);
    if (dy < 0.15 * dx + 0.1 && Math.abs(my) < off) h += dx;
    else if (dx < 0.15 * dy + 0.1 && Math.abs(mx) < off) v += dy;
  }
  return h > c.r * 1.2 && v > c.r * 1.2;
}

/**
 * Short straight strokes that start inside or on the round and leave it: an
 * outlet's sockets start at the dome, a switch's tail at the ring's centre.
 */
function tails(c: Circle, segments: Segment[], minLen: number, maxLen: number, fromCentre = false): Segment[] {
  return segments.filter((s) => {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    if (len < minLen || len > maxLen) return false;
    const d1 = Math.hypot(s.x1 - c.x, s.y1 - c.y), d2 = Math.hypot(s.x2 - c.x, s.y2 - c.y);
    const [near, far] = d1 < d2 ? [d1, d2] : [d2, d1];
    return near < c.r * 1.35 && (fromCentre || near > c.r * 0.5) && far > near + 0.6 * len && far > c.r * 1.2;
  });
}

/**
 * `bounds` (page points) is the plan's extent: symbols outside it are the
 * title block's lettering and the legend, never the home.
 */
export function readElectrical(lines: PageLines, bounds?: { x0: number; y0: number; x1: number; y1: number }): ElReading {
  const circles = findCircles(lines).filter((c) => !bounds || (c.x >= bounds.x0 && c.x <= bounds.x1 && c.y >= bounds.y0 && c.y <= bounds.y1));
  // Only strokes near a candidate are looked at: index them coarsely.
  const cell = 32;
  const byCell = new Map<string, Segment[]>();
  for (const s of lines.segments) {
    const k = `${Math.floor((s.x1 + s.x2) / 2 / cell)},${Math.floor((s.y1 + s.y2) / 2 / cell)}`;
    byCell.set(k, [...(byCell.get(k) ?? []), s]);
  }
  const near = (x: number, y: number) => {
    const out: Segment[] = [];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push(...(byCell.get(`${cx + dx},${cy + dy}`) ?? []));
    return out.filter((s) => !s.gray);
  };

  const symbols: ElSymbol[] = [];
  const taken = (x: number, y: number, r: number) => symbols.some((s) => Math.hypot(s.x - x, s.y - y) < r);
  // Biggest first, so a lamp's inner pieces never read as a second symbol.
  for (const c of [...circles].sort((a, b) => b.r - a.r)) {
    if (taken(c.x, c.y, c.r)) continue;
    const segs = near(c.x, c.y);
    if (c.cover >= 0.45 && within(c.r, LAMP_R) && hasCross(c, segs)) symbols.push({ kind: 'ceiling_lamp', x: c.x, y: c.y, r: c.r });
    else if (c.cover >= 0.7 && within(c.r, DOWNLIGHT_R) && hasCross(c, segs)) symbols.push({ kind: 'downlight', x: c.x, y: c.y, r: c.r });
    else if (c.cover >= 0.4 && c.cover <= 0.62 && within(c.r, DOME_R)) {
      const legs = tails(c, segs, c.r * 0.25, c.r * 1.3).filter((s) => {
        // Sockets leave the apex side, square to the dome's flat side.
        const ux = Math.cos(c.mid), uy = Math.sin(c.mid);
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        return Math.abs(dx * ux + dy * uy) > 0.9 * Math.hypot(dx, dy);
      });
      if (legs.length) {
        symbols.push({
          kind: legs.length >= 2 ? 'double_outlet' : 'single_outlet',
          x: c.x,
          y: c.y,
          facing: { x: Math.cos(c.mid), y: Math.sin(c.mid) },
        });
      }
    } else if (c.cover >= 0.8 && within(c.r, RING_R)) {
      const tail = tails(c, segs, c.r * 1.2, c.r * 5, true).find((s) => {
        const a = Math.abs(((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI) % 90);
        return a > 15 && a < 75;
      });
      if (tail) symbols.push({ kind: 'light_switch', x: c.x, y: c.y });
    }
  }
  markTv(symbols, lines.segments.filter((s) => !s.gray));
  const tracked = spotTracks(symbols, lines.segments);
  return { symbols: tracked, links: linkSwitches(lines, tracked) };
}

/** The TV mark ⊥: two strokes this long (page points)… */
const TEE_PT: [number, number] = [5, 20];
/** …the stem ending on the bar's middle within this… */
const TEE_JOIN_PT = 1.5;
/** …beside an outlet within this. */
const TEE_REACH_PT = 45;

/**
 * The aerial outlet is drawn as an outlet with ⊥ "TV" beside it (the text is
 * often strokes, the ⊥ is always there): the outlet nearest a ⊥ is the TV outlet.
 */
function markTv(symbols: ElSymbol[], segments: Segment[]): void {
  const outlets = symbols.filter((s) => s.kind === 'double_outlet' || s.kind === 'single_outlet');
  if (!outlets.length) return;
  const short = segments.filter((s) => {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    return len >= TEE_PT[0] && len <= TEE_PT[1] && (Math.abs(s.x1 - s.x2) < 0.2 || Math.abs(s.y1 - s.y2) < 0.2);
  });
  const tees: { x: number; y: number }[] = [];
  for (const bar of short) {
    const mx = (bar.x1 + bar.x2) / 2, my = (bar.y1 + bar.y2) / 2;
    const flat = Math.abs(bar.y1 - bar.y2) < 0.2;
    const stem = short.find(
      (st) =>
        st !== bar &&
        (flat ? Math.abs(st.x1 - st.x2) < 0.2 : Math.abs(st.y1 - st.y2) < 0.2) &&
        (Math.hypot(st.x1 - mx, st.y1 - my) <= TEE_JOIN_PT || Math.hypot(st.x2 - mx, st.y2 - my) <= TEE_JOIN_PT),
    );
    if (stem) tees.push({ x: mx, y: my });
  }
  for (const t of tees) {
    const near = outlets
      .map((o) => ({ o, d: Math.hypot(o.x - t.x, o.y - t.y) }))
      .filter((n) => n.d <= TEE_REACH_PT && n.o.kind !== 'tv_outlet')
      .sort((a, b) => a.d - b.d)[0];
    if (near) near.o.kind = 'tv_outlet';
  }
}

/** A track is at least this many spots in one straight line… */
const TRACK_MIN = 4;
/** …on a line that is drawn: this share of the run from first to last spot has strokes on it. */
const TRACK_DRAWN = 0.5;

/**
 * Downlights strung on a drawn line are one spot track (the kitchen island's
 * strip), not loose spots. Spots in a row with nothing drawn between them (a
 * corridor) stay loose.
 */
function spotTracks(symbols: ElSymbol[], segments: Segment[]): ElSymbol[] {
  const spots = symbols.filter((s) => s.kind === 'downlight');
  const used = new Set<ElSymbol>();
  const tracks: ElSymbol[] = [];
  for (const axis of ['h', 'v'] as const) {
    const at = (s: ElSymbol) => (axis === 'h' ? s.y : s.x);
    const along = (s: ElSymbol) => (axis === 'h' ? s.x : s.y);
    for (const seed of spots) {
      if (used.has(seed)) continue;
      const row = spots.filter((s) => !used.has(s) && Math.abs(at(s) - at(seed)) < 1).sort((a, b) => along(a) - along(b));
      if (row.length < TRACK_MIN) continue;
      const lo = along(row[0]), hi = along(row[row.length - 1]);
      let drawn = 0;
      for (const g of segments) {
        if (g.gray) continue;
        const flat = axis === 'h' ? Math.abs(g.y2 - g.y1) < 0.3 : Math.abs(g.x2 - g.x1) < 0.3;
        const off = axis === 'h' ? Math.abs((g.y1 + g.y2) / 2 - at(seed)) : Math.abs((g.x1 + g.x2) / 2 - at(seed));
        if (!flat || off > 3) continue;
        const a = axis === 'h' ? Math.min(g.x1, g.x2) : Math.min(g.y1, g.y2);
        const b = axis === 'h' ? Math.max(g.x1, g.x2) : Math.max(g.y1, g.y2);
        drawn += Math.max(0, Math.min(b, hi) - Math.max(a, lo));
      }
      if (drawn < TRACK_DRAWN * (hi - lo)) continue;
      row.forEach((s) => used.add(s));
      const mid = (lo + hi) / 2;
      tracks.push({
        kind: 'spot_track',
        x: axis === 'h' ? mid : at(seed),
        y: axis === 'h' ? at(seed) : mid,
        length: hi - lo,
        angleDeg: axis === 'h' ? 0 : 90,
      });
    }
  }
  return [...symbols.filter((s) => !used.has(s)), ...tracks];
}

/**
 * The grey dashed lines, followed dash to dash in the order the PDF draws
 * them: a line is drawn in one go, so lines that cross (four switches by the
 * hall door, each with its own line) stay apart. A run that ends at a switch
 * controls every lamp it ends at or passes through.
 */
function linkSwitches(lines: PageLines, symbols: ElSymbol[]): ElLink[] {
  const gap = 6;
  type P = { x: number; y: number };
  const runs: P[][] = [];
  let run: P[] = [];
  const follow = (x0: number, y0: number, x1: number, y1: number) => {
    const last = run[run.length - 1];
    if (!last || Math.hypot(last.x - x0, last.y - y0) > gap) {
      if (run.length) runs.push(run);
      run = [{ x: x0, y: y0 }];
    }
    run.push({ x: x1, y: y1 });
  };
  for (const s of lines.segments) if (s.gray) follow(s.x1, s.y1, s.x2, s.y2);
  if (run.length) runs.push(run);
  run = [];
  for (const c of lines.curves ?? []) if (c.gray) follow(c.x0, c.y0, c.x1, c.y1);
  if (run.length) runs.push(run);

  const links: ElLink[] = [];
  const lamps = symbols.map((s, i) => ({ s, i })).filter(({ s }) => s.kind === 'ceiling_lamp' || s.kind === 'downlight' || s.kind === 'spot_track');
  const switches = symbols.map((s, i) => ({ s, i })).filter(({ s }) => s.kind === 'light_switch');
  for (const pts of runs) {
    if (pts.length < 6) continue;
    // The run's two ends: the point farthest from its middle, and the point farthest from that.
    const mid = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    const far = (from: P) => pts.reduce((best, p) => (Math.hypot(p.x - from.x, p.y - from.y) > Math.hypot(best.x - from.x, best.y - from.y) ? p : best), pts[0]);
    const a = far(mid), b = far(a);
    const touches = (s: ElSymbol, r: number) =>
      pts.some((p) => {
        if (s.kind !== 'spot_track') return Math.hypot(p.x - s.x, p.y - s.y) <= r;
        // Anywhere along the track.
        const h = s.angleDeg === 0, half = (s.length ?? 0) / 2;
        const along = h ? p.x - s.x : p.y - s.y, across = h ? p.y - s.y : p.x - s.x;
        return Math.abs(across) <= r && Math.abs(along) <= half + r;
      });
    // The line stops at the end of the lamp's cross, about 2 × r out, or a little short of it.
    const lit = lamps.filter(({ s }) => touches(s, Math.max(14, 2.4 * (s.r ?? 0)))).map(({ i }) => i);
    if (!lit.length) continue;
    // A switch sits at an end of the line, a little off it.
    const atEnd = (e: P) => {
      const near = switches.map(({ s, i }) => ({ i, d: Math.hypot(s.x - e.x, s.y - e.y) })).filter((n) => n.d <= SWITCH_REACH);
      return near.sort((m, n) => m.d - n.d)[0]?.i;
    };
    // A line may also run past its switch on the way between lamps.
    const passing = () => {
      const near = switches.map(({ s, i }) => ({ i, d: Math.min(...pts.map((p) => Math.hypot(p.x - s.x, p.y - s.y))) })).filter((n) => n.d <= SWITCH_PASS);
      return near.sort((m, n) => m.d - n.d)[0]?.i;
    };
    const ends = [atEnd(a), atEnd(b)].filter((i): i is number => i !== undefined);
    if (!ends.length) {
      const by = passing();
      if (by !== undefined) ends.push(by);
    }
    for (const i of new Set(ends)) {
      const have = links.find((l) => l.switchAt === i);
      if (have) have.lamps = [...new Set([...have.lamps, ...lit])];
      else links.push({ switchAt: i, lamps: lit });
    }
  }
  return links;
}
