import type { WallStrip } from './rooms.ts';

/** Rows of a table (revision lines 60 mm apart, title fields 230) lie this close at 1:20; four walls in a row never do, a room is between them. */
const ROW_SPACING_MM = 400;
/** Pieces start (or end) in the same place within this. */
const SAME_END_MM = 30;
/** A table has at least this many rows. */
const MIN_ROWS = 4;
/** Deeper than any wall: a window symbol is four lines too, but all of them inside the wall's thickness. */
const DEEPER_THAN_A_WALL_MM = 600;

/**
 * The strips that are a table's rows, not walls. A title block or revision table is drawn as
 * parallel lines a text line apart, all starting at the table's edge; paired into strips they
 * stack four deep or more, and joined with the facade wall beside them they made one wall a
 * metre thick (Furusundsgatan's layout, UX-rond 2026-12-04). Walls start together too (partitions
 * off one corridor), but a room apart; a window symbol stacks four lines, but inside the wall.
 */
export function tableRows(strips: WallStrip[]): Set<WallStrip> {
  const out = new Set<WallStrip>();
  const groups = new Map<string, { strip: WallStrip; off: number }[]>();
  for (const s of strips) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    let ux = dx / length, uy = dy / length;
    if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uy < 0)) { ux = -ux; uy = -uy; }
    const angle = Math.round((Math.atan2(uy, ux) * 180) / Math.PI);
    const ta = s.x1 * ux + s.y1 * uy, tb = s.x2 * ux + s.y2 * uy;
    const off = -s.x1 * uy + s.y1 * ux;
    for (const [side, t] of [['start', Math.min(ta, tb)], ['end', Math.max(ta, tb)]] as const) {
      const key = `${angle}|${side}|${Math.round(t / SAME_END_MM)}`;
      groups.set(key, [...(groups.get(key) ?? []), { strip: s, off }]);
    }
  }
  for (const members of groups.values()) {
    const sorted = [...members].sort((a, b) => a.off - b.off);
    let run: typeof sorted = [];
    const flush = () => {
      const rows = new Set(run.map((m) => Math.round(m.off / 5)));
      const depth = Math.max(...run.map((m) => m.off + m.strip.thicknessMm / 2)) - Math.min(...run.map((m) => m.off - m.strip.thicknessMm / 2));
      if (rows.size >= MIN_ROWS && depth > DEEPER_THAN_A_WALL_MM) run.forEach((m) => out.add(m.strip));
    };
    for (const m of sorted) {
      if (run.length && m.off - run[run.length - 1].off > ROW_SPACING_MM) { flush(); run = []; }
      run.push(m);
    }
    flush();
  }
  return out;
}
