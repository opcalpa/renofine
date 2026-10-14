/**
 * How a floor is laid, drawn as the real pieces: staves, planks, tiles.
 *
 * One function draws every floor — the plan (clipped to the room), the 3D
 * floor (a texture over the room) and the material swatches in the panels —
 * so fiskben looks like fiskben everywhere and the three never disagree.
 *
 * Everything is in millimetres: the caller scales the context so one unit is
 * one mm. The pattern is anchored at `origin` and turned by `angle`, by default
 * along the room's longest wall, the way a floor layer starts.
 */

import type { FloorPatternId } from './surfacePatterns';
import { insetPolygon } from '../../editor/geometry/insetPolygon';

export type FloorLaying = 'grid' | 'staggered' | 'herringbone' | 'dots';

export interface FloorPattern {
  laying: FloorLaying;
  /** Piece size across the run, mm (stave or tile width). */
  w: number;
  /** Piece size along the run, mm (stave or tile length). */
  l: number;
  /** Wood: joints fall at random and the pieces differ a little in tone. */
  wood: boolean;
  /** Extra turn from the room's longest wall, radians (diagonal = π/4, across = π/2). */
  turn?: number;
  /** Frieze (bård) along the walls, mm wide; 0 or missing = none. */
  border?: number;
}

/**
 * What the user chose about a floor, stored on the room (and in floor_spec as
 * `layout`) or on a zone. Every field is optional: what is missing comes from
 * the material's standard.
 */
export interface FloorLayout {
  laying?: 'grid' | 'staggered' | 'diagonal';
  /** Piece format, mm. */
  w?: number;
  l?: number;
  /** 0 = along the longest wall (the default), 90 = across it. */
  turn?: 0 | 90;
  /** Frieze on/off; herringbone has one unless switched off. */
  border?: boolean;
  borderMM?: number;
}

/** Standard formats on sale, by kind of floor (mm, width × length). */
export const STAVE_FORMATS: [number, number][] = [[70, 490], [90, 600], [140, 1200], [190, 1290], [220, 2200]];
export const TILE_FORMATS: [number, number][] = [[50, 50], [150, 150], [200, 200], [300, 300], [300, 600], [600, 600], [400, 800], [600, 1200]];

/**
 * The floor as drawn: the material's standard laying and format, with the
 * user's layout on top. Two defaults from the design session (Carl 2026-10-12):
 * herringbone gets a frieze, and a tile at least twice as long as it is wide
 * is laid staggered (half bond), the way it is sold to be laid.
 */
export function floorPieces(
  pattern: FloorPatternId | string | null | undefined,
  material: string | null | undefined,
  layout?: FloorLayout | null
): FloorPattern | null {
  const base = floorPatternFor(pattern, material);
  if (!base || base.laying === 'dots') return base;
  const w = layout?.w ?? base.w;
  const l = layout?.l ?? base.l;
  let laying = base.laying;
  let turn = layout?.turn === 90 ? Math.PI / 2 : 0;
  if (!base.wood) {
    const chosen = layout?.laying ?? (l >= 2 * w ? 'staggered' : 'grid');
    laying = chosen === 'staggered' ? 'staggered' : 'grid';
    if (chosen === 'diagonal') turn += Math.PI / 4;
  }
  const borderOn = layout?.border ?? laying === 'herringbone';
  const border = borderOn ? layout?.borderMM ?? (base.wood ? 2 * w : w) : 0;
  return { ...base, laying, w, l, turn, border };
}

const has = (material: string | null | undefined, re: RegExp) => !!material && re.test(material);

/**
 * The laying and the standard piece size for a floor, from the material and
 * the pattern the room already carries. Sizes are what is sold as standard.
 */
export function floorPatternFor(pattern: FloorPatternId | string | null | undefined, material: string | null | undefined): FloorPattern | null {
  switch (pattern) {
    case 'herringbone':
      return { laying: 'herringbone', w: 70, l: 490, wood: true };
    case 'plank':
      if (has(material, /laminat/i)) return { laying: 'staggered', w: 190, l: 1290, wood: true };
      if (has(material, /plank|bräd|brad|trägolv|tragolv/i)) return { laying: 'staggered', w: 220, l: 2200, wood: true };
      return { laying: 'staggered', w: 70, l: 490, wood: true };
    case 'tileGrid':
      if (has(material, /mosaik|mosaic/i)) return { laying: 'grid', w: 50, l: 50, wood: false };
      if (has(material, /kakel/i)) return { laying: 'grid', w: 150, l: 150, wood: false };
      return { laying: 'grid', w: 300, l: 600, wood: false };
    case 'largeTile':
      return { laying: 'grid', w: 400, l: 800, wood: false };
    case 'speckle':
      return { laying: 'dots', w: 90, l: 90, wood: false };
    case 'textile':
      return { laying: 'dots', w: 14, l: 14, wood: false };
    default:
      return null;
  }
}

