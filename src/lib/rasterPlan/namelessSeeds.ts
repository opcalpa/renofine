/**
 * Seeds for a picture that names no room (blind nybörjare 31 okt: a broker's plan without text
 * stopped at "Jag kunde inte läsa planen", and the person drew the kitchen by hand). The walls are
 * thickened until the doorways and windows close; each closed area that does not reach the
 * picture's edge is a room, and its deepest point is a seed named "Rum N", so the rest of the
 * reading is the named one (picturePlan.ts accepts "Rum 3" as a name).
 *
 * The paper around the plan is found first, with a radius wide enough to close the windows (a
 * window is often a white gap in the wall, as wide as a door or wider); everything within that
 * radius of it is outside, so no room runs out through its window.
 *
 * Thickening is the free space's distance to the ink: a pixel farther from ink than the radius
 * is a room's core. Too small a radius lets two rooms meet through a door and finds a bed as a
 * room; too big a one closes a WC. The biggest radius that finds two rooms wins: a closed room
 * it misses is still found by the growth (findUnnamedRooms), a bed taken for a room is not undone.
 *
 * Pure: no DOM, no Node APIs.
 */
import { otsu, toGray, type RasterImage } from './lines.ts';
import type { PictureSeed } from './picturePlan.ts';

/** Radii as shares of the picture's longer side: a doorway is ~7 % of a broker's picture. */
const RADII = [0.045, 0.035, 0.025];
/** Walls are drawn dark; a floor tone is never this dark. */
const INK_MAX = 128;
/** Wide enough to close a window: tried narrowest first, since a wider one also eats a small room by the wall. */
const OUTSIDE_RADII = [0.07, 0.1, 0.13];

/** Chamfer distance (3-4) from every pixel to the nearest marked one, in pixels. */
function distanceTo(ink: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H);
  const BIG = 1e9;
  for (let i = 0; i < d.length; i++) d[i] = ink[i] ? 0 : BIG;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) {
        v = Math.min(v, d[i - W] + 3);
        if (x > 0) v = Math.min(v, d[i - W - 1] + 4);
        if (x < W - 1) v = Math.min(v, d[i - W + 1] + 4);
      }
      d[i] = v;
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < H - 1) {
        v = Math.min(v, d[i + W] + 3);
        if (x < W - 1) v = Math.min(v, d[i + W + 1] + 4);
        if (x > 0) v = Math.min(v, d[i + W - 1] + 4);
      }
      d[i] = v;
    }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}

/**
 * The paper around the plan: the picture's edge, and the pixels farther than `r` from ink connected
 * to it. A margin narrower than `r` is the edge grown back.
 */
function paperAround(dist: Float32Array, W: number, H: number, r: number): Uint8Array {
  const out = new Uint8Array(W * H);
  const stack: number[] = [];
  const push = (i: number, edge = false) => {
    if (out[i] || (!edge && dist[i] <= r)) return;
    out[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x++) (push(x, true), push((H - 1) * W + x, true));
  for (let y = 0; y < H; y++) (push(y * W, true), push(y * W + W - 1, true));
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }
  return out;
}

/** The deepest point of each core inside the plan, top to bottom. */
function coresAt(dist: Float32Array, outside: Uint8Array, W: number, H: number, r: number): { x: number; y: number }[] {
  const seen = new Uint8Array(W * H);
  const out: { x: number; y: number }[] = [];
  const stack: number[] = [];
  const free = (i: number) => dist[i] > r && !outside[i];
  for (let s = 0; s < dist.length; s++) {
    if (seen[s] || !free(s)) continue;
    let edge = false;
    let best = s;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      if (dist[i] > dist[best]) best = i;
      for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (n < 0 || seen[n] || !free(n)) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    if (!edge) out.push({ x: best % W, y: (best / W) | 0 });
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

export function seedsWithoutNames(img: RasterImage, roomName: (n: number) => string): PictureSeed[] {
  const { width: W, height: H } = img;
  const gray = toGray(img);
  // Dark ink only: a broker's grey floor against white paper would otherwise split Otsu between the two.
  const thr = Math.min(otsu(gray), INK_MAX);
  const ink = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) ink[i] = gray[i] <= thr ? 1 : 0;
  const dist = distanceTo(ink, W, H);
  const side = Math.max(W, H);
  let best: { x: number; y: number }[] = [];
  for (const wide of OUTSIDE_RADII) {
    // Outside: the paper the closed walls leave, grown back out to the walls' faces.
    const R = wide * side;
    const toPaper = distanceTo(paperAround(dist, W, H, R), W, H);
    const outside = new Uint8Array(W * H);
    for (let i = 0; i < outside.length; i++) outside[i] = toPaper[i] <= R ? 1 : 0;
    for (const share of RADII) {
      best = coresAt(dist, outside, W, H, share * side);
      if (best.length >= 2) break;
    }
    if (best.length >= 2) break;
  }
  return best.map((c, i) => ({ name: roomName(i + 1), x: c.x, y: c.y }));
}
