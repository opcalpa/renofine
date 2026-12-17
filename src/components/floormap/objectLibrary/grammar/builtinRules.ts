/**
 * A built-in bookcase against a wall (Platsbyggd bokhylla, Carl 16–17 dec): open boxes in a grid over an optional row of
 * cupboards, and open places in it: a desk, a TV, a passage over a door ("bygga in skrivbord, ha urholkad plats för TV,
 * bygga över hyllor över dörrar så att det integreras"). Plan, wall view and 3D from one layout.
 */
import { box, seg } from './prims';
import type { FurnitureSolid } from './furnitureRules';
import type { BuiltinNiche, NicheKind, Prim } from './types';

export const BOARD_MM = 18;
export const BUILTIN_BOX_DEFAULT = { w: 400, h: 350 };
/** A desk's top, mm from the floor, and its thickness; the open place above it reaches at least this far up. */
export const DESK_TOP_MM = 740;
const DESK_BOARD_MM = 30;
const DESK_OPEN_TO_MM = 1440;
/** A TV's open place starts no lower than this, and is about this tall. */
const TV_FROM_MM = 450;
const TV_TALL_MM = 900;
/** A passage without a height of its own: a door's 2 100 and its frame. */
const PASS_DEFAULT_MM = 2180;

/** An open place as laid: the columns it takes (c0..c1), its sides (x, w) and its open height (z0..z1). */
export interface LaidNiche {
  kind: NicheKind;
  c0: number;
  c1: number;
  x: number;
  w: number;
  z0: number;
  z1: number;
}

export interface BuiltinLayout {
  /** The boxes' left edges and widths, mm from the left, between the sides. */
  cols: { x: number; w: number }[];
  /** The shelves' tops (open boxes), mm from the floor of the bookcase, each box's height. */
  rows: { z: number; h: number }[];
  /** The cupboards under: height, and whether they have doors. 0 = boxes to the floor. */
  baseMM: number;
  baseDoors: boolean;
  doors: number;
  niches: LaidNiche[];
}

/** The niche over this box, if any. */
export const nicheAt = (layout: BuiltinLayout, ci: number, z: number): LaidNiche | undefined =>
  layout.niches.find((n) => ci >= n.c0 && ci <= n.c1 && z > n.z0 + 1 && z < n.z1 - 1);

/** Whether a box (column, row) is an open box of the grid, not part of a niche. */
export const isBox = (layout: BuiltinLayout, ci: number, ri: number) => {
  const r = layout.rows[ri];
  return !layout.niches.some((n) => ci >= n.c0 && ci <= n.c1 && r.z < n.z1 - 1 && r.z + r.h > n.z0 + 1);
};

/** Whether the cupboard under this column is there: not where a desk or a passage reaches the floor. */
const hasBase = (layout: BuiltinLayout, ci: number) => !layout.niches.some((n) => n.z0 <= 0 && ci >= n.c0 && ci <= n.c1);

function layNiche(n: BuiltinNiche, cols: BuiltinLayout['cols'], rows: BuiltinLayout['rows'], h: number, base: number): LaidNiche | null {
  const lo = n.at - n.width / 2;
  const hi = n.at + n.width / 2;
  let taken = cols.map((c, i) => ({ c, i })).filter(({ c }) => c.x + c.w / 2 > lo && c.x + c.w / 2 < hi);
  if (!taken.length) {
    const nearest = cols.reduce((best, c, i) => (Math.abs(c.x + c.w / 2 - n.at) < Math.abs(cols[best].x + cols[best].w / 2 - n.at) ? i : best), 0);
    taken = [{ c: cols[nearest], i: nearest }];
  }
  const c0 = taken[0].i;
  const c1 = taken[taken.length - 1].i;
  const x = cols[c0].x;
  const w = cols[c1].x + cols[c1].w - x;
  // The open place ends at a shelf: the first one at or over what it needs, or the top.
  const ceilingOver = (need: number) => rows.map((r) => r.z - BOARD_MM).find((z) => z >= need) ?? h - BOARD_MM;
  if (n.kind === 'tv') {
    const from = Math.max(base, TV_FROM_MM);
    const inRows = rows.filter((r) => Math.min(r.z + r.h, from + TV_TALL_MM) - Math.max(r.z, from) > r.h / 2);
    if (!inRows.length) return null;
    return { kind: 'tv', c0, c1, x, w, z0: inRows[0].z - BOARD_MM, z1: inRows[inRows.length - 1].z + inRows[inRows.length - 1].h };
  }
  const need = n.kind === 'desk' ? DESK_OPEN_TO_MM : n.heightMM ?? PASS_DEFAULT_MM;
  // A passage gets a board of its own over the door when the next shelf is far above it; the box over it is lower.
  const ceiling = ceilingOver(need);
  return { kind: n.kind, c0, c1, x, w, z0: 0, z1: n.kind === 'pass' && ceiling - need > 200 ? Math.min(need, h - BOARD_MM) : ceiling };
}

