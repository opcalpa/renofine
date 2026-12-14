/**
 * The 3D light, as numbers a test can hold (dom 14 dec § 3, rule "Vyerna visar samma bostad"):
 * the fill is neutral, only the sun has a colour, so a painted wall in daylight shows its own colour.
 *
 * Before 14 Dec a stock "apartment" environment lit the scene. It was warm and came from one side, so the
 * same white read neutral on a south wall and beige on a north one (ΔE 7 to 18.5, measured). Now:
 * - an even fill (sky, ground and ambient, all grey) gives every wall about four fifths of its lightness;
 * - a neutral key from one side brings the walls that face it up to their colour, so two walls of a corner
 *   differ by lightness, never by tone; nothing white reaches white, or corners and the ceiling line vanish;
 * - the sun keeps its warmth and its shadows, outdoors and in orbit, but is weak beside the fill;
 * - reflections come from a neutral room at low strength (glass, mirror, taps), see NeutralReflections.
 *
 * `shadeDiffuse` is three.js's own diffuse sum for a rough standard material (irradiance × albedo / π),
 * then the tone curve, so the unit test checks the numbers the renderer will use.
 */

/** Towards the sun: south (+z) and a little west (−x), about 35° up. */
export const SUN_DIR: readonly [number, number, number] = norm([-0.35, 0.62, 0.7]);
export const SUN = { color: '#fff3e0', intensity: 0.6 } as const;

/** Sky and ground are greys of the same tone: the fill only makes the floor a little lighter than the ceiling. */
export const HEMI = { sky: '#ffffff', ground: '#f6f6f6', intensity: 1.6 } as const;
export const AMBIENT = { color: '#ffffff', intensity: 0.95 } as const;

/** A soft neutral key from the north-east and a little above, no shadows: corners read by lightness. */
export const KEY_DIR: readonly [number, number, number] = norm([0.55, 0.45, -0.7]);
export const KEY = { color: '#ffffff', intensity: 0.65 } as const;

/** Reflections only: a neutral room at low strength. */
export const REFLECTION_INTENSITY = 0.12;

/**
 * Which tone curve the renderer uses (ThreeDFloorPlan reads it). None: the light is set so a wall comes out
 * at about its own colour, and a curve would only bend it. Measured 14 Dec: the film curve (ACES) greyed
 * whites, and Neutral lifted them but took ΔE 8–12 off dark colours (#3d372d, #8a6a4a) through its toe.
 */
export const TONE_MAPPING: { curve: 'neutral' | 'none' } = { curve: 'none' };

type V3 = [number, number, number];

function norm(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function hexToLinear(hex: string): V3 {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as V3;
}

export function linearToHex(c: V3): string {
  return (
    '#' +
    c
      .map((v) => {
        const x = Math.min(1, Math.max(0, v));
        const s = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(s * 255).toString(16).padStart(2, '0');
      })
      .join('')
  );
}

export function neutralToneMap(input: V3): V3 {
  let c = [...input] as V3;
  const x = Math.min(...c);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - offset) as V3;
  const peak = Math.max(...c);
  const start = 0.8 - 0.04;
  if (peak < start) return c;
  const d = 1 - start;
  const newPeak = 1 - (d * d) / (peak + d - start);
  c = c.map((v) => (v * newPeak) / peak) as V3;
  const g = 1 - 1 / (0.15 * (peak - newPeak) + 1);
  return c.map((v) => v * (1 - g) + newPeak * g) as V3;
}

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The colour a matte surface with `albedo` shows, facing `normal`, with or without the sun on it.
 * Indoors the sun never reaches (ceilings and walls shadow it), so `sunlit` is for orbit and outdoors.
 */
export function shadeDiffuse(albedo: string, normal: V3, sunlit: boolean): string {
  const a = hexToLinear(albedo);
  const sky = hexToLinear(HEMI.sky);
  const ground = hexToLinear(HEMI.ground);
  const amb = hexToLinear(AMBIENT.color);
  const key = hexToLinear(KEY.color);
  const sun = hexToLinear(SUN.color);
  const n = norm(normal);
  const w = 0.5 * n[1] + 0.5;
  const keyNl = Math.max(0, dot(n, KEY_DIR));
  const sunNl = sunlit ? Math.max(0, dot(n, SUN_DIR)) : 0;
  const out = a.map((albedoC, i) => {
    const e =
      (ground[i] + (sky[i] - ground[i]) * w) * HEMI.intensity +
      amb[i] * AMBIENT.intensity +
      key[i] * KEY.intensity * keyNl +
      sun[i] * SUN.intensity * sunNl;
    return (albedoC * e) / Math.PI;
  }) as V3;
  return linearToHex(TONE_MAPPING.curve === 'neutral' ? neutralToneMap(out) : out);
}

/** CIE76 ΔE between two sRGB colours, and their Lab, for the test and the pixel meter. */
export function lab(hex: string): V3 {
  const [r, g, b] = hexToLinear(hex);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

export function deltaE(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
