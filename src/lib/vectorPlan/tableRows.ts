import type { WallStrip } from './rooms.ts';

/** Rows of a table (revision lines 60 mm apart, title fields 230) lie this close at 1:20; four walls in a row never do, a room is between them. */
const ROW_SPACING_MM = 400;
/** Pieces start (or end) in the same place within this. */
const SAME_END_MM = 30;
/**
 * A table has at least this many rows. A window symbol in a thick facade is five lines at most (frame, sash,
 * glass, sash, frame), all inside the wall; Furusundsgatan's revision table is thirteen (code review 6 Dec).
 */
const MIN_ROWS = 6;
/** Deeper than any wall: a window symbol is several lines too, but all of them inside the wall's thickness. */
const DEEPER_THAN_A_WALL_MM = 600;
/** Lines this close to one angle are parallel, degrees. */
const SAME_ANGLE_DEG = 1;

type Piece = { strip: WallStrip; angle: number; start: number; end: number; off: number };

/** Sorted values split where the next is more than `gap` past the last: chains, never fixed buckets. */
function chains<T>(items: T[], value: (x: T) => number, gap: number): T[][] {
  const sorted = [...items].sort((a, b) => value(a) - value(b));
  const out: T[][] = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && value(x) - value(last[last.length - 1]) <= gap) last.push(x);
    else out.push([x]);
  }
  return out;
}

/**
 * The strips that are a table's rows, not walls. A title block or revision table is drawn as
 * parallel lines a text line apart, all starting at the table's edge; paired into strips they
 * stack six deep or more, and joined with the facade wall beside them they made one wall a
 * metre thick (Furusundsgatan's layout, UX-rond 2026-12-04). Walls start together too (partitions
 * off one corridor), but a room apart; a window symbol stacks up to five lines, but inside the wall.
 */
export function tableRows(strips: WallStrip[]): Set<WallStrip> {
  const out = new Set<WallStrip>();
  const pieces: Piece[] = [];
  for (const s of strips) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    // One direction per line, angle in [0, 180): a line a hair off vertical either way lands next to its neighbours.
    let ux = dx / length, uy = dy / length;
    if (uy < 0 || (uy === 0 && ux < 0)) { ux = -ux; uy = -uy; }
    const angle = ((Math.atan2(uy, ux) * 180) / Math.PI) % 180;
    const ta = s.x1 * ux + s.y1 * uy, tb = s.x2 * ux + s.y2 * uy;
    pieces.push({ strip: s, angle, start: Math.min(ta, tb), end: Math.max(ta, tb), off: -s.x1 * uy + s.y1 * ux });
  }
  // Near 0° and near 180° are the same direction: lines just under 180 are counted with those near 0.
  const wrapped = pieces.map((p) => (p.angle > 180 - SAME_ANGLE_DEG ? { ...p, angle: p.angle - 180, start: -p.end, end: -p.start, off: -p.off } : p));
  for (const parallel of chains(wrapped, (p) => p.angle, SAME_ANGLE_DEG)) {
    for (const side of ['start', 'end'] as const) {
      for (const sameEdge of chains(parallel, (p) => p[side], SAME_END_MM)) {
        for (const run of chains(sameEdge, (p) => p.off, ROW_SPACING_MM)) {
          const rows = new Set(run.map((m) => Math.round(m.off / 5)));
          const depth = Math.max(...run.map((m) => m.off + m.strip.thicknessMm / 2)) - Math.min(...run.map((m) => m.off - m.strip.thicknessMm / 2));
          if (rows.size >= MIN_ROWS && depth > DEEPER_THAN_A_WALL_MM) run.forEach((m) => out.add(m.strip));
        }
      }
    }
  }
  return out;
}
