/**
 * What an architect draws on top of the walls: dimension chains and sliding
 * door leaves. Neither is a wall, and both fool the room finder — a dimension
 * line cuts a room in two, a sliding door leaves a gap rooms leak through.
 * Measured on Furusundsgatan rev E (Jossi's Layout), where rev A had neither.
 */
import type { Line, Point } from './rooms.ts';

const PARALLEL_COS = Math.cos((1 * Math.PI) / 180);
const TICK_MAX_MM = 150;

/**
 * A dimension line inside a room ("2630" across Rum 1) is a long thin line,
 * so it would cut the room like a wall. It is told apart by its ticks: a short
 * stroke at 45° crossing it, its middle on the line, near each end. The ticks
 * go with it. `near` is the tick's reach from the line's end — a few points on
 * the sheet, so it is passed in mm for the sheet's scale.
 */
export function dropDimensionLines(lines: Line[], near: number): Line[] {
  const ticks = lines.filter((l) => l.len < TICK_MAX_MM && !l.closed);
  const [cos60, cos30] = [Math.cos(Math.PI / 3), Math.cos(Math.PI / 6)];
  const tickAt = (l: Line, x: number, y: number) =>
    ticks.find((t) => {
      if (t === l) return false;
      const cos = Math.abs(t.ux * l.ux + t.uy * l.uy);
      if (cos < cos60 || cos > cos30) return false;
      const side = (px: number, py: number) => (px - l.ax) * -l.uy + (py - l.ay) * l.ux;
      const sa = side(t.ax, t.ay), sb = side(t.bx, t.by);
      if (sa * sb >= 0 || Math.abs(sa + sb) / 2 > near / 6) return false;
      return Math.hypot((t.ax + t.bx) / 2 - x, (t.ay + t.by) / 2 - y) < near;
    });
  const drop = new Set<Line>();
  for (const l of lines) {
    if (l.len < 2 * TICK_MAX_MM || l.closed) continue;
    const a = tickAt(l, l.ax, l.ay);
    const b = a && tickAt(l, l.bx, l.by);
    if (a && b) drop.add(l).add(a).add(b);
  }
  return drop.size ? lines.filter((l) => !drop.has(l)) : lines;
}

/**
 * A sliding door has no swing: its leaf is a thin rectangle drawn inside the
 * wall's thickness, over the opening and on past a jamb into the wall it slides
 * along. Found from the leaf, not from the wall strips — the wall beside a
 * sliding door is often a short T-junction stub too short to pair into a strip.
 *
 * Along the leaf's axis, the opening is where the wall's faces stop on BOTH
 * sides. A window's glass also sits in the band, but stops at the jambs; a
 * leaf must run at least MIN_PAST_JAMB_MM past one of them. A leaf over less
 * than MIN_DOOR_MM is a cabinet front — rev E's washer tower sits behind one
 * (472 mm) in the corridor, and closing it made the nook a room of its own.
 * Returns each opening as a quad from face to face.
 */
