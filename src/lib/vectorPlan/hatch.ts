/**
 * Take the hatching out of a drawing before anything looks for walls.
 *
 * An architect's flooring sheet fills every room with a hatch: AutoCAD's DOTS
 * for carpet (each dot a closed 14-gon, 0.7 pt wide), staves for herringbone,
 * a grid for tiles. Jossi's flooring plan is 640 277 segments of which 3 800 are
 * the plan: read as wall candidates the hatch took 5 minutes per scale, killed
 * the tab with six scales side by side, and herringbone cut the living room
 * into pieces whose gaps read as doors (BACKLOG `import-hatch-as-floor-layer`).
 *
 * Two rules, both tried against five sheets before they were written:
 * 1. A closed loop under 2 pt across is a dot. Nothing else on a plan is that small.
 * 2. Hatching is many short strokes packed over an AREA. A dashed line is just
 *    as repetitive but one cell wide, so it does not survive an opening of the
 *    density mask. Inside a dense area (and one cell around it, where the hatch
 *    is clipped at the room's edge) only strokes at its dominant angles go, so
 *    a door jamb across the hatch stays.
 * 3. A tile grid or a stair is drawn as long lines, which rule 2 never sees:
 *    six or more parallel lines at one even step under 48 pt. A wall is a pair,
 *    a window three lines; neither makes a run of six.
 * 4. A solid fill exported as a triangle mesh: triangles sharing an edge.
 * 5. A layer that is almost all hatch by rules 1–4 is the hatch layer: its
 *    remaining lines (the outlines of the hatched areas, a stone bond's joints)
 *    go with it. Decided by what the layer holds, never by its name: on Jossi's
 *    seven sheets FLOOR is 100 % hatch and no other layer reaches 90 %.
 *    Layer names and "same angle and length anywhere" were tried and rejected:
 *    files without layers exist, and every sheet's dashed lines are such a family.
 *
 * Page units throughout: a hatch is drawn at a paper scale, whatever the plan's.
 * Pure, no imports at runtime: runs in the browser and in the eval harness.
 */
import type { PageLines, Segment } from './segments.ts';

/** Grid cell for the density mask, page points. */
const CELL = 24;
/** Strokes longer than this are walls, frames and dimension lines, never hatch. */
const SHORT = 60;
/** Stroke length per unit of cell area that counts as filled. */
const DENSITY = 0.03;
/** A dot is worth this much stroke: enough that a field of dots fills its cells. */
const DOT_WEIGHT = 7;
/** A closed loop under this, page points both ways, is a dot. */
const DOT_PT = 2;
/** A stroke kind is the area's own when it is at least this share of its strokes… */
const DOMINANT_SHARE = 0.1;
/** …and at least this many. */
const DOMINANT_MIN = 30;
/** Evenly spaced parallel lines: at least this many… */
const RUN_MIN = 6;
/** …at most this far apart (page points; 330 mm at 1:20)… */
const RUN_STEP = 48;
/** …with steps equal to this share. */
const RUN_SLACK = 0.06;
/** A named layer this much hatch, with at least LAYER_MIN lines, goes entirely. */
const LAYER_SHARE = 0.95;
const LAYER_MIN = 500;

export interface HatchRegion {
  /** Bounding box, page points. */
  x: number;
  y: number;
  w: number;
  h: number;
  dots: number;
  strokes: number;
}

/**
 * What a hatched area IS, read from the strokes it is made of — the pattern,
 * never the colour or the layer name, so any architect's sheet reads the same:
 * dots = carpet, short diagonals = herringbone, small closed pieces = stone or
 * tiles in a bond, short straight strokes and grids = tiles, a grey fill = a
 * tone (Jossi: new floor to match).
 */
export type HatchKind = 'dots' | 'herringbone' | 'stone' | 'tiles' | 'solid';

export interface HatchArea {
  kind: HatchKind;
  /** Cells of the hatch grid (index = row * cols + col) for stroke patterns… */
  cells?: number[];
  /** …or the exact outline for a fill, page points, with its holes. */
  ring?: { x: number; y: number }[];
  holes?: { x: number; y: number }[][];
  /** Page points². */
  area: number;
}

export interface HatchGrid {
  cell: number;
  cols: number;
  rows: number;
}

