/**
 * "Rätta till mot bilden" (beslut 12 dec § 2, steg C): where a wall's band of ink lies across the wall, so a wall
 * moved a little off the picture can be put back on it. Pure geometry on the picture's pixels, no model.
 *
 * Across the wall, at each offset, the share of points along it that are ink; the run of offsets with ink on most of
 * them is the drawn wall. The run nearest the wall's line, as wide as a wall, is its place; none: the wall stays.
 */
import type { InkBandProbe } from '../vectorPlan/rooms';
import { otsu, toGray, type RasterImage } from './lines';

type BandWall = Parameters<InkBandProbe>[0];

export interface InkImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface InkOptions {
  /** mm per pixel of the picture. */
  mmPerPx: number;
  /** Grey below this is ink. */
  level: number;
  /** How far across the wall to look, mm (a band reaching the edge of it is not used). */
  reachMm?: number;
  /** Stretches along the wall that are gaps by design (doors, passages, windows), as 0–1 from (x1, y1) and a width. */
  holes?: { t: number; widthMm: number }[];
}

/** The offset across the wall (mm, along its left normal) where its drawn band is centred, or null when none is clear. */
export function inkOffset(img: InkImage, w: BandWall, o: InkOptions): number | null {
  return inkBand(img, w, o)?.centre ?? null;
}

/** The wall's drawn band across it: where it is centred and how wide it is (mm), or null when none is clear. */
export function inkBand(img: InkImage, w: BandWall, o: InkOptions): { centre: number; width: number } | null {
  const k = o.mmPerPx;
  const reach = o.reachMm ?? 300;
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  if (L < 300) return null;
  const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  const nx = -uy, ny = ux;
  // Along the wall: its middle, clear of the ends where other walls cross it, and of its openings.
  const along: number[] = [];
  const end = Math.min(L * 0.2, w.thicknessMm + 100);
  for (let t = end; t <= L - end; t += Math.max(k, 20)) {
    if ((o.holes ?? []).some((h) => Math.abs(t - h.t * L) <= h.widthMm / 2 + 60)) continue;
    along.push(t);
  }
  if (along.length < 5) return null;
  const step = 2;
  const offsets: number[] = [];
  const share: number[] = [];
  for (let s = -reach; s <= reach; s += step) {
    let ink = 0;
    for (const t of along) {
      // Between the pixels: a band's edge is found finer than one pixel, which at 13 mm/px is the whole tolerance.
      if (greyAt(img, (w.x1 + ux * t + nx * s) / k - 0.5, (w.y1 + uy * t + ny * s) / k - 0.5) < o.level) ink++;
    }
    offsets.push(s);
    share.push(ink / along.length);
  }
  // Runs of offsets with ink on most of the wall.
  const runs: { from: number; to: number }[] = [];
  for (let i = 0; i < share.length; i++) {
    if (share[i] < 0.6) continue;
    const last = runs[runs.length - 1];
    if (last && last.to === i - 1) last.to = i;
    else runs.push({ from: i, to: i });
  }
  const wide = runs
    // A run cut off at the edge of the search has no known middle.
    .filter((r) => r.from > 0 && r.to < share.length - 1)
    .map((r) => ({ centre: (offsets[r.from] + offsets[r.to]) / 2, width: offsets[r.to] - offsets[r.from] + step }))
    .filter((r) => r.width >= Math.max(0.4 * w.thicknessMm, 2 * k) && r.width <= 600);
  if (!wide.length) return null;
  wide.sort((a, b) => Math.abs(a.centre) - Math.abs(b.centre));
  // Two bands about as near: which one is meant is not clear, the wall stays.
  if (wide.length > 1 && Math.abs(wide[1].centre) - Math.abs(wide[0].centre) < 40) return null;
  return wide[0];
}

function greyAt(img: InkImage, fx: number, fy: number): number {
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const g = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return 255;
    const i = (y * img.width + x) * 4;
    return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
  };
  return (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) + (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay;
}

/** The picture asked for each wall's band (planWalls' fitToInk), at the picture's own level of ink (found once, when first asked). */
export function inkBandProbe(img: InkImage, mmPerPx: number): InkBandProbe {
  let level: number | null = null;
  return (w, holes) => {
    level ??= Math.max(128, otsu(toGray(img as RasterImage)));
    return inkBand(img, w, { mmPerPx, level, holes });
  };
}
