/**
 * Which of a listing's pictures is the floor plan (BACKLOG listing-link-to-plan-2026-12-11). No model: a
 * drawing is a few flat tones (paper, a floor tone, ink), a photo is hundreds of shades. Measured on what the
 * pixels are, so it does not matter what the site calls the picture or where on the page it stands.
 *
 * Measured 11 dec on 18 broker plans (the eval corpus and its held-out set) against the 34 photos of one
 * listing, all at 200 px: the three commonest tones cover 86–99 % of a plan and at most 47 % of a photo
 * (one close-up of a white door: 80 %). A plan drawn in colour on a white sheet has 60 % pure white; the
 * whitest photo 4 %.
 */

export interface PictureTone {
  /** Share of the picture that its three commonest tones cover. */
  flat: number;
  /** Share that is the sheet itself: pure white or see-through. */
  sheet: number;
  /** Share the single commonest tone covers: all of it is an empty picture. */
  one: number;
}

/** The side a picture is measured at: enough to tell, small enough that thin lines do not count as tones. */
export const TONE_SIDE = 200;

export function pictureTone(rgba: Uint8ClampedArray | Uint8Array, channels = 4): PictureTone {
  const n = Math.floor(rgba.length / channels);
  if (!n) return { flat: 0, sheet: 0, one: 0 };
  const tones = new Map<number, number>();
  let sheet = 0;
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    const clear = channels === 4 && rgba[o + 3] < 40;
    const r = clear ? 255 : rgba[o], g = clear ? 255 : rgba[o + 1], b = clear ? 255 : rgba[o + 2];
    if (Math.min(r, g, b) >= 240) sheet++;
    // Sixteen steps per channel, rounded: a flat fill with a little noise stays one tone.
    const key = (((r + 8) >> 4) << 8) | (((g + 8) >> 4) << 4) | ((b + 8) >> 4);
    tones.set(key, (tones.get(key) ?? 0) + 1);
  }
  const top = [...tones.values()].sort((a, b) => b - a).slice(0, 3);
  return { flat: top.reduce((a, b) => a + b, 0) / n, sheet: sheet / n, one: top[0] / n };
}

/** A drawing: a few flat tones, or something drawn on a white sheet. A single tone is an empty picture. */
export const looksLikePlan = (t: PictureTone) => t.one < 0.995 && (t.flat >= 0.84 || t.sheet >= 0.5);