interface Pt {
  x: number;
  y: number;
}

/** Direction of the longest edge (radians, within ±90°) and where it starts. */
export function floorRun(points: Pt[]): { angle: number; origin: Pt } {
  let best = -1, angle = 0, origin = points[0] ?? { x: 0, y: 0 };
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len <= best) continue;
    best = len;
    angle = Math.atan2(b.y - a.y, b.x - a.x);
    origin = a;
  }
  if (angle > Math.PI / 2) angle -= Math.PI;
  else if (angle <= -Math.PI / 2) angle += Math.PI;
  return { angle, origin };
}

export interface DrawFloorOptions {
  origin: Pt;
  /** Run direction, radians. */
  angle: number;
  /** Draw at least this far from the origin, mm (the farthest room corner). */
  radius: number;
  /** Screen (or texture) pixels per mm: line weight and level of detail. */
  pxPerMm: number;
  stroke: string;
  /** Line weight in pixels. */
  lineWidthPx?: number;
  /** Fill each piece in this tone, a little lighter or darker per piece. */
  shade?: string | null;
}

/** Deterministic 0..1 noise: the same floor every redraw. */
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A hex tone moved lighter or darker by `amount` (−1..1). */
function toneShift(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/** Below this many pixels a piece is drawn in coarser lines, not as noise. */
const MIN_PIECE_PX = 3;
/** A carpet's dots appear only once they are this far apart on screen. */
const MIN_DOT_PX = 6;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The part of the ±R field that lands on the canvas, in the current local
 * coordinates. Zoomed in on a plan only a few pieces show; drawing the whole
 * room's floor every frame froze the page (a carpet's dots: ~1 M arcs).
 */
function visibleBox(ctx: CanvasRenderingContext2D, R: number): Box {
  const full = { x0: -R, y0: -R, x1: R, y1: R };
  if (typeof ctx.getTransform !== 'function' || !ctx.canvas) return full;
  const inv = ctx.getTransform().inverse();
  if (!Number.isFinite(inv.a)) return full;
  const { width, height } = ctx.canvas;
  const pts = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ].map(([x, y]) => inv.transformPoint({ x, y }));
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  return {
    x0: Math.max(-R, Math.min(...xs)),
    y0: Math.max(-R, Math.min(...ys)),
    x1: Math.min(R, Math.max(...xs)),
    y1: Math.min(R, Math.max(...ys)),
  };
}

export function drawFloorPattern(ctx: CanvasRenderingContext2D, p: FloorPattern, o: DrawFloorOptions): void {
  const R = o.radius;
  ctx.save();
  ctx.translate(o.origin.x, o.origin.y);
  ctx.rotate(o.angle + (p.turn ?? 0));
  ctx.strokeStyle = o.stroke;
  ctx.fillStyle = o.stroke;
  ctx.lineWidth = (o.lineWidthPx ?? 0.75) / o.pxPerMm;
  // Pieces too small to see get every n-th line, so the floor still reads.
  const step = Math.max(1, Math.ceil(MIN_PIECE_PX / (p.w * o.pxPerMm)));
  switch (p.laying) {
    case 'grid':
      drawGrid(ctx, p, R, step, o.shade);
      break;
    case 'staggered':
      drawStaggered(ctx, p, R, step, o.shade);
      break;
    case 'herringbone':
      drawHerringbone(ctx, p, R, step, o.shade);
      break;
    case 'dots':
      if (p.w * o.pxPerMm >= MIN_DOT_PX) drawDots(ctx, p, R, o.pxPerMm);
      break;
  }
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, step: number, shade?: string | null) {
  const b = visibleBox(ctx, R);
  if (shade) {
    ctx.save();
    ctx.fillStyle = shade;
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.restore();
  }
  ctx.beginPath();
  const dx = p.l * step, dy = p.w * step;
  for (let x = Math.floor(b.x0 / dx) * dx; x <= b.x1; x += dx) {
    ctx.moveTo(x, b.y0);
    ctx.lineTo(x, b.y1);
  }
  for (let y = Math.floor(b.y0 / dy) * dy; y <= b.y1; y += dy) {
    ctx.moveTo(b.x0, y);
    ctx.lineTo(b.x1, y);
  }
  ctx.stroke();
}

