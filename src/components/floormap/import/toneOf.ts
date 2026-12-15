/** A picture opened small and measured (planPicture.ts): a drawing or a photo, and how large it is. Null = not a picture this browser can open. */
import { TONE_SIDE, looksLikePlan, pictureTone } from './planPicture';

export async function toneOf(blob: Blob): Promise<{ plan: boolean; long: number } | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const long = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, TONE_SIDE / long);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    return { plan: looksLikePlan(pictureTone(ctx.getImageData(0, 0, w, h).data)), long };
  } catch {
    return null;
  }
}
