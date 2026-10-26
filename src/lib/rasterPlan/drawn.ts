/**
 * "Is there a line here?" on a rendered plan, for the picture rung: grown rooms
 * meet in open floor too (a kitchen open to the hall), and only a stretch the
 * drawing actually draws may become a wall (outlineWalls' `drawn`).
 *
 * Asked with the room side's direction, the answer is a SOLID line along it:
 * unbroken ink, at one distance from the floor's edge, for at least SOLID_MM.
 * A room name or a sofa standing at the edge is ink too, but no letter and no
 * dash of a dashed line (an overhead cupboard, an optional store-room wall)
 * runs that far. A door is a gap and gets no wall across it. Without a
 * direction, any ink near the probe counts.
 *
 * Pure: no DOM, no Node APIs. Runs in Node (type stripping) and the browser.
 */
import { otsu, toGray, type RasterImage } from './lines.ts';

/**
 * Darker than this (luminance 0–255) is always ink. A plan whose walls are printed grey (a sale
 * plan's #999 bands) lifts it to the sheet's own split between paper and ink (Otsu), the same
 * split the rooms were grown on.
 */
const INK = 128;
/** How far from the probe a line may lie and still be the wall there, mm: a thin wall's half plus a hand. */
const REACH_MM = 120;
/**
 * The shortest unbroken stroke that is a wall, mm. Room names on a sale plan are ~250 mm tall
 * and their strokes shorter; the dashes of an overhead or optional line are 150–350 mm.
 */
export const SOLID_MM = 450;
/** A hand-drawn line drifts this far sideways over a stroke and is still one line, mm. */
const WOBBLE_MM = 40;
/** A break in a stroke this short is the pen skipping, not a gap (px). */
const SKIP_PX = 1;

/** `reachMm`: how far from the probe the line may lie (default REACH_MM); a narrow probe tells two lines apart. */
type Probe = (p: { x: number; y: number }, along?: { x: number; y: number }, reachMm?: number) => boolean;

export function drawnAt(img: RasterImage, mmPerPx: number): Probe {
  const W = img.width, H = img.height;
  const reachPx = Math.max(2, Math.round(REACH_MM / mmPerPx));
  const minRun = Math.max(3, Math.round(SOLID_MM / mmPerPx));
  const wobble = Math.max(1, Math.round(WOBBLE_MM / mmPerPx));
  let ink: Uint8Array | null = null;
  const dark = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    if (!ink) {
      ink = new Uint8Array(W * H);
      const gray = toGray(img);
      const level = Math.max(INK, otsu(gray));
      for (let i = 0; i < W * H; i++) ink[i] = gray[i] < level ? 1 : 0;
    }
    return ink[y * W + x] === 1;
  };
  return (p, along, reachMm) => {
    const reach = reachMm === undefined ? reachPx : Math.max(1, Math.round(reachMm / mmPerPx));
    const cx = p.x / mmPerPx;
    const cy = p.y / mmPerPx;
    if (!along) {
      const x0 = Math.round(cx), y0 = Math.round(cy);
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (dark(x0 + dx, y0 + dy)) return true;
      return false;
    }
    const L = Math.hypot(along.x, along.y) || 1;
    const ux = along.x / L, uy = along.y / L, nx = -uy, ny = ux;
    // Ink at step t along the side, within the wobble band around offset c.
    const band = (t: number, c: number) => {
      for (let w = c - wobble; w <= c + wobble; w++) if (dark(Math.round(cx + ux * t + nx * w), Math.round(cy + uy * t + ny * w))) return true;
      return false;
    };
    const run = (c: number, dir: 1 | -1) => {
      let n = 0, miss = 0;
      for (let t = dir; Math.abs(t) <= minRun; t += dir) {
        if (band(t, c)) {
          n += miss + 1;
          miss = 0;
        } else if (++miss > SKIP_PX) break;
      }
      return n;
    };
    for (let c = -reach; c <= reach; c++) {
      if (band(0, c) && run(c, 1) + run(c, -1) + 1 >= minRun) return true;
    }
    return false;
  };
}

/**
 * `drawn`, plus the windows the reader closed (windowGaps.ts): a window is white in the picture
 * but it is wall, so a room side across it gets its wall and the window is set in that wall.
 */
export function drawnOrGlass(drawn: Probe, windows: { x1: number; y1: number; x2: number; y2: number; thicknessMm: number }[]): Probe {
  if (!windows.length) return drawn;
  return (p, along, reachMm) => {
    for (const w of windows) {
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
      const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
      const t = (p.x - w.x1) * ux + (p.y - w.y1) * uy;
      const d = Math.abs((p.x - w.x1) * -uy + (p.y - w.y1) * ux);
      if (t >= 0 && t <= L && d <= w.thicknessMm / 2 + (reachMm ?? REACH_MM)) return true;
    }
    return drawn(p, along, reachMm);
  };
}