function drawStaggered(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, step: number, shade?: string | null) {
  const rows = Math.ceil(R / p.w);
  // Joints fall at random along each row, but never within a fifth of a piece
  // of the row before — a floor layer's rule, and no visible staircase.
  // Every row's offset is still walked (it carries from row to row, so the
  // floor does not shift as you pan); only visible rows and pieces are drawn.
  const b = visibleBox(ctx, R);
  let off = 0;
  ctx.beginPath();
  for (let r = -rows; r < rows; r += step) {
    const y = r * p.w;
    if (step === 1) off = p.wood ? (off + 0.2 + 0.6 * hash(r, 1)) % 1 : (r & 1) * 0.5;
    if (y + p.w < b.y0 || y > b.y1) continue;
    ctx.moveTo(b.x0, y);
    ctx.lineTo(b.x1, y);
    if (step > 1) continue;
    // Tiles are laid in half bond; wood joints fall at random.
    const first = -Math.ceil(R / p.l + 1) * p.l + off * p.l;
    for (let x = first + Math.max(0, Math.floor((b.x0 - p.l - first) / p.l)) * p.l; x <= b.x1; x += p.l) {
      if (shade) {
        ctx.save();
        ctx.fillStyle = toneShift(shade, (hash(r, x) - 0.5) * 0.12);
        ctx.fillRect(x, y, p.l, p.w);
        ctx.restore();
      }
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + p.w);
    }
  }
  ctx.stroke();
}

/**
 * Classic fiskben: staves at ±45° meeting in a zigzag along the run. Built
 * axis-aligned — horizontal staves H_k = [kw, kw+l]×[−kw, −kw+w] and vertical
 * staves V_k beside them, one staircase per band, bands repeating every (l, l)
 * — then turned 45° so the zigzag runs along x.
 */
