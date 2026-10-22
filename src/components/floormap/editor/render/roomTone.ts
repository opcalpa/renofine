/**
 * Rooms in washed tones (D1, våg 7, Carl's judgement 22 okt): a room keeps its
 * colour's hue but is laid on the sheet as a pale wash, like watercolour on
 * paper, so the walls and the line work carry the drawing. The plan and the
 * floor legend's swatches go through the same function, so they match.
 *
 * Only a room's own colour and its material tint are washed. A floor state's
 * fill (the grey of "nytt, som befintligt") and floor pattern ink keep their
 * meaning and are not touched. Phasing's 30 % fade is applied once, on top.
 */

import { ROOM_WASH } from './surfaceTokens';

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parse(color: string): Rgba | null {
  const c = color.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(c);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(c);
  if (fn) {
    const alpha = fn[4] === undefined ? 1 : fn[4].endsWith('%') ? parseFloat(fn[4]) / 100 : parseFloat(fn[4]);
    return { r: +fn[1], g: +fn[2], b: +fn[3], a: alpha };
  }
  return null;
}

function toHsl({ r, g, b }: Rgba): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as [number, number, number];
}

const cache = new Map<string, string>();

/** A room colour as a pale wash of the same hue. Unknown formats pass through unchanged. */
export function washRoomColor(color: string | null | undefined): string | null {
  if (!color) return null;
  const hit = cache.get(color);
  if (hit) return hit;
  const rgba = parse(color);
  if (!rgba) return color;
  const [h, s, l] = toHsl(rgba);
  const sat = Math.min(s, ROOM_WASH.maxSaturation);
  const light = Math.min(ROOM_WASH.maxLightness, Math.max(ROOM_WASH.minLightness, ROOM_WASH.minLightness + (l - 0.5) * 0.08));
  const [r, g, b] = fromHsl(h, sat, light);
  const out = rgba.a < 1 ? `rgba(${r}, ${g}, ${b}, ${rgba.a})` : `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  cache.set(color, out);
  return out;
}
