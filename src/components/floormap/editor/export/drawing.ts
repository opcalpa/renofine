/**
 * The drawing's vocabulary for sheets and their export (BACKLOG room-sheet,
 * sheet-export-with-title-block): paths and text, nothing else. A view (a
 * plan, a wall view, the ceiling) is built ONCE as these items from the same
 * geometry the planner draws, and two renderers read them: SVG on screen
 * (`SheetSvg.tsx`) and jsPDF lines in the export (`sheetPdf.ts`). So the PDF
 * is the sheet you looked at, as vectors, never a screenshot.
 *
 * Coordinates are millimetres. A view is built in the plan's own millimetres
 * (model mm); the sheet places it on paper with `placeItems` at its scale.
 * Line widths, dashes and text sizes are always PAPER millimetres: a hairline
 * is 0.13 mm at 1:20 and at 1:50, the way an architect's pens work.
 *
 * Pure: no React, no store.
 */

export type Seg = ['M', number, number] | ['L', number, number] | ['C', number, number, number, number, number, number] | ['Z'];

/** The pens: widths in paper mm. */
export const PEN = {
  /** Cut walls, the view's frame. */
  heavy: 0.35,
  /** Objects' outlines, openings. */
  outline: 0.25,
  /** Detail inside objects, dimension lines, the sheet's furniture. */
  hair: 0.13,
  /** Hidden lines (under the worktop, above the cut plane), dashed. */
  hidden: 0.18,
} as const;

export const INK = {
  ink: '#1f2328',
  hidden: '#6b7280',
  /** Cut masonry: the walls' fill, as in the planner. */
  cut: '#4b5563',
  /** Fixed furnishing's faint tone. */
  tone: '#f1f0eb',
  paper: '#ffffff',
  faint: '#9a9ea3',
} as const;

/** Dash pattern for hidden lines, paper mm. */
export const HIDDEN_DASH = [1.2, 0.8];

export interface DPath {
  k: 'path';
  segs: Seg[];
  /** Stroke colour; missing = no stroke. */
  stroke?: string;
  /** Paper mm. */
  width?: number;
  /** Paper mm. */
  dash?: number[];
  fill?: string;
}

export interface DText {
  k: 'text';
  x: number;
  y: number;
  text: string;
  /** Cap height in paper mm (font size ≈ size / 0.7). */
  size: number;
  anchor?: 'start' | 'middle' | 'end';
  /** Degrees, clockwise on paper (SVG's sense). */
  rotate?: number;
  color?: string;
  bold?: boolean;
}

/** Items drawn only inside a rectangle: a room's plan cut out of the whole. */
export interface DClip {
  k: 'clip';
  x: number;
  y: number;
  w: number;
  h: number;
  items: DItem[];
}

export type DItem = DPath | DText | DClip;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Pt = { x: number; y: number };

// ── Building paths ─────────────────────────────────────────────────────────

export const polySegs = (pts: Pt[], closed = true): Seg[] => {
  if (!pts.length) return [];
  const out: Seg[] = [['M', pts[0].x, pts[0].y], ...pts.slice(1).map((p): Seg => ['L', p.x, p.y])];
  if (closed) out.push(['Z']);
  return out;
};

export const lineSegs = (x1: number, y1: number, x2: number, y2: number): Seg[] => [['M', x1, y1], ['L', x2, y2]];

export const rectSegs = (x: number, y: number, w: number, h: number): Seg[] =>
  polySegs([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]);

/**
 * An elliptical arc as cubic Béziers (≤ 90° each), from angle a0 to a1 in
 * radians (screen sense: y down, positive = clockwise). Starts with a line to
 * the arc's first point when `join`, else a move.
 */
