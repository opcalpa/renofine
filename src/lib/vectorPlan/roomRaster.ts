/**
 * The room raster: the drawing's walls and lines filled into a grid of cells,
 * the outside flooded in, and every enclosed pocket labelled and traced. Moved
 * out of rooms.ts (which hit the 1000-line ceiling) so the balcony finder can
 * run its second pass on the same grid.
 */
import type { Point } from './rooms.ts';

export const THIN = 1;
export const WALL = 2;
/** The outside cannot get in through a gap narrower than this (see outsideMask). */
export const OUTSIDE_SEAL_MM = 1000;

/** A line as a thin quad, so it rasterizes with the same fill as a wall. */
export function lineQuad(ax: number, ay: number, bx: number, by: number, width: number): Point[] {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = (-(by - ay) / len) * (width / 2), ny = ((bx - ax) / len) * (width / 2);
  return [
    { x: ax + nx, y: ay + ny },
    { x: bx + nx, y: by + ny },
    { x: bx - nx, y: by - ny },
    { x: ax - nx, y: ay - ny },
  ];
}

export class Grid {
  readonly w: number;
  readonly h: number;
  readonly cells: Uint8Array;
  readonly cell: number;
  constructor(widthMm: number, heightMm: number, cell: number) {
    this.cell = cell;
    this.w = Math.ceil(widthMm / cell) + 2;
    this.h = Math.ceil(heightMm / cell) + 2;
    this.cells = new Uint8Array(this.w * this.h);
  }
  /**
   * Fill a convex polygon (quads here), conservatively: any cell it touches.
   * WALL outranks THIN, so a wall is never downgraded by a line drawn over it.
   */
  fillConvex(poly: Point[], value: number = WALL) {
    const c = this.cell;
    const xs = poly.map((p) => p.x / c), ys = poly.map((p) => p.y / c);
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let gy = y0; gy <= y1; gy++) {
      // Intersect the polygon with the band [gy, gy+1] by sampling edges.
      let minX = Infinity, maxX = -Infinity;
      const band0 = gy, band1 = gy + 1;
      for (let k = 0; k < poly.length; k++) {
        const ax = xs[k], ay = ys[k], bx = xs[(k + 1) % poly.length], by = ys[(k + 1) % poly.length];
        const lo = Math.max(band0, Math.min(ay, by)), hi = Math.min(band1, Math.max(ay, by));
        if (lo > hi) continue;
        if (ay === by) {
          minX = Math.min(minX, ax, bx);
          maxX = Math.max(maxX, ax, bx);
        } else {
          for (const yy of [lo, hi]) {
            const x = ax + ((yy - ay) / (by - ay)) * (bx - ax);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
          }
        }
      }
      if (minX > maxX) continue;
      const x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(this.w - 1, Math.floor(maxX));
      for (let gx = x0; gx <= x1; gx++) {
        const i = gy * this.w + gx;
        if (this.cells[i] < value) this.cells[i] = value;
      }
    }
  }
}

/** Square max-filter of a 0/1 mask, radius r cells (separable, O(n·r)). */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(mask.length), out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    let last = -Infinity;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) last = x;
      else tmp[y * w + x] = x - last <= r ? 1 : 0;
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (mask[i]) { tmp[i] = 1; last = x; } else if (last - x <= r) tmp[i] = 1;
    }
  }
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) if (tmp[y * w + x]) last = y;
      else out[y * w + x] = y - last <= r ? 1 : 0;
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      const i = y * w + x;
      if (tmp[i]) { out[i] = 1; last = y; } else if (last - y <= r) out[i] = 1;
    }
  }
  return out;
}

/**
 * Where the outside is, judged as if every gap narrower than 2·r were shut.
 *
 * Drawings are never watertight: two lines stop a hand-width apart at a bay,
 * an entrance is drawn without a swing. Flooding the outside in through such a
 * gap would swallow the whole flat. So the outside is flooded on a copy whose
 * walls are fattened by r — it cannot squeeze through anything narrower than a
 * generous door — and then grown back by r to reach the real wall faces. Rooms
 * are never flooded this way, only the outside, so a narrow WC is unaffected.
 */
export function outsideMask(g: Grid, r: number): Uint8Array {
  const solid = new Uint8Array(g.cells.length);
  for (let i = 0; i < solid.length; i++) solid[i] = g.cells[i] ? 1 : 0;
  const fat = dilate(solid, g.w, g.h, r);
  const reached = new Uint8Array(solid.length);
  const stack: number[] = [];
  for (let x = 0; x < g.w; x++) for (const y of [0, g.h - 1]) stack.push(y * g.w + x);
  for (let y = 0; y < g.h; y++) for (const x of [0, g.w - 1]) stack.push(y * g.w + x);
  while (stack.length) {
    const i = stack.pop() as number;
    if (reached[i] || fat[i]) continue;
    reached[i] = 1;
    const x = i % g.w, y = (i - x) / g.w;
    if (x > 0) stack.push(i - 1);
    if (x < g.w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - g.w);
    if (y < g.h - 1) stack.push(i + g.w);
  }
  const grown = dilate(reached, g.w, g.h, r);
  for (let i = 0; i < grown.length; i++) if (solid[i]) grown[i] = 0;
  return grown;
}

