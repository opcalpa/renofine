/**
 * Read straight line work out of a PRINTED floor plan image — no AI, no OpenCV.
 *
 * A printed plan draws walls as dark strokes: a filled band (estate-agent
 * plans) or two thin parallel lines (CAD prints). Both are axis-aligned in
 * almost every plan. So: threshold to ink, find long horizontal and vertical
 * runs of ink, stack the runs into bands, and emit each band as its edges. A
 * filled wall band gives TWO segments (its two faces) — exactly what the vector
 * engine (src/lib/vectorPlan/rooms.ts) pairs into a wall. A thin band (a single
 * drawn line) gives one segment. Text, hatching and furniture glyphs are made
 * of short runs and fall out on length.
 *
 * Output is in PIXELS, origin top-left, matching vectorPlan/segments.ts. The
 * caller decides the scale (mm per pixel).
 *
 * Pure: no DOM, no Node APIs. Runs in Node (type stripping) and the browser.
 */

import type { ArcEnds, Segment } from '../vectorPlan/segments.ts';

export interface RasterImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray | Uint8Array;
}

export interface RasterLineOptions {
  /** Ink threshold on luminance 0–255; 'otsu' picks it from the histogram. */
  threshold?: number | 'otsu';
  /** A run shorter than this (px) is text or a glyph. Default: 2 % of the image width. */
  minLen?: number;
  /** A band thicker than this (px) is a filled area (a stove, a dark logo), not a stroke. */
  maxThick?: number;
  /** Bands up to this thick are one drawn line, emitted as one centerline. */
  thinMax?: number;
  /** Row-to-row tolerance on a band's ends (px) when stacking runs. */
  endTol?: number;
  /** Emit dashed lines (chains of short collinear runs) as their separate dashes. */
  dashes?: boolean;
  /** Shortest dash (px) and largest gap between dashes (px). */
  dashMin?: number;
  dashGap?: number;
  /**
   * Drop full-height / full-width thin lines repeated at a regular spacing: a
   * printed grid or ruler overlay. Only matters when the overlay is as dark as
   * the drawing (a light-blue grid is already gone after thresholding).
   */
  dropGrid?: boolean;
  /**
   * Emit the curved ink that is left after straight strokes are removed (door
   * swings) as tiny arc pieces. The vector engine only uses arc END points as
   * "swing ink" to tell a door from an opening.
   */
  swingInk?: boolean;
  /** Find straight strokes at any angle (bay windows, chamfers) in the ink the axis pass left. */
  diagonals?: boolean;
  /** Luminance under which a pixel counts as swing ink. Default: 70 % of the way from the ink threshold to white. */
  swingThreshold?: number;
}

export interface RasterLines {
  segments: Segment[];
  arcs: ArcEnds[];
  width: number;
  height: number;
  /** Diagnostics: chosen threshold, band counts. */
  info: { threshold: number; minLen: number; hBands: number; vBands: number; dashes: number; diagonals: number; gridDropped: number; swingPieces: number };
}

interface Band {
  /** Along-axis extent (median of the stacked runs' ends), px. */
  a0: number;
  a1: number;
  /** Cross-axis first and last row/column of ink, inclusive. */
  c0: number;
  c1: number;
  ends0: number[];
  ends1: number[];
}

/** Luminance over white, so transparent PNG backgrounds read as paper. */
export function toGray(img: RasterImage): Uint8Array {
  const { width, height, data } = img;
  const g = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const a = data[i * 4 + 3] / 255;
    const l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    g[i] = Math.round(l * a + 255 * (1 - a));
  }
  return g;
}

