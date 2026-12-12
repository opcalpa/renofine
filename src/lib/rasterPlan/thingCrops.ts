/**
 * The cut-out around one drawn thing that the vision model is shown (supabase/functions/_shared/planThings.ts):
 * the picture around the box's centre, enlarged, with a small red dot on the centre. Measured 12 Dec: a dot named
 * 31 of 32 hand-read boxes in one call, the box's outline in red 29 (it moved 42 of 233 answers). A box larger than
 * the window gets a window that holds it.
 *
 * Pure: no DOM, no Node APIs.
 */
import type { RasterImage } from './lines.ts';

/** The window around a box's centre at least, px of the picture. */
const MIN_WINDOW = 130;
/** The cut-out's side, px. */
const SIDE = 260;
/** Room around the box inside the window. */
const MARGIN = 1.4;
const DOT = 3;

export interface CropBox {
  /** Centre and size in the picture's px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** RGB, SIDE × SIDE, light grey outside the picture. */
export function thingCrop(img: RasterImage, box: CropBox): { width: number; height: number; data: Uint8Array } {
  const win = Math.max(MIN_WINDOW, MARGIN * Math.max(box.w, box.h));
  const z = SIDE / win;
  const data = new Uint8Array(SIDE * SIDE * 3);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const o = (y * SIDE + x) * 3;
      if (Math.abs(x - SIDE / 2) < DOT && Math.abs(y - SIDE / 2) < DOT) {
        data[o] = 255;
        continue;
      }
      const sx = Math.round(box.x - win / 2 + x / z), sy = Math.round(box.y - win / 2 + y / z);
      if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) {
        data[o] = data[o + 1] = data[o + 2] = 200;
        continue;
      }
      const i = (sy * img.width + sx) * 4;
      data[o] = img.data[i];
      data[o + 1] = img.data[i + 1];
      data[o + 2] = img.data[i + 2];
    }
  return { width: SIDE, height: SIDE, data };
}