export interface Unhatched {
  lines: PageLines;
  regions: HatchRegion[];
  /** The hatch as floor areas by kind, for the floor layer (`floorLayer.ts`). */
  areas: HatchArea[];
  grid: HatchGrid;
  /** Segments taken out, dots included. */
  removed: number;
}

const isDot = (s: Segment) => !!s.loop && s.loop.w < DOT_PT && s.loop.h < DOT_PT;

/** Within 3° of an axis: a stair's nosing can be one, a 45° hatch stroke never. */
const axisAligned = (s: Segment) => {
  const dx = Math.abs(s.x2 - s.x1), dy = Math.abs(s.y2 - s.y1);
  return Math.min(dx, dy) <= 0.05 * Math.max(dx, dy);
};

const strokeKind = (s: Segment, len: number) =>
  `${Math.round(((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI + 180) % 180)}|${Math.round(len)}`;

export function removeHatching(lines: PageLines): Unhatched {
  const W = Math.max(1, Math.ceil(lines.width / CELL));
  const H = Math.max(1, Math.ceil(lines.height / CELL));
  const cellOf = (s: Segment) => {
    const cx = Math.floor((s.x1 + s.x2) / 2 / CELL);
    const cy = Math.floor((s.y1 + s.y2) / 2 / CELL);
    return cx < 0 || cy < 0 || cx >= W || cy >= H ? -1 : cy * W + cx;
  };

  const lengths = new Float64Array(lines.segments.length);
  const density = new Float64Array(W * H);
  lines.segments.forEach((s, i) => {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    lengths[i] = len;
    const dot = isDot(s);
    if (!dot && len >= SHORT) return;
    const c = cellOf(s);
    if (c >= 0) density[c] += dot ? DOT_WEIGHT / 14 : len;
  });

  const filled = new Uint8Array(W * H);
  const limit = DENSITY * CELL * CELL;
  for (let i = 0; i < W * H; i++) filled[i] = density[i] >= limit ? 1 : 0;
  const area = dilate(erode(filled, W, H), W, H);

  const label = new Int32Array(W * H);
  let count = 0;
  for (let i = 0; i < W * H; i++) {
    if (!area[i] || label[i]) continue;
    count++;
    const stack = [i];
    label[i] = count;
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % W, y = (j / W) | 0;
      for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1]) {
        if (k >= 0 && area[k] && !label[k]) {
          label[k] = count;
          stack.push(k);
        }
      }
    }
  }

  // Each area's own stroke kinds.
  const kinds = Array.from({ length: count + 1 }, () => new Map<string, number>());
  const totals = new Int32Array(count + 1);
  lines.segments.forEach((s, i) => {
    if (isDot(s) || lengths[i] >= SHORT) return;
    const c = cellOf(s);
    const id = c >= 0 ? label[c] : 0;
    if (!id) return;
    const k = strokeKind(s, lengths[i]);
    kinds[id].set(k, (kinds[id].get(k) ?? 0) + 1);
    totals[id]++;
  });
  const ownAngles = kinds.map((m, id) => {
    const floor = Math.max(DOMINANT_MIN, DOMINANT_SHARE * totals[id]);
    return new Set([...m].filter(([, n]) => n >= floor).map(([k]) => Number(k.split('|')[0])));
  });
  // The hatch is clipped where the room ends: its last staves sit one cell out.
  const near = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!label[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && !near[ny * W + nx]) near[ny * W + nx] = label[i];
      }
    }
  }
  const angleOf = (s: Segment) => Math.round(((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI + 180) % 180) % 180;
  const grid = evenRuns(lines.segments, lengths);
  const mesh = triangleMesh(lines.segments);

  const isHatch = lines.segments.map((s, i) => {
    // A grey floor filled without a stroke has an outline nobody drew: it goes with
    // the hatch. A stroked grey fill may be a wall's poché and stays a candidate.
    if (isDot(s) || grid.has(i) || mesh.has(i) || s.fillOnly) return true;
    const c = cellOf(s);
    const id = c >= 0 ? near[c] : 0;
    return id > 0 && lengths[i] < SHORT && ownAngles[id].has(angleOf(s));
  });
  const perLayer = new Map<string, { n: number; hatch: number }>();
  lines.segments.forEach((s, i) => {
    if (!s.layer) return;
    const t = perLayer.get(s.layer) ?? { n: 0, hatch: 0 };
    t.n++;
    if (isHatch[i]) t.hatch++;
    perLayer.set(s.layer, t);
  });
  const hatchLayers = new Set([...perLayer].filter(([, t]) => t.n >= LAYER_MIN && t.hatch >= LAYER_SHARE * t.n).map(([l]) => l));

  const boxes = new Map<number, HatchRegion & { x2: number; y2: number }>();
  const kept: Segment[] = [];
  const stairLines: Segment[] = [];
  lines.segments.forEach((s, i) => {
    if (!isHatch[i] && !hatchLayers.has(s.layer)) {
      kept.push(s);
      return;
    }
    if (!isDot(s) && !s.fillOnly && axisAligned(s)) stairLines.push(s);
    const c = cellOf(s);
    const id = c >= 0 ? label[c] : 0;
    if (!id) return;
    const dot = isDot(s);
    const b = boxes.get(id) ?? { x: Infinity, y: Infinity, x2: -Infinity, y2: -Infinity, w: 0, h: 0, dots: 0, strokes: 0 };
    b.x = Math.min(b.x, s.x1, s.x2);
    b.y = Math.min(b.y, s.y1, s.y2);
    b.x2 = Math.max(b.x2, s.x1, s.x2);
    b.y2 = Math.max(b.y2, s.y1, s.y2);
    if (dot) b.dots++;
    else b.strokes++;
    boxes.set(id, b);
  });

  const regions = [...boxes.values()].map(({ x, y, x2, y2, strokes, dots: d }) => ({
    x,
    y,
    w: x2 - x,
    h: y2 - y,
    dots: Math.round(d / 14),
    strokes,
  }));
  // A stone bond's joints are long closed pieces that only the layer rule takes.
  // A solid fill exported as a triangle mesh is a tone, like a grey fill.
  const classes = lines.segments.map((s, i): StrokeClass | null => {
    if (s.tone) return null;
    if (mesh.has(i)) return 'solid';
    const c = strokeClass(s, lengths[i]);
    return isHatch[i] || (hatchLayers.has(s.layer) && c === 'pieces') ? c : null;
  });
  const areas = [...kindAreas(lines.segments, classes, lengths, W, H), ...fillAreas(lines)];
  return {
    lines: { ...lines, segments: kept, stairLines },
    regions,
    areas,
    grid: { cell: CELL, cols: W, rows: H },
    removed: lines.segments.length - kept.length,
  };
}