/** Label 4-connected free regions; region 1 is the outside (see outsideMask). */
export function labelRegions(g: Grid, outside: Uint8Array): { labels: Int32Array; sizes: number[] } {
  const labels = new Int32Array(g.w * g.h);
  const sizes: number[] = [0, 0];
  const stack: number[] = [];
  for (let i = 0; i < labels.length; i++) if (outside[i]) { labels[i] = 1; sizes[1]++; }
  let next = 2;
  const flood = (start: number, id: number) => {
    let size = 0;
    stack.push(start);
    labels[start] = id;
    while (stack.length) {
      const i = stack.pop() as number;
      size++;
      const x = i % g.w, y = (i - x) / g.w;
      const nb = [x > 0 ? i - 1 : -1, x < g.w - 1 ? i + 1 : -1, y > 0 ? i - g.w : -1, y < g.h - 1 ? i + g.w : -1];
      for (const n of nb) {
        if (n < 0 || labels[n] || g.cells[n]) continue;
        labels[n] = id;
        stack.push(n);
      }
    }
    return size;
  };
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] || g.cells[i]) continue;
    sizes.push(flood(i, next++));
  }
  // The paper inside a drawing frame is outside too: anything spanning most of
  // the sheet both ways is the sheet, not a room. Fold it into label 1.
  const minX = new Int32Array(next).fill(g.w), maxX = new Int32Array(next).fill(-1);
  const minY = new Int32Array(next).fill(g.h), maxY = new Int32Array(next).fill(-1);
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    if (!l) continue;
    const x = i % g.w, y = (i - x) / g.w;
    if (x < minX[l]) minX[l] = x;
    if (x > maxX[l]) maxX[l] = x;
    if (y < minY[l]) minY[l] = y;
    if (y > maxY[l]) maxY[l] = y;
  }
  const paper = new Set<number>();
  for (let l = 2; l < next; l++) {
    if (maxX[l] - minX[l] > g.w * 0.7 && maxY[l] - minY[l] > g.h * 0.7) paper.add(l);
  }
  if (paper.size) {
    for (let i = 0; i < labels.length; i++) {
      if (paper.has(labels[i])) {
        sizes[1] += 1;
        sizes[labels[i]] -= 1;
        labels[i] = 1;
      }
    }
  }
  return { labels, sizes };
}

/** Outline of one labeled region as a rectilinear polygon in grid units. */
export function traceOutline(labels: Int32Array, w: number, h: number, id: number): Point[] {
  // Collect directed boundary edges with the region on the right, then chain them.
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && labels[y * w + x] === id;
  const next = new Map<string, Point>();
  const key = (x: number, y: number) => `${x},${y}`;
  let start: Point | null = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) next.set(key(x, y), { x: x + 1, y });
      if (!inside(x + 1, y)) next.set(key(x + 1, y), { x: x + 1, y: y + 1 });
      if (!inside(x, y + 1)) next.set(key(x + 1, y + 1), { x, y: y + 1 });
      if (!inside(x - 1, y)) next.set(key(x, y + 1), { x, y });
      if (!start && !inside(x, y - 1)) start = { x, y };
    }
  }
  if (!start) return [];
  // Follow from the top-left corner; this is the outer ring (holes are pillars
  // or shafts inside a room and are not part of its floor outline).
  const pts: Point[] = [start];
  let cur = next.get(key(start.x, start.y));
  let guard = next.size + 1;
  while (cur && (cur.x !== start.x || cur.y !== start.y) && guard-- > 0) {
    pts.push(cur);
    cur = next.get(key(cur.x, cur.y));
  }
  // Drop collinear vertices.
  return pts.filter((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  });
}

/**
 * Cut off strips of a region narrower than 2k + 1 cells (a morphological
 * opening with a square, which keeps rectangles and corners whole). A facade
 * whose outer band is drawn with glazing lines leaves an 85 mm strip of
 * "floor" inside the wall, joined to the room at the wall's end; traced as
 * part of the room it got a wall of its own, standing across the balcony door
 * (rev E, 2026-10-15). No floor is that narrow.
 *
 * Changes nothing when the cut would split the region or take more than
 * MAX_CUT of it: then the strip is not a sliver but part of the room's shape.
 */
export function openRegion(labels: Int32Array, w: number, h: number, id: number, k: number): void {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, total = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (labels[y * w + x] !== id) continue;
    total++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (!total) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const orig = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) orig[y * bw + x] = labels[(y + y0) * w + x + x0] === id ? 1 : 0;
  // Separable square: along x, then along y. `all` = erode (every cell set), else dilate.
  const pass = (src: Uint8Array, all: boolean, horizontal: boolean) => {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let v = all ? 1 : 0;
      for (let d = -k; d <= k; d++) {
        const xx = horizontal ? x + d : x, yy = horizontal ? y : y + d;
        const s = xx >= 0 && yy >= 0 && xx < bw && yy < bh ? src[yy * bw + xx] : 0;
        if (all ? !s : s) { v = all ? 0 : 1; break; }
      }
      out[y * bw + x] = v;
    }
    return out;
  };
  const eroded = pass(pass(orig, true, true), true, false);
  const opened = pass(pass(eroded, false, true), false, false);
  let kept = 0, seed = -1;
  for (let i = 0; i < opened.length; i++) if ((opened[i] &= orig[i])) { kept++; if (seed < 0) seed = i; }
  if (!kept || total - kept > total * MAX_CUT || total === kept) return;
  // One piece, or leave it: a strip that held two parts together is the room's.
  const seen = new Uint8Array(opened.length);
  const stack = [seed];
  seen[seed] = 1;
  let reached = 0;
  while (stack.length) {
    const i = stack.pop()!;
    reached++;
    const x = i % bw, y = (i / bw) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < bw - 1 ? i + 1 : -1, y > 0 ? i - bw : -1, y < bh - 1 ? i + bw : -1]) {
      if (j >= 0 && opened[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  if (reached !== kept) return;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (orig[y * bw + x] && !opened[y * bw + x]) labels[(y + y0) * w + x + x0] = 0;
  }
}

const MAX_CUT = 0.05;