function drawHerringbone(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, step: number, shade?: string | null) {
  const { w, l } = p;
  ctx.save();
  ctx.rotate(Math.PI / 4);
  const bands = Math.ceil((R * 1.5) / l) + 1;
  const ks = Math.ceil((R * 1.5) / w) + Math.ceil(l / w);
  const b = visibleBox(ctx, R + l);
  const inside = (x: number, y: number) =>
    x * x + y * y <= (R + l) * (R + l) && x <= b.x1 && x + l + w >= b.x0 && y <= b.y1 && y + l >= b.y0;
  if (step > 1) {
    // Far out: every n-th stave's long side, so the chevrons still read.
    ctx.beginPath();
    for (let m = -bands; m <= bands; m++) {
      for (let k = -ks; k <= ks; k += step) {
        const x = k * w + m * l, y = -k * w + m * l;
        if (!inside(x, y)) continue;
        ctx.moveTo(x, y);
        ctx.lineTo(x + l, y);
        ctx.moveTo(x + l, y);
        ctx.lineTo(x + l, y + l);
      }
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.beginPath();
  for (let m = -bands; m <= bands; m++) {
    for (let k = -ks; k <= ks; k++) {
      const x = k * w + m * l, y = -k * w + m * l;
      if (!inside(x, y)) continue;
      if (shade) {
        ctx.save();
        ctx.fillStyle = toneShift(shade, (hash(m, k) - 0.5) * 0.12);
        ctx.fillRect(x, y, l, w);
        ctx.fillStyle = toneShift(shade, (hash(k, m + 0.5) - 0.5) * 0.12);
        ctx.fillRect(x + l, y, w, l);
        ctx.restore();
      }
      ctx.rect(x, y, l, w);
      ctx.rect(x + l, y, w, l);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawDots(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, pxPerMm: number) {
  const r = 0.7 / pxPerMm;
  ctx.save();
  ctx.globalAlpha *= 0.7;
  ctx.beginPath();
  const b = visibleBox(ctx, R);
  for (let gy = Math.floor(b.y0 / p.w) - 1; gy * p.w <= b.y1 + p.w; gy++) {
    for (let gx = Math.floor(b.x0 / p.l) - 1; gx * p.l <= b.x1 + p.l; gx++) {
      const x = (gx + hash(gx, gy)) * p.l, y = (gy + hash(gy, gx)) * p.w;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}

/** Where the floor meets the wall: the room outline runs on the walls' centre lines. */
const WALL_FACE_MM = 60;

const tracePath = (ctx: CanvasRenderingContext2D, pts: Pt[]) => {
  ctx.beginPath();
  pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
  ctx.closePath();
};

/**
 * A whole floor inside its outline (mm): the field in its laying, and the
 * frieze when there is one — staves running along each wall, mitred at the
 * corners, the field stopping at its inner edge. Plan and 3D both call this.
 */
export function drawFloor(
  ctx: CanvasRenderingContext2D,
  p: FloorPattern,
  outline: Pt[],
  o: Omit<DrawFloorOptions, 'origin' | 'angle' | 'radius'>
): void {
  const run = floorRun(outline);
  const radius = reach(run.origin, outline);
  const face = p.border ? insetPolygon(outline, WALL_FACE_MM) : outline;
  const inner = p.border ? insetPolygon(face, p.border) : outline;
  const framed = p.border && inner !== face && face !== outline;
  ctx.save();
  tracePath(ctx, framed ? inner : outline);
  ctx.clip();
  drawFloorPattern(ctx, p, { ...o, origin: run.origin, angle: run.angle, radius });
  ctx.restore();
  if (!framed) return;
  const lw = (o.lineWidthPx ?? 0.75) / o.pxPerMm;
  const rows = Math.max(1, Math.round(p.border! / p.w));
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    // The band along this wall: from the outline (under the wall) to the inner edge.
    const quad = [outline[i], outline[j], inner[j], inner[i]];
    const ax = face[j].x - face[i].x, ay = face[j].y - face[i].y;
    const len = Math.hypot(ax, ay);
    if (len < 1) continue;
    const ux = ax / len, uy = ay / len;
    const nx = inner[i].x - face[i].x, ny = inner[i].y - face[i].y;
    const nlen = Math.hypot(nx, ny) || 1;
    const vx = -uy * Math.sign(ux * ny - uy * nx || 1), vy = ux * Math.sign(ux * ny - uy * nx || 1);
    ctx.save();
    tracePath(ctx, quad);
    ctx.clip();
    if (o.shade) {
      ctx.fillStyle = o.shade;
      ctx.fill();
    }
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    const ext = nlen * 2 + p.l;
    for (let r = 0; r <= rows; r++) {
      const d = (r * p.border!) / rows;
      const sx = face[i].x + vx * d, sy = face[i].y + vy * d;
      ctx.moveTo(sx - ux * ext, sy - uy * ext);
      ctx.lineTo(sx + ux * (len + ext), sy + uy * (len + ext));
      if (r === rows) continue;
      // Joints along the row, offset row to row.
      for (let s0 = ((r % 2) * p.l) / 2; s0 < len; s0 += p.l) {
        const jx = face[i].x + ux * s0 + vx * d, jy = face[i].y + uy * s0 + vy * d;
        ctx.moveTo(jx, jy);
        ctx.lineTo(jx + vx * (p.border! / rows), jy + vy * (p.border! / rows));
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  // The mitres and the field's edge read as one frame.
  ctx.save();
  ctx.strokeStyle = o.stroke;
  ctx.lineWidth = lw * 1.4;
  ctx.beginPath();
  for (let i = 0; i < outline.length; i++) {
    ctx.moveTo(face[i].x, face[i].y);
    ctx.lineTo(inner[i].x, inner[i].y);
  }
  ctx.stroke();
  tracePath(ctx, inner);
  ctx.stroke();
  ctx.restore();
}

/** The farthest distance from `origin` to any of `points`. */
export function reach(origin: Pt, points: Pt[]): number {
  return points.reduce((m, q) => Math.max(m, Math.hypot(q.x - origin.x, q.y - origin.y)), 0);
}

export const PATTERN_STROKE = 'rgba(31, 41, 55, 0.22)';

const swatchCache = new Map<string, string>();

/**
 * A small picture of the floor in its tone — the material swatches and the
 * legend. Shows a piece of floor large enough to see the laying.
 */
export function floorSwatchUrl(p: FloorPattern, tint: string | null, sizePx = 40): string {
  const key = `${p.laying}:${p.w}:${p.l}:${tint}:${sizePx}`;
  const cached = swatchCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const spanMm = p.laying === 'herringbone' ? p.l * 1.4 : p.laying === 'dots' ? p.l * 6 : Math.max(p.l * 1.6, p.w * 4);
  const scale = sizePx / spanMm;
  ctx.scale(scale, scale);
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, spanMm, spanMm);
  }
  drawFloorPattern(ctx, p, {
    origin: { x: 0, y: 0 },
    angle: 0,
    radius: spanMm * 1.5,
    pxPerMm: scale,
    stroke: PATTERN_STROKE,
    lineWidthPx: 0.8,
    shade: p.wood && tint?.startsWith('#') ? tint : null,
  });
  const url = canvas.toDataURL();
  swatchCache.set(key, url);
  return url;
}