/** A closed piece this size or smaller (page points) is a stone or a tile. */
const PIECE_PT = 200;
/** A kind needs this much stroke in a cell (same scale as DENSITY) to own it. */
const KIND_DENSITY = 0.03;
/** Areas smaller than this many cells are noise (a legend swatch is ~6). */
const AREA_MIN_CELLS = 3;

type StrokeClass = 'dots' | 'herringbone' | 'pieces' | 'tiles' | 'solid';
const CLASSES: StrokeClass[] = ['dots', 'herringbone', 'pieces', 'tiles', 'solid'];

function strokeClass(s: Segment, len: number): StrokeClass {
  if (isDot(s)) return 'dots';
  if (s.loop && Math.max(s.loop.w, s.loop.h) <= PIECE_PT && Math.min(s.loop.w, s.loop.h) > DOT_PT) return 'pieces';
  const a = ((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI + 180) % 90;
  const off = Math.min(a, 90 - a);
  return off > 8 && len < SHORT ? 'herringbone' : 'tiles';
}

/**
 * Each cell takes the class with the most stroke in it; long grid lines are
 * spread over every cell they cross. Cells of one kind that touch are one area.
 * Pieces split by shape: a bond of oblong stones of mixed length is stone, a
 * field of near-square pieces is tiles.
 */
function kindAreas(segments: Segment[], classes: (StrokeClass | null)[], lengths: Float64Array, W: number, H: number): HatchArea[] {
  const weight = CLASSES.map(() => new Float64Array(W * H));
  const pieces = new Map<number, { oblong: number; n: number }>();
  const add = (k: number, x: number, y: number, w: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    if (cx >= 0 && cy >= 0 && cx < W && cy < H) weight[k][cy * W + cx] += w;
  };
  segments.forEach((s, i) => {
    const cls = classes[i];
    if (!cls) return;
    const k = CLASSES.indexOf(cls);
    if (cls === 'dots') {
      add(k, s.x1, s.y1, DOT_WEIGHT / 14);
      return;
    }
    const steps = Math.max(1, Math.ceil(lengths[i] / (CELL / 2)));
    for (let t = 0; t < steps; t++) {
      const f = (t + 0.5) / steps;
      add(k, s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f, lengths[i] / steps);
    }
    if (cls === 'pieces' && s.loop) {
      const c = Math.floor((s.y1 + s.y2) / 2 / CELL) * W + Math.floor((s.x1 + s.x2) / 2 / CELL);
      const p = pieces.get(c) ?? { oblong: 0, n: 0 };
      p.n++;
      if (Math.max(s.loop.w, s.loop.h) > 1.4 * Math.min(s.loop.w, s.loop.h)) p.oblong++;
      pieces.set(c, p);
    }
  });

  const limit = KIND_DENSITY * CELL * CELL;
  const kind = new Int8Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++) {
    let best = -1, bw = limit;
    for (let k = 0; k < CLASSES.length; k++) if (weight[k][i] >= bw) { best = k; bw = weight[k][i]; }
    kind[i] = best;
  }
  // Room names and dimension text punch holes in a hatch: a cell mostly
  // surrounded by one kind is that kind.
  for (let pass = 0; pass < 2; pass++) {
    const next = kind.slice();
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (kind[i] >= 0) continue;
        const count = new Int32Array(CLASSES.length);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (kind[i + dy * W + dx] >= 0) count[kind[i + dy * W + dx]]++;
        const k = count.indexOf(Math.max(...count));
        if (count[k] >= 5) next[i] = k;
      }
    }
    kind.set(next);
  }

  const seen = new Uint8Array(W * H);
  const out: HatchArea[] = [];
  for (let i = 0; i < W * H; i++) {
    if (kind[i] < 0 || seen[i]) continue;
    const k = kind[i];
    const cells = [i];
    seen[i] = 1;
    for (let n = 0; n < cells.length; n++) {
      const j = cells[n];
      const x = j % W, y = (j / W) | 0;
      for (const m of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1]) {
        if (m >= 0 && !seen[m] && kind[m] === k) {
          seen[m] = 1;
          cells.push(m);
        }
      }
    }
    if (cells.length < AREA_MIN_CELLS) continue;
    let cls: HatchKind = CLASSES[k] === 'pieces' ? 'tiles' : (CLASSES[k] as HatchKind);
    if (CLASSES[k] === 'pieces') {
      let oblong = 0, n = 0;
      for (const c of cells) {
        const p = pieces.get(c);
        if (p) { oblong += p.oblong; n += p.n; }
      }
      cls = n && oblong / n > 0.5 ? 'stone' : 'tiles';
    }
    out.push({ kind: cls, cells, area: cells.length * CELL * CELL });
  }
  return out;
}

