/**
 * What a photo tells without a model: a fingerprint (the same picture twice, or ten in a burst), how sharp it is, and
 * the small copy the sorting by room looks at. The arithmetic is pure; measurePhoto opens the file in the browser.
 */
import { PICK_SIDE } from '../../../../../supabase/functions/_shared/photoPick';
import { heicToJpeg, isHeicFile } from '@/lib/heic';

export interface PhotoMeasure {
  /** The file as a browser can show it: an iPhone's HEIC made a JPEG. */
  file: File;
  /** JPEG at PICK_SIDE, as a data URL. */
  small: string;
  look: bigint;
  /** Higher = sharper; only comparable between photos measured the same way. */
  sharpness: number;
  long: number;
}

/** Whether each point is lighter than its right neighbour, on a 9 × 8 grid: the same for a resaved or resized picture. */
export function fingerprint(grey9x8: ArrayLike<number>): bigint {
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | (grey9x8[y * 9 + x] > grey9x8[y * 9 + x + 1] ? 1n : 0n);
  return h;
}

/** How much neighbouring points differ from their surroundings (the variance of a Laplacian): little in a blurred photo. */
export function sharpnessOf(grey: ArrayLike<number>, w: number, h: number): number {
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w];
      sum += l;
      sq += l * l;
      n++;
    }
  return n ? sq / n - (sum / n) ** 2 : 0;
}

const greyOf = (rgba: Uint8ClampedArray) => {
  const g = new Float32Array(rgba.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return g;
};

export async function measurePhoto(original: File): Promise<PhotoMeasure | null> {
  try {
    const file = isHeicFile(original) ? await heicToJpeg(original) : original;
    const bitmap = await createImageBitmap(file);
    const long = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, PICK_SIDE / long);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(3, Math.round(bitmap.width * scale));
    canvas.height = Math.max(3, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const sharpness = sharpnessOf(greyOf(ctx.getImageData(0, 0, canvas.width, canvas.height).data), canvas.width, canvas.height);
    const small = canvas.toDataURL('image/jpeg', 0.7);
    const tiny = document.createElement('canvas');
    tiny.width = 9;
    tiny.height = 8;
    const tctx = tiny.getContext('2d', { willReadFrequently: true })!;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, 0, 0, 9, 8);
    return { file, small, look: fingerprint(greyOf(tctx.getImageData(0, 0, 9, 8).data)), sharpness, long };
  } catch (e) {
    console.error('A photo could not be opened:', original.name, e);
    return null;
  }
}
