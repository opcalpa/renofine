/**
 * What a slab's top looks like: marble veined, stone speckled, wood grained,
 * laminate and steel plain. Few, quiet looks that say the material without
 * imitating a photograph (Carl 2026-10-13: motivated, never overworked).
 *
 * Like floorPattern, one function draws every slab — the plan (behind
 * "Ytmönster"), the 3D top and the swatches — in millimetres on a context the
 * caller has scaled. Seeded, so a slab looks the same every time it is drawn.
 */

export type SlabLook = 'plain' | 'veined' | 'speckled' | 'grain';

export function slabLookOf(material: string | null | undefined): SlabLook {
  if (material === 'marble') return 'veined';
  if (material === 'stone') return 'speckled';
  if (material === 'wood' || material === 'plywood') return 'grain';
  return 'plain';
}

/** Small, fast, seeded: the same slab gets the same veins. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface DrawSlabOptions {
  /** Screen pixels per mm: lines and dots keep their size on screen. */
  pxPerMm: number;
  seed: number;
}

const INK = 'rgba(55, 60, 66, ';

/** Draws the look over a w × l slab whose top-left is at (0, 0); `l` runs along the slab. */
export function drawSlabPattern(ctx: CanvasRenderingContext2D, look: SlabLook, l: number, w: number, o: DrawSlabOptions): void {
  if (look === 'plain') return;
  const rand = rng(o.seed);
  const px = 1 / o.pxPerMm;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, l, w);
  ctx.clip();
  if (look === 'veined') drawVeins(ctx, l, w, px, rand);
  if (look === 'speckled') drawSpeckles(ctx, l, w, px, rand);
  if (look === 'grain') drawGrain(ctx, l, w, px, rand);
  ctx.restore();
}

/** A few long veins at a shallow angle, each with a fainter branch: marble at a glance. */
function drawVeins(ctx: CanvasRenderingContext2D, l: number, w: number, px: number, rand: () => number) {
  const count = Math.max(2, Math.round(l / 700));
  const vein = (x0: number, y0: number, len: number, angle: number, alpha: number, width: number) => {
    ctx.strokeStyle = `${INK}${alpha})`;
    ctx.lineWidth = width * px;
    ctx.beginPath();
    let x = x0, y = y0, a = angle;
    ctx.moveTo(x, y);
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.5;
      const nx = x + Math.cos(a) * (len / steps), ny = y + Math.sin(a) * (len / steps);
      ctx.quadraticCurveTo(x + (nx - x) / 2 + (rand() - 0.5) * 20, y + (ny - y) / 2 + (rand() - 0.5) * 20, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
    return { x, y, a };
  };
  for (let i = 0; i < count; i++) {
    const x0 = (i / count) * l + rand() * (l / count) - l * 0.15;
    const angle = 0.25 + rand() * 0.5;
    const end = vein(x0, -20, Math.hypot(l, w) * (0.5 + rand() * 0.4), angle, 0.42, 1);
    vein(end.x - (end.x - x0) * (0.3 + rand() * 0.3), end.y * (0.4 + rand() * 0.3), w * (1 + rand()), angle - 0.6, 0.24, 0.75);
  }
}

/** Fine, uneven dots in two tones: granite, terrazzo, composite. */
function drawSpeckles(ctx: CanvasRenderingContext2D, l: number, w: number, px: number, rand: () => number) {
  const spacing = Math.max(12, 2.2 * px);
  const n = Math.min(6000, Math.round((l * w) / (spacing * spacing)));
  for (const alpha of [0.32, 0.16]) {
    ctx.fillStyle = `${INK}${alpha})`;
    ctx.beginPath();
    for (let i = 0; i < n / 2; i++) {
      const x = rand() * l, y = rand() * w;
      const r = Math.max(0.5 * px, 1 + rand() * 2.5);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/** Long lines along the slab, a little wavy, unevenly spaced: wood. */
function drawGrain(ctx: CanvasRenderingContext2D, l: number, w: number, px: number, rand: () => number) {
  ctx.strokeStyle = `${INK}0.2)`;
  ctx.lineWidth = 0.7 * px;
  ctx.beginPath();
  for (let y = rand() * 18; y < w; y += 10 + rand() * 22) {
    const amp = 2 + rand() * 6, freq = 300 + rand() * 500, phase = rand() * Math.PI * 2;
    ctx.moveTo(0, y);
    for (let x = 0; x <= l; x += 40) ctx.lineTo(x, y + Math.sin(x / freq + phase) * amp);
  }
  ctx.stroke();
}

const swatchCache = new Map<string, string>();

/** A small picture of the material in its colour — panel rows and chips. */
export function slabSwatchUrl(material: string | null | undefined, tint: string | null, sizePx = 40): string {
  const look = slabLookOf(material);
  const key = `${look}:${tint}:${sizePx}`;
  const cached = swatchCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const span = 400;
  const scale = sizePx / span;
  ctx.scale(scale, scale);
  ctx.fillStyle = tint ?? '#f1f0eb';
  ctx.fillRect(0, 0, span, span);
  drawSlabPattern(ctx, look, span, span, { pxPerMm: scale, seed: seedOf(look) });
  const url = canvas.toDataURL();
  swatchCache.set(key, url);
  return url;
}
