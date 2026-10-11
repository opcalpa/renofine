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

export type FloorLaying = 'grid' | 'staggered' | 'herringbone' | 'dots';

export interface FloorPattern {
  laying: FloorLaying;
  /** Piece size across the run, mm (stave or tile width). */
  w: number;
  /** Piece size along the run, mm (stave or tile length). */
  l: number;
  /** Wood: joints fall at random and the pieces differ a little in tone. */
  wood: boolean;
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

export function drawFloorPattern(ctx: CanvasRenderingContext2D, p: FloorPattern, o: DrawFloorOptions): void {
  const R = o.radius;
  ctx.save();
  ctx.translate(o.origin.x, o.origin.y);
  ctx.rotate(o.angle);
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
      if (step === 1) drawDots(ctx, p, R, o.pxPerMm);
      break;
  }
  ctx.restore();
}

function drawGrid(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, step: number, shade?: string | null) {
  if (shade) {
    ctx.save();
    ctx.fillStyle = shade;
    ctx.fillRect(-R, -R, 2 * R, 2 * R);
    ctx.restore();
  }
  ctx.beginPath();
  for (let x = -Math.ceil(R / p.l) * p.l; x <= R; x += p.l * step) {
    ctx.moveTo(x, -R);
    ctx.lineTo(x, R);
  }
  for (let y = -Math.ceil(R / p.w) * p.w; y <= R; y += p.w * step) {
    ctx.moveTo(-R, y);
    ctx.lineTo(R, y);
  }
  ctx.stroke();
}

function drawStaggered(ctx: CanvasRenderingContext2D, p: FloorPattern, R: number, step: number, shade?: string | null) {
  const rows = Math.ceil(R / p.w);
  // Joints fall at random along each row, but never within a fifth of a piece
  // of the row before — a floor layer's rule, and no visible staircase.
  let off = 0;
  ctx.beginPath();
  for (let r = -rows; r < rows; r += step) {
    const y = r * p.w;
    ctx.moveTo(-R, y);
    ctx.lineTo(R, y);
    if (step > 1) continue;
    off = (off + 0.2 + 0.6 * hash(r, 1)) % 1;
    for (let x = -Math.ceil(R / p.l + 1) * p.l + off * p.l; x <= R; x += p.l) {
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
  const inside = (x: number, y: number) => x * x + y * y <= (R + l) * (R + l);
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
  for (let gy = -Math.ceil(R / p.w); gy * p.w <= R; gy++) {
    for (let gx = -Math.ceil(R / p.l); gx * p.l <= R; gx++) {
      const x = (gx + hash(gx, gy)) * p.l, y = (gy + hash(gy, gx)) * p.w;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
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