export function arcSegs(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, join = false): Seg[] {
  const out: Seg[] = [];
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
  const step = (a1 - a0) / n;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (a: number) => ({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  const p0 = at(a0);
  out.push([join ? 'L' : 'M', p0.x, p0.y]);
  for (let i = 0; i < n; i++) {
    const s = a0 + step * i, e = s + step;
    const ps = at(s), pe = at(e);
    out.push([
      'C',
      ps.x - k * rx * Math.sin(s), ps.y + k * ry * Math.cos(s),
      pe.x + k * rx * Math.sin(e), pe.y - k * ry * Math.cos(e),
      pe.x, pe.y,
    ]);
  }
  return out;
}

export const circleSegs = (cx: number, cy: number, r: number): Seg[] => [...arcSegs(cx, cy, r, r, 0, Math.PI * 2), ['Z']];

export const path = (segs: Seg[], style: Omit<DPath, 'k' | 'segs'>): DPath => ({ k: 'path', segs, ...style });

/** A stroked line in a pen. */
export const stroke = (segs: Seg[], pen: keyof typeof PEN = 'outline', extra: Partial<DPath> = {}): DPath =>
  path(segs, { stroke: INK.ink, width: PEN[pen], ...extra });

export const hidden = (segs: Seg[], extra: Partial<DPath> = {}): DPath =>
  path(segs, { stroke: INK.hidden, width: PEN.hidden, dash: HIDDEN_DASH, ...extra });

export const text = (x: number, y: number, s: string, size: number, extra: Partial<DText> = {}): DText => ({ k: 'text', x, y, text: s, size, ...extra });

// ── Transforms ─────────────────────────────────────────────────────────────

/** x' = a·x + c·y + e, y' = b·x + d·y + f (SVG's matrix). */
export type Affine = [number, number, number, number, number, number];

export const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];

export const apply = (m: Affine, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** m then n: n(m(p)). */
export const compose = (m: Affine, n: Affine): Affine => [
  n[0] * m[0] + n[2] * m[1],
  n[1] * m[0] + n[3] * m[1],
  n[0] * m[2] + n[2] * m[3],
  n[1] * m[2] + n[3] * m[3],
  n[0] * m[4] + n[2] * m[5] + n[4],
  n[1] * m[4] + n[3] * m[5] + n[5],
];

export const translate = (x: number, y: number): Affine => [1, 0, 0, 1, x, y];
export const scaleBy = (s: number, sy = s): Affine => [s, 0, 0, sy, 0, 0];
export const rotateDeg = (deg: number): Affine => {
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
};

export function transformSegs(segs: Seg[], m: Affine): Seg[] {
  return segs.map((s): Seg => {
    switch (s[0]) {
      case 'M':
      case 'L': {
        const [x, y] = apply(m, s[1], s[2]);
        return [s[0], x, y];
      }
      case 'C': {
        const [x1, y1] = apply(m, s[1], s[2]);
        const [x2, y2] = apply(m, s[3], s[4]);
        const [x, y] = apply(m, s[5], s[6]);
        return ['C', x1, y1, x2, y2, x, y];
      }
      default:
        return s;
    }
  });
}

/**
 * Items moved by a transform. Text keeps its paper size and stays upright
 * (or along its own turn); a clip box follows as its bounding box, which is
 * exact for the translations and scalings a sheet uses.
 */
export function transformItems(items: DItem[], m: Affine): DItem[] {
  return items.map((it): DItem => {
    if (it.k === 'path') return { ...it, segs: transformSegs(it.segs, m) };
    if (it.k === 'text') {
      const [x, y] = apply(m, it.x, it.y);
      return { ...it, x, y };
    }
    const [x0, y0] = apply(m, it.x, it.y);
    const [x1, y1] = apply(m, it.x + it.w, it.y + it.h);
    return { ...it, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), items: transformItems(it.items, m) };
  });
}

/** A view in model mm placed on paper: its point (mx, my) lands at (px, py), 1 : `scale`. */
export const placeOnPaper = (mx: number, my: number, px: number, py: number, scale: number): Affine => [1 / scale, 0, 0, 1 / scale, px - mx / scale, py - my / scale];

// ── Bounds ────────────────────────────────────────────────────────────────

export function segsBounds(segs: Seg[]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  };
  for (const s of segs) {
    if (s[0] === 'M' || s[0] === 'L') take(s[1], s[2]);
    else if (s[0] === 'C') { take(s[1], s[2]); take(s[3], s[4]); take(s[5], s[6]); }
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export const unionBox = (a: Box | null, b: Box | null): Box | null => {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** A text's width on paper, mm: Helvetica averages a little over half its size per letter. */
export const textWidth = (t: DText) => t.text.length * (t.size / 0.72) * 0.52;

/** A text's box in the units it is placed in (`scale` model mm per paper mm). */
export function textBox(t: DText, scale = 1): Box {
  const w = textWidth(t) * scale, h = (t.size / 0.72) * scale;
  const vertical = Math.abs(Math.abs((t.rotate ?? 0) % 180) - 90) < 1;
  if (vertical) return { x: t.x - h / 2, y: t.anchor === 'middle' ? t.y - w / 2 : t.y - w, w: h, h: w };
  const x0 = t.anchor === 'middle' ? t.x - w / 2 : t.anchor === 'end' ? t.x - w : t.x;
  return { x: x0, y: t.y - h / 2, w, h };
}

/**
 * The items' extent. Text counts when `scale` is given (model mm per paper
 * mm): it is sized on paper, so its extent in the model depends on the scale.
 */
export function itemsBounds(items: DItem[], scale?: number): Box | null {
  let box: Box | null = null;
  for (const it of items) {
    if (it.k === 'path') box = unionBox(box, segsBounds(it.segs));
    else if (it.k === 'clip') box = unionBox(box, { x: it.x, y: it.y, w: it.w, h: it.h });
    else if (scale) box = unionBox(box, textBox(it, scale));
  }
  return box;
}

// ── Canvas recorder ──────────────────────────────────────────────────────

/**
 * Records canvas path calls (moveTo, lineTo, arc, rect …) as segments, so a
 * symbol traced for the planner's canvas (`traceSymbol`) is drawn on the
 * sheet by the very same code.
 */
export class PathRecorder {
  segs: Seg[] = [];
  private cur: Pt | null = null;
  private start: Pt | null = null;
  constructor(private m: Affine = IDENTITY) {}
  private push(s: Seg) {
    this.segs.push(...transformSegs([s], this.m));
  }
  beginPath() {}
  moveTo(x: number, y: number) {
    this.push(['M', x, y]);
    this.cur = { x, y };
    this.start = { x, y };
  }
  lineTo(x: number, y: number) {
    if (!this.cur) return this.moveTo(x, y);
    this.push(['L', x, y]);
    this.cur = { x, y };
  }
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    if (!this.cur) this.moveTo(x1, y1);
    this.push(['C', x1, y1, x2, y2, x, y]);
    this.cur = { x, y };
  }
  closePath() {
    this.push(['Z']);
    this.cur = this.start;
  }
  rect(x: number, y: number, w: number, h: number) {
    for (const s of rectSegs(x, y, w, h)) this.push(s);
    this.cur = { x, y };
    this.start = { x, y };
  }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, ccw = false) {
    let end = a1;
    if (!ccw && end < a0) end += Math.PI * 2 * Math.ceil((a0 - end) / (Math.PI * 2));
    if (ccw && end > a0) end -= Math.PI * 2 * Math.ceil((end - a0) / (Math.PI * 2));
    if (Math.abs(a1 - a0) >= Math.PI * 2) end = a0 + (ccw ? -1 : 1) * Math.PI * 2;
    const segs = arcSegs(cx, cy, r, r, a0, end, !!this.cur);
    for (const s of segs) this.push(s);
    this.cur = { x: cx + r * Math.cos(end), y: cy + r * Math.sin(end) };
    if (!this.start) this.start = this.cur;
  }
  // Style calls the tracers may make: ignored, the sheet sets its own pens.
  save() {}
  restore() {}
  setLineDash() {}
  stroke() {}
  fill() {}
}

// ── SVG path data → segments ─────────────────────────────────────────────

/**
 * An SVG path's `d` as segments (M L H V C S Q T A Z, absolute and relative):
 * the catalog's older static symbols, drawn on the sheet as they are on the
 * plan. Quadratics become cubics, arcs become Béziers.
 */
export function svgPathSegs(d: string): Seg[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: Seg[] = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  let lastC: Pt | null = null, lastQ: Pt | null = null;
  const num = () => Number(tokens[i++]);
  const isNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') {
      out.push(['Z']);
      x = sx; y = sy;
      lastC = lastQ = null;
      continue;
    }
    if (!isNum()) break;
    switch (C) {
      case 'M': {
        x = ox + num(); y = oy + num();
        out.push(['M', x, y]);
        sx = x; sy = y;
        cmd = rel ? 'l' : 'L';
        lastC = lastQ = null;
        break;
      }
      case 'L':
        x = ox + num(); y = oy + num();
        out.push(['L', x, y]);
        lastC = lastQ = null;
        break;
      case 'H':
        x = (rel ? x : 0) + num();
        out.push(['L', x, y]);
        lastC = lastQ = null;
        break;
      case 'V':
        y = (rel ? y : 0) + num();
        out.push(['L', x, y]);
        lastC = lastQ = null;
        break;
      case 'C': {
        const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num();
        x = ox + num(); y = oy + num();
        out.push(['C', x1, y1, x2, y2, x, y]);
        lastC = { x: x2, y: y2 }; lastQ = null;
        break;
      }
      case 'S': {
        const x1 = lastC ? 2 * x - lastC.x : x, y1 = lastC ? 2 * y - lastC.y : y;
        const x2 = ox + num(), y2 = oy + num();
        x = ox + num(); y = oy + num();
        out.push(['C', x1, y1, x2, y2, x, y]);
        lastC = { x: x2, y: y2 }; lastQ = null;
        break;
      }
      case 'Q':
      case 'T': {
        const q = C === 'Q' ? { x: ox + num(), y: oy + num() } : lastQ ? { x: 2 * x - lastQ.x, y: 2 * y - lastQ.y } : { x, y };
        const ex = ox + num(), ey = oy + num();
        out.push(['C', x + (2 / 3) * (q.x - x), y + (2 / 3) * (q.y - y), ex + (2 / 3) * (q.x - ex), ey + (2 / 3) * (q.y - ey), ex, ey]);
        x = ex; y = ey;
        lastQ = q; lastC = null;
        break;
      }
      case 'A': {
        const rx = Math.abs(num()), ry = Math.abs(num()), rot = num(), large = num(), sweep = num();
        const ex = ox + num(), ey = oy + num();
        out.push(...svgArc(x, y, rx, ry, rot, !!large, !!sweep, ex, ey));
        x = ex; y = ey;
        lastC = lastQ = null;
        break;
      }
      default:
        i++;
    }
  }
  return out;
}

/** SVG's endpoint arc → Béziers (the W3C implementation notes, F.6.5). */
function svgArc(x1: number, y1: number, rx: number, ry: number, rotDeg: number, large: boolean, sweep: boolean, x2: number, y2: number): Seg[] {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [['L', x2, y2]];
  const phi = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const a0 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let da = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && da > 0) da -= Math.PI * 2;
  if (sweep && da < 0) da += Math.PI * 2;
  // Build on an axis-aligned ellipse at the origin, then rotate and move it.
  const local = arcSegs(0, 0, rx, ry, a0, a0 + da, true).slice(1);
  return transformSegs(local, [cos, sin, -sin, cos, cx, cy]);
}