export function slidingDoorOpenings(
  lines: Line[],
  o: { minOpeningMm: number; maxDoorMm: number; maxWallMm: number },
): Point[][] {
  const MIN_LEAF_MM = 300, MAX_LEAF_MM = 2000, MAX_LEAF_THICK_MM = 80, MIN_PAST_JAMB_MM = 100, MIN_DOOR_MM = 600;
  const minGap = Math.max(o.minOpeningMm, MIN_DOOR_MM);
  const candidates = lines.filter((l) => l.len >= MIN_LEAF_MM && l.len <= MAX_LEAF_MM);
  const parallel = lines.filter((l) => l.len >= 30);
  const out: Point[][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i];
    const nx = -a.uy, ny = a.ux;
    const along = (x: number, y: number) => (x - a.ax) * a.ux + (y - a.ay) * a.uy;
    const across = (x: number, y: number) => (x - a.ax) * nx + (y - a.ay) * ny;
    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j];
      if (Math.abs(a.ux * b.ux + a.uy * b.uy) < PARALLEL_COS) continue;
      const d = across(b.ax, b.ay);
      if (Math.abs(d) < 10 || Math.abs(d) > MAX_LEAF_THICK_MM) continue;
      const [b0, b1] = [along(b.ax, b.ay), along(b.bx, b.by)].sort((p, q) => p - q);
      const leafLo = Math.max(0, b0), leafHi = Math.min(a.len, b1);
      if (leafHi - leafLo < MIN_LEAF_MM) continue;
      const mid = d / 2, half = Math.abs(d) / 2;
      // The wall's faces on either side of the leaf, as covered stretches.
      const faces: { lo: number; hi: number; off: number }[][] = [[], []];
      const win0 = leafLo - o.maxDoorMm, win1 = leafHi + o.maxDoorMm;
      for (const f of parallel) {
        if (Math.abs(a.ux * f.ux + a.uy * f.uy) < PARALLEL_COS) continue;
        const off = across(f.ax, f.ay) - mid;
        if (Math.abs(off) <= half + 5 || Math.abs(off) > o.maxWallMm / 2 + half) continue;
        const [t0, t1] = [along(f.ax, f.ay), along(f.bx, f.by)].sort((p, q) => p - q);
        if (t1 < win0 || t0 > win1) continue;
        faces[off > 0 ? 0 : 1].push({ lo: t0, hi: t1, off });
      }
      if (!faces[0].length || !faces[1].length) continue;
      // The opening: a stretch where neither side has a face.
      const covered = (t: number) => faces.some((side) => side.some((f) => f.lo - 1 <= t && t <= f.hi + 1));
      const edges = [...new Set(faces.flat().flatMap((f) => [f.lo, f.hi]))].sort((p, q) => p - q);
      for (let k = 0; k + 1 < edges.length; k++) {
        const g0 = edges[k], g1 = edges[k + 1];
        if (covered((g0 + g1) / 2)) continue;
        const lo = g0, hi = g1;
        const gap = hi - lo;
        if (gap < minGap || gap > o.maxDoorMm) continue;
        const cover = Math.min(hi, leafHi) - Math.max(lo, leafLo);
        if (cover < 0.3 * gap) continue;
        if (leafLo > lo - MIN_PAST_JAMB_MM && leafHi < hi + MIN_PAST_JAMB_MM) continue;
        const key = `${Math.round(lo)}:${Math.round(hi)}:${Math.round(across(a.ax, a.ay) + mid)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const atEnds = (side: typeof faces[0]) =>
          side.filter((f) => Math.abs(f.hi - lo) < 2 || Math.abs(f.lo - hi) < 2).map((f) => f.off);
        const plus = Math.min(...atEnds(faces[0]), o.maxWallMm), minus = Math.max(...atEnds(faces[1]), -o.maxWallMm);
        const p = (t: number, s: number): Point => ({ x: a.ax + a.ux * t + nx * (mid + s), y: a.ay + a.uy * t + ny * (mid + s) });
        out.push([p(lo, minus), p(hi, minus), p(hi, plus), p(lo, plus)]);
      }
    }
  }
  return out;
}

/**
 * A dash-dot threshold can run straight on into another dashed line — rev E's
 * hall opening carries on as the kitchen cabinet's dashed edge, under 80 mm
 * apart — and the joined chain is then too long for a door and reads as a
 * wall being torn down. A jamb tells where the opening ends: a wall face
 * meeting the chain square on. Cut the chain there; pieces shorter than an
 * opening are dropped (they are still dashes, just not thresholds).
 */
export function splitChainsAtJambs(chains: Line[], lines: Line[], minOpeningMm: number): Line[] {
  const TOUCH = 20, SQUARE = 0.02, MIN_JAMB_MM = 60;
  const out: Line[] = [];
  for (const c of chains) {
    if (c.len < 2 * minOpeningMm) {
      out.push(c);
      continue;
    }
    const nx = -c.uy, ny = c.ux;
    const cuts: number[] = [];
    for (const l of lines) {
      if (l.len < MIN_JAMB_MM || Math.abs(l.ux * c.ux + l.uy * c.uy) > SQUARE) continue;
      const da = (l.ax - c.ax) * nx + (l.ay - c.ay) * ny, db = (l.bx - c.ax) * nx + (l.by - c.ay) * ny;
      if (Math.min(Math.abs(da), Math.abs(db)) > TOUCH && da * db > 0) continue;
      const t = (l.ax - c.ax) * c.ux + (l.ay - c.ay) * c.uy;
      if (t > minOpeningMm && t < c.len - minOpeningMm && !cuts.some((u) => Math.abs(u - t) < TOUCH)) cuts.push(t);
    }
    if (!cuts.length) {
      out.push(c);
      continue;
    }
    const ts = [0, ...cuts.sort((p, q) => p - q), c.len];
    for (let k = 0; k + 1 < ts.length; k++) {
      if (ts[k + 1] - ts[k] < minOpeningMm) continue;
      const p = (t: number) => ({ x: c.ax + c.ux * t, y: c.ay + c.uy * t });
      const [a, b] = [p(ts[k]), p(ts[k + 1])];
      out.push({ ...c, ax: a.x, ay: a.y, bx: b.x, by: b.y, len: ts[k + 1] - ts[k] });
    }
  }
  return out;
}