/** A floor drawn as a tone: each grey fill bigger than a hatch dot. */
function fillAreas(lines: PageLines): HatchArea[] {
  // A fill painted twice (fill, then fill-and-stroke) is one area; same corners = same fill.
  const seen = new Set<string>();
  const fills = (lines.fills ?? []).filter((f) => {
    const key = f.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).sort().join(' ');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // A long strip a few points wide is a wall's poché or a counter's edge, not a floor.
  return fills.filter((f) => !isStrip(f.points)).map((f) => ({
    kind: 'solid' as const,
    ring: f.points,
    ...(f.holes ? { holes: f.holes } : {}),
    area: ringArea(f.points) - (f.holes ?? []).reduce((s, h) => s + ringArea(h), 0),
  }));
}

/** A tone narrower than this (twice area over perimeter, page points)… */
const STRIP_WIDTH_PT = 12;
/** …and this many times longer than wide is a strip: poché, not floor. */
const STRIP_ASPECT = 8;

function isStrip(pts: { x: number; y: number }[]): boolean {
  const width = (2 * ringArea(pts)) / perimeter(pts);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const long = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return width < STRIP_WIDTH_PT && long > STRIP_ASPECT * width;
}

const perimeter = (pts: { x: number; y: number }[]) =>
  pts.reduce((s, p, i) => s + Math.hypot(pts[(i + 1) % pts.length].x - p.x, pts[(i + 1) % pts.length].y - p.y), 0) || 1;

const ringArea = (pts: { x: number; y: number }[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};

/** Indices of lines in runs of evenly spaced parallels (tile grids, stairs). */
function evenRuns(segments: Segment[], lengths: Float64Array): Set<number> {
  const byAngle = new Map<number, { i: number; offset: number; lo: number; hi: number }[]>();
  segments.forEach((s, i) => {
    if (lengths[i] < SHORT) return;
    let a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    if (a < 0) a += Math.PI;
    if (a >= Math.PI) a -= Math.PI;
    const key = Math.round((a * 180) / Math.PI) % 180;
    const ux = Math.cos((key * Math.PI) / 180), uy = Math.sin((key * Math.PI) / 180);
    const p1 = s.x1 * ux + s.y1 * uy, p2 = s.x2 * ux + s.y2 * uy;
    const list = byAngle.get(key) ?? [];
    list.push({ i, offset: -s.x1 * uy + s.y1 * ux, lo: Math.min(p1, p2), hi: Math.max(p1, p2) });
    byAngle.set(key, list);
  });
  const out = new Set<number>();
  for (const list of byAngle.values()) {
    if (list.length < RUN_MIN) continue;
    list.sort((a, b) => a.offset - b.offset);
    // Lines at one offset (a grid line broken by a fixture) count once.
    const rows: (typeof list)[] = [];
    for (const l of list) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(l.offset - last[0].offset) < 0.05) last.push(l);
      else rows.push([l]);
    }
    let start = 0;
    for (let k = 1; k <= rows.length; k++) {
      const step = k < rows.length ? rows[k][0].offset - rows[k - 1][0].offset : Infinity;
      const first = rows[start + 1] ? rows[start + 1][0].offset - rows[start][0].offset : step;
      const even = step <= RUN_STEP && Math.abs(step - first) <= RUN_SLACK * first && overlaps(rows[k - 1], rows[k]);
      if (k < rows.length && even) continue;
      if (k - start >= RUN_MIN) for (let r = start; r < k; r++) rows[r].forEach((l) => out.add(l.i));
      start = k;
    }
  }
  return out;
}

