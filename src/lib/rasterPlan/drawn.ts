/**
 * "Is there a line here?" on a rendered plan, for the picture rung: grown rooms
 * meet in open floor too (a kitchen open to the hall), and only a stretch the
 * drawing actually draws may become a wall (outlineWalls' `drawn`).
 *
 * Pure: no DOM, no Node APIs. Runs in Node (type stripping) and the browser.
 */
import type { RasterImage } from './lines.ts';

/** Darker than this (luminance 0–255) is ink. */
const INK = 128;
/** How far from the probe a line may lie and still be the wall there, mm: a thin wall's half plus a hand. */
const REACH_MM = 120;

export function drawnAt(img: RasterImage, mmPerPx: number): (p: { x: number; y: number }) => boolean {
  const reach = Math.max(2, Math.round(REACH_MM / mmPerPx));
  const dark = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return false;
    const i = (y * img.width + x) * 4;
    return 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2] < INK;
  };
  return (p) => {
    const cx = Math.round(p.x / mmPerPx);
    const cy = Math.round(p.y / mmPerPx);
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) if (dark(cx + dx, cy + dy)) return true;
    return false;
  };
}