/** The boxes as many as fit the size, each as near the chosen box as the size allows: the count follows the size. */
export function builtinLayout(w: number, h: number, box = BUILTIN_BOX_DEFAULT, baseMM = 0, baseDoors = true, niches: BuiltinNiche[] = []): BuiltinLayout {
  const inner = w - 2 * BOARD_MM;
  const n = Math.max(1, Math.round(inner / (box.w + BOARD_MM)));
  const cw = (inner - (n - 1) * BOARD_MM) / n;
  const cols = Array.from({ length: n }, (_, i) => ({ x: BOARD_MM + i * (cw + BOARD_MM), w: cw }));
  const base = Math.max(0, Math.min(baseMM, h - 200));
  const upper = h - base - BOARD_MM;
  const m = Math.max(1, Math.round(upper / (box.h + BOARD_MM)));
  const rh = (upper - m * BOARD_MM) / m;
  const rows = Array.from({ length: m }, (_, i) => ({ z: base + BOARD_MM + i * (rh + BOARD_MM), h: rh }));
  const doors = Math.max(1, Math.round(w / 500));
  const laid = niches.map((x) => layNiche(x, cols, rows, h, base)).filter((x): x is LaidNiche => x !== null);
  // Two niches never share a column: the first one asked for keeps it.
  const kept: LaidNiche[] = [];
  for (const l of laid) if (!kept.some((k) => l.c0 <= k.c1 && l.c1 >= k.c0)) kept.push(l);
  return { cols, rows, baseMM: base, baseDoors, doors, niches: kept };
}

/** Runs of neighbouring columns that pass `keep`: [first, last] pairs. */
function runs(n: number, keep: (ci: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (!keep(i)) continue;
    if (out.length && out[out.length - 1][1] === i - 1) out[out.length - 1][1] = i;
    else out.push([i, i]);
  }
  return out;
}

/** A run's sides: from its first column's left edge to its last one's right edge. */
const span = (layout: BuiltinLayout, [a, b]: [number, number]) => ({ x: layout.cols[a].x, w: layout.cols[b].x + layout.cols[b].w - layout.cols[a].x });

export function builtinPlan(w: number, d: number, layout: BuiltinLayout): Prim[] {
  const out: Prim[] = [box(w, d)];
  for (const c of layout.cols.slice(1)) out.push(seg(c.x - BOARD_MM / 2, 0, c.x - BOARD_MM / 2, d));
  return out;
}

export function builtinElevation(w: number, h: number, layout: BuiltinLayout): Prim[] {
  const passes = layout.niches.filter((nc) => nc.kind === 'pass');
  // The body in tone, but where a passage goes through it shows the wall and its door.
  const out: Prim[] = passes.length ? [{ t: 'rect', x: 0, y: 0, w, h, line: 'outline' }] : [box(w, h)];
  if (passes.length) {
    const edges = [0, ...passes.flatMap((p) => [p.x, p.x + p.w]), w].sort((a, b) => a - b);
    for (let i = 0; i < edges.length; i += 2) if (edges[i + 1] - edges[i] > 1) out.push({ t: 'rect', x: edges[i], y: 0, w: edges[i + 1] - edges[i], h, line: 'hair', fill: 'tone' });
    for (const p of passes) out.push({ t: 'rect', x: p.x, y: 0, w: p.w, h: h - p.z1, line: 'hair', fill: 'tone' });
  }
  const y = (z: number) => h - z;
  const n = layout.cols.length;
  if (layout.baseMM > 0) {
    for (const run of runs(n, (ci) => hasBase(layout, ci))) {
      const { x, w: rw } = span(layout, run);
      if (layout.baseDoors) {
        const doors = Math.max(1, Math.round(rw / 500));
        out.push({ t: 'rect', x, y: y(layout.baseMM), w: rw, h: layout.baseMM, line: 'outline', fill: 'tone' });
        for (let i = 1; i < doors; i++) out.push(seg(x + (rw * i) / doors, y(layout.baseMM), x + (rw * i) / doors, h));
      } else {
        // Open below: deeper boxes with one shelf, the same dividers.
        for (let ci = run[0]; ci <= run[1]; ci++) out.push({ t: 'rect', x: layout.cols[ci].x, y: y(layout.baseMM), w: layout.cols[ci].w, h: layout.baseMM - BOARD_MM, line: 'hair', fill: 'paper' });
        out.push(seg(x, y(layout.baseMM / 2), x + rw, y(layout.baseMM / 2)));
      }
    }
  }
  layout.rows.forEach((r, ri) =>
    layout.cols.forEach((c, ci) => {
      if (isBox(layout, ci, ri)) out.push({ t: 'rect', x: c.x, y: y(r.z + r.h), w: c.w, h: r.h, line: 'hair', fill: 'paper' });
    }),
  );
  for (const nc of layout.niches) {
    // A passage shows the wall and its door behind it: no fill.
    out.push({ t: 'rect', x: nc.x, y: y(nc.z1), w: nc.w, h: nc.z1 - nc.z0, line: 'hair', ...(nc.kind === 'pass' ? {} : { fill: 'paper' as const }) });
    // The lower boxes over a passage with a board of its own.
    for (const r of layout.rows) {
      if (r.z < nc.z1 && r.z + r.h > nc.z1 + BOARD_MM) {
        for (let ci = nc.c0; ci <= nc.c1; ci++) out.push({ t: 'rect', x: layout.cols[ci].x, y: y(r.z + r.h), w: layout.cols[ci].w, h: r.z + r.h - nc.z1 - BOARD_MM, line: 'hair', fill: 'paper' });
      }
    }
    if (nc.kind === 'desk') out.push({ t: 'rect', x: nc.x, y: y(DESK_TOP_MM), w: nc.w, h: DESK_BOARD_MM, line: 'outline', fill: 'tone' });
  }
  return out;
}

