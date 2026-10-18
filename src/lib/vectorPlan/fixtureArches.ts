/**
 * Arch-topped outlines: a wall-hung toilet drawn as two parallel sides closed
 * by a curve (a half circle, often split into a few curves) at one end and by
 * the wall or installation line at the other. There is no straight line at
 * the round end, so the rectangle finder (fixtureShapes.ts) never sees a
 * fourth side.
 *
 * Pure, millimetres, axis-aligned only.
 */

export interface ArchLine {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  len: number;
}

export interface ArchArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Arch<L extends ArchLine = ArchLine> {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The two sides, the caller's own line objects. */
  sides: [L, L];
}

/** Ends of a CAD export meet within a few mm. */
const JOIN = 3;
/** Where a side's open end must stop on the wall line. */
const TOL = 30;
const AXIS = 0.017;
/** A toilet's width across the sides, mm. */
const MIN_GAP = 250;
const MAX_GAP = 500;
/** A side's straight run, mm: a toilet's is short; a round wall end's is longer. */
const MIN_SIDE = 150;
const MAX_SIDE = 500;
/** Curves in one arch. */
const MAX_CURVES = 4;

interface Side {
  line: ArchLine;
  /** Along-axis coordinate of the side (x for a vertical). */
  at: number;
  /** The two ends along the axis, lo < hi. */
  lo: number;
  hi: number;
}

const near = (ax: number, ay: number, bx: number, by: number) => Math.abs(ax - bx) <= JOIN && Math.abs(ay - by) <= JOIN;

type Index = Map<string, number[]>;
const CELL = 2 * JOIN;
const key = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

/** Curves by their end points, so a walk looks up neighbours instead of scanning every curve. */
function indexArcs(arcs: ArchArc[]): Index {
  const idx: Index = new Map();
  arcs.forEach((a, i) => {
    for (const k of new Set([key(a.x1, a.y1), key(a.x2, a.y2)])) idx.set(k, [...(idx.get(k) ?? []), i]);
  });
  return idx;
}

function touching(x: number, y: number, idx: Index): number[] {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  const out = new Set<number>();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of idx.get(`${cx + dx},${cy + dy}`) ?? []) out.add(i);
  return [...out];
}

/**
 * Walk curves from (x, y) and return every point a chain of 1..MAX_CURVES
 * curves ends at, with the chain's points (for its extent).
 */
function chainsFrom(x: number, y: number, arcs: ArchArc[], idx: Index): { x: number; y: number; pts: { x: number; y: number }[] }[] {
  const out: { x: number; y: number; pts: { x: number; y: number }[] }[] = [];
  const walk = (px: number, py: number, used: Set<number>, pts: { x: number; y: number }[]) => {
    if (used.size >= MAX_CURVES) return;
    for (const i of touching(px, py, idx)) {
      if (used.has(i)) continue;
      const a = arcs[i];
      let nx: number, ny: number;
      if (near(a.x1, a.y1, px, py)) [nx, ny] = [a.x2, a.y2];
      else if (near(a.x2, a.y2, px, py)) [nx, ny] = [a.x1, a.y1];
      else continue;
      const next = [...pts, { x: nx, y: ny }];
      out.push({ x: nx, y: ny, pts: next });
      walk(nx, ny, new Set([...used, i]), next);
    }
  };
  walk(x, y, new Set(), [{ x, y }]);
  return out;
}

/** Arches with vertical sides; the caller mirrors the drawing for horizontal ones. */
function archesVertical(lines: ArchLine[], perpendicular: ArchLine[], arcs: ArchArc[]): Arch[] {
  const sides: Side[] = [];
  for (const l of lines) {
    if (l.len < MIN_SIDE || l.len > MAX_SIDE) continue;
    if (Math.abs(l.bx - l.ax) / l.len > AXIS) continue;
    sides.push({ line: l, at: (l.ax + l.bx) / 2, lo: Math.min(l.ay, l.by), hi: Math.max(l.ay, l.by) });
  }
  const short = arcs.filter((a) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1) <= MAX_GAP * 1.5);
  const idx = indexArcs(short);
  const endsOnLine = (x: number, y: number) =>
    perpendicular.some((p) => Math.abs((p.ay + p.by) / 2 - y) <= TOL && x >= Math.min(p.ax, p.bx) - TOL && x <= Math.max(p.ax, p.bx) + TOL);
  const out: Arch[] = [];
  for (const a of sides) {
    for (const top of [true, false]) {
      const y = top ? a.lo : a.hi;
      for (const c of chainsFrom(a.at, y, short, idx)) {
        const b = sides.find(
          (s) => s !== a && s.at > a.at && near(s.at, top ? s.lo : s.hi, c.x, c.y),
        );
        if (!b) continue;
        const gap = b.at - a.at;
        if (gap < MIN_GAP || gap > MAX_GAP) continue;
        // The curve bulges past the sides' ends, away from the open end.
        const ys = c.pts.map((p) => p.y);
        const tip = top ? Math.min(...ys) : Math.max(...ys);
        if (top ? tip > y - gap * 0.2 : tip < y + gap * 0.2) continue;
        // The open ends stop together, on the wall or installation line.
        const ya = top ? a.hi : a.lo, yb = top ? b.hi : b.lo;
        if (Math.abs(ya - yb) > TOL || !endsOnLine(a.at, ya) || !endsOnLine(b.at, yb)) continue;
        out.push({ x0: a.at, x1: b.at, y0: top ? tip : Math.min(ya, yb), y1: top ? Math.max(ya, yb) : tip, sides: [a.line, b.line] });
      }
    }
  }
  return out;
}

const flip = (l: ArchLine): ArchLine => ({ ax: l.ay, ay: l.ax, bx: l.by, by: l.bx, len: l.len });

export function findArches<L extends ArchLine>(lines: L[], arcs: ArchArc[]): Arch<L>[] {
  const horizontal = (l: ArchLine) => l.len > 0 && Math.abs(l.by - l.ay) / l.len <= AXIS;
  const vertical = (l: ArchLine) => l.len > 0 && Math.abs(l.bx - l.ax) / l.len <= AXIS;
  const v = archesVertical(lines.filter(vertical), lines.filter(horizontal), arcs).map((r): Arch<L> => ({ ...r, sides: [r.sides[0] as L, r.sides[1] as L] }));
  const original = new Map<ArchLine, L>();
  const flipped = lines.map((l) => {
    const f = flip(l);
    original.set(f, l);
    return f;
  });
  const h = archesVertical(
    flipped.filter(vertical),
    flipped.filter(horizontal),
    arcs.map((a) => ({ x1: a.y1, y1: a.x1, x2: a.y2, y2: a.x2 })),
  ).flatMap((r): Arch<L>[] => {
    const a = original.get(r.sides[0]), b = original.get(r.sides[1]);
    return a && b ? [{ x0: r.y0, y0: r.x0, x1: r.y1, y1: r.x1, sides: [a, b] }] : [];
  });
  return [...v, ...h];
}