const overlaps = (a: { lo: number; hi: number }[], b: { lo: number; hi: number }[]) => {
  const lo = Math.max(Math.min(...a.map((l) => l.lo)), Math.min(...b.map((l) => l.lo)));
  const hi = Math.min(Math.max(...a.map((l) => l.hi)), Math.max(...b.map((l) => l.hi)));
  return hi > lo;
};

/** Indices of edges of triangles that share an edge with another triangle. */
function triangleMesh(segments: Segment[]): Set<number> {
  const key = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const edge = (s: Segment) => [key(s.x1, s.y1), key(s.x2, s.y2)].sort().join('|');
  const triangles: number[][] = [];
  for (let i = 0; i + 2 < segments.length; i++) {
    const [a, b, c] = [segments[i], segments[i + 1], segments[i + 2]];
    if (!a.loop || a.loop !== b.loop || b.loop !== c.loop) continue;
    if (segments[i - 1]?.loop === a.loop || segments[i + 3]?.loop === a.loop) continue;
    triangles.push([i, i + 1, i + 2]);
  }
  const seen = new Map<string, number>();
  for (const t of triangles) for (const i of t) seen.set(edge(segments[i]), (seen.get(edge(segments[i])) ?? 0) + 1);
  const out = new Set<number>();
  for (const t of triangles) if (t.some((i) => (seen.get(edge(segments[i])) ?? 0) > 1)) t.forEach((i) => out.add(i));
  return out;
}

function erode(m: Uint8Array, W: number, H: number): Uint8Array {
  const out = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!m[(y + dy) * W + x + dx]) { all = 0; break; }
      out[y * W + x] = all;
    }
  }
  return out;
}

function dilate(m: Uint8Array, W: number, H: number): Uint8Array {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H) out[ny * W + nx] = 1;
        }
      }
    }
  }
  return out;
}
