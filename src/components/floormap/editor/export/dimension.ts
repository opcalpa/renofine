/**
 * A dimension as the architect draws it (Jossi's 1 150 · 800 · 220 · 700):
 * extension lines from what is measured, the dimension line beside it, a
 * short oblique tick at each end and the number above the line, upright or
 * reading from the right. Built in model mm; every size given in PAPER mm and
 * multiplied by the scale, so the dimension reads the same at 1:20 and 1:50.
 */

import { INK, PEN, lineSegs, type DItem } from './drawing';

type Pt = { x: number; y: number };

/** Paper mm. */
export const DIM = {
  text: 1.8,
  /** Gap between what is measured and the extension line. */
  gap: 1,
  /** How far the extension line runs past the dimension line. */
  over: 1.2,
  tick: 1.1,
  /** The number's centre above the dimension line. */
  lift: 1.3,
} as const;

/** "3 200": thin-space thousands, as the planner writes lengths. */
export const mmLabel = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

/**
 * The dimension from `a` to `b`, drawn `offset` paper mm off the line to the
 * side `side` (+1 = left of a→b in screen terms, y down). `scale` = model mm
 * per paper mm (20 at 1:20).
 */
export function dimension(a: Pt, b: Pt, side: 1 | -1, offset: number, scale: number, label = mmLabel(Math.hypot(b.x - a.x, b.y - a.y))): DItem[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1) return [];
  const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  const n = { x: u.y * side, y: -u.x * side };
  const at = (p: Pt, d: number) => ({ x: p.x + n.x * d * scale, y: p.y + n.y * d * scale });
  const a1 = at(a, offset), b1 = at(b, offset);
  const ink = { stroke: INK.ink, width: PEN.hair };
  const out: DItem[] = [];
  for (const p of [a, b]) {
    const s = at(p, Math.min(DIM.gap, offset)), e = at(p, offset + DIM.over);
    out.push({ k: 'path', segs: lineSegs(s.x, s.y, e.x, e.y), ...ink });
  }
  out.push({ k: 'path', segs: lineSegs(a1.x, a1.y, b1.x, b1.y), ...ink });
  // Oblique ticks: 45° across the line, the architect's mark instead of arrows.
  const t = (DIM.tick / 2) * scale;
  const d = { x: (u.x + n.x) * Math.SQRT1_2 * t, y: (u.y + n.y) * Math.SQRT1_2 * t };
  for (const p of [a1, b1]) out.push({ k: 'path', segs: lineSegs(p.x - d.x, p.y - d.y, p.x + d.x, p.y + d.y), stroke: INK.ink, width: PEN.outline });
  let deg = (Math.atan2(u.y, u.x) * 180) / Math.PI;
  // Never upside down: a dimension reads from below or from the right (vertical ones bottom to top).
  if (deg > 89.5 || deg <= -90.5) deg += 180;
  if (deg > 180) deg -= 360;
  // The number stands on the line: on the side that is up as it reads, whichever side the line is on.
  const r = (deg * Math.PI) / 180;
  const line = at({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, offset);
  const lift = DIM.lift * scale;
  out.push({ k: 'text', x: line.x + Math.sin(r) * lift, y: line.y - Math.cos(r) * lift, text: label, size: DIM.text, anchor: 'middle', rotate: deg, color: INK.ink });
  return out;
}