/** The boards: two sides, the top, the back, a shelf under every row, the dividers; the base a closed body; and the niches'. */
export function builtinSolids(w: number, d: number, h: number, layout: BuiltinLayout): FurnitureSolid[] {
  const T = BOARD_MM;
  const block = (x: number, y: number, z: number, bw: number, bd: number, bh: number): FurnitureSolid => ({ x, y, z, w: bw, d: bd, h: bh });
  const n = layout.cols.length;
  const out: FurnitureSolid[] = [block(0, 0, 0, T, d, h), block(w - T, 0, 0, T, d, h), block(T, 0, h - T, w - 2 * T, d, T)];
  // The back, open where a passage goes through to its door.
  const passes = layout.niches.filter((nc) => nc.kind === 'pass');
  let from = T;
  for (const p of [...passes].sort((a, b) => a.x - b.x)) {
    if (p.x - from > 1) out.push(block(from, 0, 0, p.x - from, T, h));
    out.push(block(p.x, 0, p.z1, p.w, T, h - p.z1));
    from = p.x + p.w;
  }
  if (w - T - from > 1) out.push(block(from, 0, 0, w - T - from, T, h));
  if (layout.baseMM > 0) {
    for (const run of runs(n, (ci) => hasBase(layout, ci))) {
      const { x, w: rw } = span(layout, run);
      if (layout.baseDoors) out.push(block(x, 0, 0, rw, d, layout.baseMM));
      else out.push(block(x, 0, 0, rw, d, T), block(x, 0, layout.baseMM / 2 - T / 2, rw, d, T));
    }
  }
  // A shelf under every row, where no niche is open over it; a niche keeps its floor and its ceiling.
  const boardAt = (ci: number, z: number) => !layout.niches.some((nc) => ci >= nc.c0 && ci <= nc.c1 && z > nc.z0 + 1 && z < nc.z1 - 1);
  for (const r of layout.rows) {
    const z = r.z - T;
    for (const run of runs(n, (ci) => boardAt(ci, z + T / 2))) {
      const { x, w: rw } = span(layout, run);
      out.push(block(x - (run[0] === 0 ? 0 : T), 0, z, rw + (run[0] === 0 ? 0 : T), d, T));
    }
  }
  for (const nc of layout.niches) if (nc.kind === 'tv' && nc.z0 > T) out.push(block(nc.x, 0, nc.z0, nc.w, d, T));
  // A passage's own board over the door, when no shelf lies there.
  for (const nc of layout.niches) if (nc.kind === 'pass' && !layout.rows.some((r) => Math.abs(r.z - T - nc.z1) < 1) && nc.z1 < h - T - 1) out.push(block(nc.x, 0, nc.z1, nc.w, d, T));
  // The dividers, from above the base to the top, broken where a niche spans across them.
  const above = layout.baseMM > 0 && layout.baseDoors ? layout.rows[0]?.z ?? T : T;
  for (let ci = 1; ci < n; ci++) {
    const x = layout.cols[ci].x - T;
    const cut = layout.niches.filter((nc) => nc.c0 < ci && nc.c1 >= ci).sort((a, b) => a.z0 - b.z0);
    const start = hasBase(layout, ci) && hasBase(layout, ci - 1) ? above : T;
    let z = start;
    for (const nc of cut) {
      if (nc.z0 - z > 1) out.push(block(x, 0, z, T, d, nc.z0 - z));
      z = Math.max(z, nc.z1);
    }
    if (h - T - z > 1) out.push(block(x, 0, z, T, d, h - T - z));
  }
  for (const nc of layout.niches) if (nc.kind === 'desk') out.push(block(nc.x, 0, DESK_TOP_MM - DESK_BOARD_MM, nc.w, d, DESK_BOARD_MM));
  return out;
}