export function otsu(gray: Uint8Array): number {
  const hist = new Float64Array(256);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return thr;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Long runs along one axis, stacked into bands across it. `get(a, c)` reads the
 * ink mask with a = along-axis coordinate, c = cross-axis coordinate.
 */
function findBands(
  get: (a: number, c: number) => boolean,
  alongLen: number,
  crossLen: number,
  minRun: number,
  endTol: number,
): Band[] {
  const done: Band[] = [];
  let open: Band[] = [];
  for (let c = 0; c < crossLen; c++) {
    const runs: [number, number][] = [];
    let start = -1;
    for (let a = 0; a <= alongLen; a++) {
      const ink = a < alongLen && get(a, c);
      if (ink && start < 0) start = a;
      else if (!ink && start >= 0) {
        if (a - start >= minRun) runs.push([start, a]);
        start = -1;
      }
    }
    const next: Band[] = [];
    for (const [r0, r1] of runs) {
      const i = open.findIndex((b) => Math.abs(b.a0 - r0) <= endTol && Math.abs(b.a1 - r1) <= endTol);
      if (i >= 0) {
        const b = open[i];
        open.splice(i, 1);
        b.c1 = c;
        b.ends0.push(r0);
        b.ends1.push(r1);
        // Track the running extent so a slightly ragged edge keeps stacking.
        b.a0 = r0;
        b.a1 = r1;
        next.push(b);
      } else {
        next.push({ a0: r0, a1: r1, c0: c, c1: c, ends0: [r0], ends1: [r1] });
      }
    }
    done.push(...open);
    open = next;
  }
  done.push(...open);
  for (const b of done) {
    b.a0 = median(b.ends0);
    b.a1 = median(b.ends1);
  }
  return mergeAdjacent(done);
}

/**
 * A blurred or JPEG'd wall is not one clean band: its rows end a few pixels
 * apart (603–804, 603–808, 603–802 …) and the stacking splits it into a pile of
 * thin bands, which the engine then reads as lines INSIDE the wall. Bands that
 * touch across the axis and share most of their extent are one stroke.
 */
function mergeAdjacent(bands: Band[]): Band[] {
  const byStart = new Map<number, Band[]>();
  for (const b of bands) byStart.set(b.c0, [...(byStart.get(b.c0) ?? []), b]);
  const gone = new Set<Band>();
  const sorted = [...bands].sort((p, q) => p.c0 - q.c0);
  for (const b of sorted) {
    if (gone.has(b)) continue;
    for (;;) {
      const next = (byStart.get(b.c1 + 1) ?? []).find((n) => {
        if (gone.has(n)) return false;
        const overlap = Math.min(b.a1, n.a1) - Math.max(b.a0, n.a0);
        return overlap >= 0.8 * Math.min(b.a1 - b.a0, n.a1 - n.a0) && overlap >= 0.8 * Math.max(b.a1 - b.a0, n.a1 - n.a0);
      });
      if (!next) break;
      gone.add(next);
      b.c1 = next.c1;
      b.ends0.push(...next.ends0);
      b.ends1.push(...next.ends1);
      b.a0 = median(b.ends0);
      b.a1 = median(b.ends1);
    }
  }
  return bands.filter((b) => !gone.has(b));
}

/** Full-span thin bands at a regular spacing: a grid overlay, not walls. */
function gridBands(bands: Band[], span: number, thinMax: number): Set<Band> {
  const full = bands.filter((b) => b.c1 - b.c0 + 1 <= thinMax && b.a1 - b.a0 >= 0.85 * span);
  if (full.length < 4) return new Set();
  const pos = full.map((b) => (b.c0 + b.c1) / 2).sort((x, y) => x - y);
  const gaps = pos.slice(1).map((p, i) => p - pos[i]);
  const g = median(gaps);
  const regular = gaps.filter((d) => Math.abs(d - g) <= Math.max(2, 0.05 * g)).length;
  return regular >= 0.6 * gaps.length ? new Set(full) : new Set();
}

export function extractRasterLines(img: RasterImage, options: RasterLineOptions = {}): RasterLines {
  const { width: W, height: H } = img;
  const o = {
    threshold: 'otsu' as number | 'otsu',
    minLen: Math.max(12, Math.round(0.02 * W)),
    maxThick: Math.max(20, Math.round(0.03 * Math.max(W, H))),
    thinMax: 2,
    endTol: 3,
    dashes: true,
    dashMin: 1,
    dashGap: 0,
    dropGrid: true,
    swingInk: false,
    diagonals: true,
    ...options,
  };
  if (!o.dashGap) o.dashGap = Math.max(4, Math.round(o.minLen * 0.4));
  const gray = toGray(img);
  const thr = o.threshold === 'otsu' ? otsu(gray) : o.threshold;
  const ink = new Uint8Array(W * H);
  for (let i = 0; i < ink.length; i++) ink[i] = gray[i] <= thr ? 1 : 0;

  const segments: Segment[] = [];
  const emit = (x1: number, y1: number, x2: number, y2: number) => segments.push({ x1, y1, x2, y2, layer: '' });

  const hAll = findBands((a, c) => ink[c * W + a] === 1, W, H, o.dashMin, o.endTol);
  const vAll = findBands((a, c) => ink[a * W + c] === 1, H, W, o.dashMin, o.endTol);
  const grid = new Set([...gridBands(hAll, W, o.thinMax), ...gridBands(vAll, H, o.thinMax)]);

  let hBands = 0, vBands = 0, dashCount = 0;
  const shortThin: { b: Band; horizontal: boolean }[] = [];
  const solidThin: { horizontal: boolean; c: number; a0: number; a1: number }[] = [];
  const handle = (bands: Band[], horizontal: boolean) => {
    for (const b of bands) {
      if (grid.has(b)) continue;
      const len = b.a1 - b.a0;
      const t = b.c1 - b.c0 + 1;
      if (len < o.minLen) {
        if (t <= o.thinMax && len >= o.dashMin) shortThin.push({ b, horizontal });
        continue;
      }
      // A band thicker than half its length is the cross-section of a stroke
      // running the other way (or a filled blob), not a stroke along this axis.
      if (t > o.maxThick || t * 2 > len) continue;
      horizontal ? hBands++ : vBands++;
      const put = (c: number) => (horizontal ? emit(b.a0, c, b.a1, c) : emit(c, b.a0, c, b.a1));
      if (t <= o.thinMax) {
        put((b.c0 + b.c1 + 1) / 2);
        solidThin.push({ horizontal, c: Math.round((b.c0 + b.c1 + 1) / 2), a0: b.a0, a1: b.a1 });
      }
      else {
        put(b.c0);
        put(b.c1 + 1);
      }
    }
  };
  handle(hAll, true);
  handle(vAll, false);

  const longSegs = segments.slice();
  if (o.dashes) {
    // Chains of ≥ 3 short thin runs on one line with small gaps: a dashed line.
    for (const horizontal of [true, false]) {
      const items = shortThin.filter((s) => s.horizontal === horizontal);
      const byLine = new Map<number, Band[]>();
      for (const { b } of items) {
        const key = Math.round((b.c0 + b.c1 + 1) / 2);
        byLine.set(key, [...(byLine.get(key) ?? []), b]);
      }
      for (const [c, list] of byLine) {
        list.sort((p, q) => p.a0 - q.a0);
        let run: Band[] = [];
        const flush = () => {
          if (run.length >= 3) {
            // A threshold's dashes continue a wall line: the pattern's first gap
            // sits right at the wall's end. Close that gap, so the dashed line
            // starts where the solid one stops (the engine reads that as an
            // opening in a wall that stays, i.e. a room boundary).
            const ends = solidThin.filter((s) => s.horizontal === horizontal && Math.abs(s.c - c) <= 1);
            const first = { ...run[0] }, last = { ...run[run.length - 1] };
            const before = ends.find((s) => first.a0 - s.a1 >= 0 && first.a0 - s.a1 <= o.dashGap);
            const after = ends.find((s) => s.a0 - last.a1 >= 0 && s.a0 - last.a1 <= o.dashGap);
            if (before) first.a0 = before.a1;
            if (after) last.a1 = after.a0;
            const pieces = run.length === 1 ? [first] : [first, ...run.slice(1, -1), last];
            for (const b of pieces) {
              dashCount++;
              horizontal ? emit(b.a0, c, b.a1, c) : emit(c, b.a0, c, b.a1);
            }
          }
          run = [];
        };
        // A wall line crossing the dashed line ends it: two doors side by side
        // on either side of a partition are two thresholds, not one.
        const crossers = longSegs.filter((g) =>
          horizontal
            ? g.x1 === g.x2 && Math.min(g.y1, g.y2) <= c + 2 && Math.max(g.y1, g.y2) >= c - 2
            : g.y1 === g.y2 && Math.min(g.x1, g.x2) <= c + 2 && Math.max(g.x1, g.x2) >= c - 2,
        );
        const crossed = (lo: number, hi: number) => crossers.some((g) => (horizontal ? g.x1 : g.y1) > lo - 1 && (horizontal ? g.x1 : g.y1) < hi + 1);
        for (const b of list) {
          if (run.length && (b.a0 - run[run.length - 1].a1 > o.dashGap || crossed(run[run.length - 1].a1, b.a0))) flush();
          run.push(b);
        }
        flush();
      }
    }
  }

  // Ink no long axis-aligned band explains: diagonal walls, door swings, text.
  // A dropped grid line is explained too — left uncovered, the diagonal pass
  // found it again at 0° and put the grid back in.
  const covered = new Uint8Array(W * H);
  const cover = (bands: Band[], horizontal: boolean) => {
    for (const b of bands) {
      if (!grid.has(b)) {
        if (b.a1 - b.a0 < o.minLen) continue;
        const t = b.c1 - b.c0 + 1;
        if (t > o.maxThick || t * 2 > b.a1 - b.a0) continue;
      }
      for (let c = b.c0 - 1; c <= b.c1 + 1; c++) {
        for (let a = b.a0 - 1; a <= b.a1; a++) {
          const x = horizontal ? a : c, y = horizontal ? c : a;
          if (x >= 0 && y >= 0 && x < W && y < H) covered[y * W + x] = 1;
        }
      }
    }
  };
  cover(hAll, true);
  cover(vAll, false);
  const left: number[] = [];
  for (let i = 0; i < ink.length; i++) if (ink[i] && !covered[i]) left.push(i);

  let diagonals = 0;
  const used = new Uint8Array(W * H);
  if (o.diagonals) diagonals = houghLines(left, W, H, o.minLen, used, emit);

  const arcs: ArcEnds[] = [];
  if (o.swingInk) {
    // What is left after the straight strokes: curves (door swings) and text.
    // One point per lattice cell; the engine reads arc END points as swing ink.
    const step = Math.max(2, Math.round(o.minLen / 8));
    // Swings are often drawn thin and grey (anti-aliased hairlines), lighter
    // than the wall ink: read them against a lighter threshold, away from the
    // straight strokes' anti-aliased edges.
    const faintThr = o.swingThreshold ?? Math.round(thr + (255 - thr) * 0.7);
    const near = new Uint8Array(W * H);
    for (let i = 0; i < covered.length; i++) {
      if (!covered[i] && !used[i]) continue;
      const x = i % W, y = (i - x) / W;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) near[yy * W + xx] = 1;
      }
    }
    const seen = new Set<number>();
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] > faintThr || near[i]) continue;
      const x = i % W, y = (i - x) / W;
      const cell = Math.floor(y / step) * W + Math.floor(x / step);
      if (seen.has(cell)) continue;
      seen.add(cell);
      arcs.push({ x1: x, y1: y, x2: x, y2: y });
    }
  }

  return {
    segments,
    arcs,
    width: W,
    height: H,
    info: { threshold: thr, minLen: o.minLen, hBands, vBands, dashes: dashCount, diagonals, gridDropped: grid.size, swingPieces: arcs.length },
  };
}

/**
 * Straight strokes at any angle, by repeated Hough peaks over the leftover ink.
 * Each peak's inliers (within 1 px of the line) are split where the gap along
 * the line exceeds 3 px; a piece at least minLen long and mostly solid is a
 * line. Its pixels are removed from the vote and the next peak is taken. A
 * door swing never qualifies: a chord within 1 px of a 100 px arc is ~28 px.
 */
function houghLines(
  pixels: number[],
  W: number,
  H: number,
  minLen: number,
  used: Uint8Array,
  emit: (x1: number, y1: number, x2: number, y2: number) => void,
): number {
  const NA = 180;
  const diag = Math.ceil(Math.hypot(W, H));
  const NR = 2 * diag + 1;
  const cos = new Float64Array(NA), sin = new Float64Array(NA);
  for (let a = 0; a < NA; a++) {
    cos[a] = Math.cos((a * Math.PI) / NA);
    sin[a] = Math.sin((a * Math.PI) / NA);
  }
  const acc = new Int32Array(NA * NR);
  const vote = (i: number, d: number) => {
    const x = i % W, y = (i - x) / W;
    for (let a = 0; a < NA; a++) acc[a * NR + Math.round(x * cos[a] + y * sin[a]) + diag] += d;
  };
  for (const i of pixels) vote(i, 1);
  let found = 0;
  const dead = new Uint8Array(NA * NR);
  for (let iter = 0; iter < 400; iter++) {
    let best = -1, bestV = 0;
    for (let k = 0; k < acc.length; k++) if (!dead[k] && acc[k] > bestV) { bestV = acc[k]; best = k; }
    if (bestV < minLen) break;
    const a = Math.floor(best / NR), r = (best % NR) - diag;
    const c = cos[a], s = sin[a];
    // Inliers, as position t along the line direction (-s, c).
    const inl: { t: number; i: number }[] = [];
    for (const i of pixels) {
      if (used[i]) continue;
      const x = i % W, y = (i - x) / W;
      if (Math.abs(x * c + y * s - r) <= 1) inl.push({ t: -x * s + y * c, i });
    }
    inl.sort((p, q) => p.t - q.t);
    let any = false;
    let run: typeof inl = [];
    const flush = () => {
      if (run.length) {
        const t0 = run[0].t, t1 = run[run.length - 1].t;
        const distinct = new Set(run.map((p) => Math.round(p.t))).size;
        if (t1 - t0 >= minLen && distinct >= 0.8 * (t1 - t0)) {
          // Pixel centres: +0.5 so the segment sits on the stroke.
          emit(-s * t0 + c * r + 0.5, c * t0 + s * r + 0.5, -s * t1 + c * r + 0.5, c * t1 + s * r + 0.5);
          for (const p of run) {
            used[p.i] = 1;
            vote(p.i, -1);
          }
          found++;
          any = true;
        }
      }
      run = [];
    };
    for (const p of inl) {
      if (run.length && p.t - run[run.length - 1].t > 3) flush();
      run.push(p);
    }
    flush();
    if (!any) dead[best] = 1;
  }
  return found;
}

/**
 * Place the image in the middle of a square page twice its long side before
 * handing it to the vector engine. The engine was written for PDF sheets: it
 * drops any line longer than 90 % of the page's short side as the drawing
 * frame, and folds any region spanning 70 % of the page both ways into the
 * outside as blank paper. A raster plan is usually cropped tight, so its outer
 * walls ARE that long and its rooms DO span that far. Subtract `offset` from
 * the engine's output to get back to image pixels.
 */
export function padForEngine(lines: Pick<RasterLines, 'segments' | 'arcs' | 'width' | 'height'>): {
  segments: Segment[];
  arcs: ArcEnds[];
  page: { width: number; height: number };
  offset: { x: number; y: number };
} {
  const side = 2 * Math.max(lines.width, lines.height);
  const ox = (side - lines.width) / 2, oy = (side - lines.height) / 2;
  // A line running along the image's own edge is a crop or scan border, never
  // drawing: with the outer wall it would fence off a strip of outdoors as a room.
  const E = 2;
  const onEdge = (s: Segment) =>
    (s.x1 <= E && s.x2 <= E) || (s.y1 <= E && s.y2 <= E) ||
    (s.x1 >= lines.width - 1 - E && s.x2 >= lines.width - 1 - E) ||
    (s.y1 >= lines.height - 1 - E && s.y2 >= lines.height - 1 - E);
  return {
    segments: lines.segments
      .filter((s) => !onEdge(s))
      .map((s) => ({ ...s, x1: s.x1 + ox, y1: s.y1 + oy, x2: s.x2 + ox, y2: s.y2 + oy })),
    arcs: lines.arcs.map((a) => ({ x1: a.x1 + ox, y1: a.y1 + oy, x2: a.x2 + ox, y2: a.y2 + oy })),
    page: { width: side, height: side },
    offset: { x: ox, y: oy },
  };
}
