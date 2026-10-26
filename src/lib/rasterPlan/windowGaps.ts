/**
 * A window is a gap in a thick wall with thin lines drawn across it: the frame
 * and the glass, in the wall's own direction. On a broker's plan (Killinge)
 * those lines are light grey (160–230 on paper of 241), so Otsu leaves them out
 * of the ink and a room grown from its name runs out through every window.
 *
 * Here a gap is closed only when the evidence is a window's: a straight run of
 * faint LINE pixels (lighter on both sides; a fill like the floor tone is not), in one row (or column), from one end of thick wall to the
 * other, where the wall carries on in the same direction and the line does not
 * (a ruled notebook's lines run on across the whole page). The
 * whole band of the wall is filled across the gap. A faint furniture line that
 * meets a wall at a right angle, a dimension line, a door left open (no line
 * across it) are not windows and stay as they are. A door drawn shut (its threshold
 * across the gap, its swing beside it) is closed for the rooms but is no window.
 *
 * Pure: no DOM, no Node APIs.
 */

/** A wall is at least this share of the sheet thick. */
export const WALL_SHARE = 0.006;
/** A wall is at most this share of the sheet thick: a run across longer than that is a wall seen end-on. */
export const MAX_WALL_SHARE = 0.04;
/** A window is at most this share of the sheet wide. */
export const MAX_GAP_SHARE = 0.12;
/** The wall carries on past the gap at least this many wall thicknesses. */
const CARRIES_ON = 2;

/** A line is at most this many px across. */
const THIN = 3;
/** A line is darker than the grey on both sides of it by at least this. */
const RIDGE = 15;

/**
 * Faint line pixels, as a ridge across one axis: lighter grey within THIN px on
 * both sides. A fill (the floor tone, a shadow) is flat, so it is no ridge even
 * where its grey is the same as a window's frame lines (Killinge: both ~206).
 * `acrossY` = a ridge across y, i.e. a line running along x.
 */
export function ridges(gray: Uint8Array, W: number, H: number, thr: number, acrossY: boolean): Uint8Array {
  const out = new Uint8Array(W * H);
  const step = acrossY ? W : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, g = gray[i];
    if (g < thr || g > 255 - RIDGE) continue;
    const pos = acrossY ? y : x, len = acrossY ? H : W;
    let lo = false, hi = false;
    for (let s = 1; s <= THIN && !lo; s++) if (pos - s >= 0 && gray[i - s * step] >= g + RIDGE) lo = true;
    for (let s = 1; s <= THIN && !hi; s++) if (pos + s < len && gray[i + s * step] >= g + RIDGE) hi = true;
    if (lo && hi) out[i] = 1;
  }
  return out;
}

/** Length of the run of `on` through each pixel, along x (`alongX`) or y. */
export function runs(on: Uint8Array, W: number, H: number, alongX: boolean): Uint16Array {
  const out = new Uint16Array(W * H);
  const A = alongX ? W : H, B = alongX ? H : W;
  const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
  for (let b = 0; b < B; b++) {
    let a = 0;
    while (a < A) {
      if (!on[at(a, b)]) { a++; continue; }
      let e = a;
      while (e < A && on[at(e, b)]) e++;
      const len = Math.min(65535, e - a);
      for (let k = a; k < e; k++) out[at(k, b)] = len;
      a = e;
    }
  }
  return out;
}

/** A closed window: the wall's centre line across the gap and its thickness, px. */
export interface WindowGap {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  /** A gap in the wall with no door drawn in it, shut only so the rooms grew apart (doorGaps.ts `doorways`). */
  doorway?: boolean;
}

/**
 * Close window gaps in `ink` (1 = ink) in place. `thr` is the threshold the ink
 * was cut at. Returns the gaps closed, so the wall builder can put a window there,
 * and apart from them the doors drawn shut (a threshold line and a swing).
 */
export function closeWindowGaps(ink: Uint8Array, gray: Uint8Array, W: number, H: number, thr: number): { windows: WindowGap[]; doors: WindowGap[] } {
  const S = Math.max(W, H);
  const thick = Math.max(3, Math.round(WALL_SHARE * S));
  const maxGap = Math.round(MAX_GAP_SHARE * S);
  const maxWall = Math.round(MAX_WALL_SHARE * S);
  const strong = new Uint8Array(ink);
  const runX = runs(strong, W, H, true), runY = runs(strong, W, H, false);
  const fill: [number, number, number, number][] = [];
  const seen = new Set<string>();

  for (const alongX of [true, false]) {
    const A = alongX ? W : H, B = alongX ? H : W;
    const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
    // Along the wall the run carries on; across it the run is the wall's thickness.
    const along = alongX ? runX : runY, across = alongX ? runY : runX;
    // A line running along the wall is a ridge across it.
    const line = ridges(gray, W, H, thr, alongX);
    for (let b = 0; b < B; b++) {
      let a = 0;
      while (a < A) {
        const i = at(a, b);
        if (strong[i] || !line[i]) { a++; continue; }
        let e = a;
        while (e < A && !strong[at(e, b)] && line[at(e, b)]) e++;
        const len = e - a;
        // The frame's own end lines (mid-grey, neither ink nor a ridge along the wall) may sit
        // between the glass lines and the wall: reach over up to THIN px of them.
        let l = a - 1, r = e;
        while (l >= 0 && a - 1 - l < THIN && !strong[at(l, b)]) l--;
        while (r < A && r - e < THIN && !strong[at(r, b)]) r++;
        a = e;
        if (len < 2 || r - l - 1 > maxGap || l < 0 || r >= A) continue;
        const li = at(l, b), ri = at(r, b);
        if (!strong[li] || !strong[ri]) continue;
        const tl = across[li], tr = across[ri];
        if (tl < thick || tr < thick || tl > maxWall || tr > maxWall) continue;
        if (Math.abs(tl - tr) > Math.max(2, 0.5 * Math.min(tl, tr))) continue;
        // The wall's band at each end: where the run across the end pixel starts and stops.
        const band = (p: number) => {
          let lo = b, hi = b;
          while (lo > 0 && strong[at(p, lo - 1)]) lo--;
          while (hi < B - 1 && strong[at(p, hi + 1)]) hi++;
          return [lo, hi];
        };
        // The wall carries on past an end somewhere in its band (a bay's sill meets the wall a
        // pixel or two off the glass line's own row). One end is enough: a window beside a door
        // ends at the door's thin post (Killinge's living room, beside the balcony door).
        const carriesOn = (p: number, [lo, hi]: number[], t: number) => {
          for (let q = lo; q <= hi; q++) if (along[at(p, q)] >= CARRIES_ON * t) return true;
          return false;
        };
        // A window's lines stop at the wall. A line that runs on past the wall and ends out in a
        // room, at a wall across its way or not at all is the paper's own (a ruled notebook, s6)
        // crossing a door opening by chance. Past a pier the next window's lines follow and end
        // at the next piece of the same wall (Killinge's two living-room windows); past a door's
        // thin post, the door's own line (window, post, balcony door). Neither is paper.
        const runsOn = (p: number, dir: number) => {
          let w = 0;
          while (p >= 0 && p < A && strong[at(p, b)]) { p += dir; w++; }
          if (w < CARRIES_ON * thick) return false;
          let n = 0;
          while (p >= 0 && p < A && line[at(p, b)]) { p += dir; n++; }
          if (n < 3 * thick) return false;
          if (n > maxGap) return true;
          for (let k = 0; k <= THIN && p >= 0 && p < A; k++, p += dir) {
            const j = at(p, b);
            // A frame's dark end line (one pixel of ink) is reached over, like at the gap's own ends.
            if (strong[j] && across[j] >= thick) return across[j] > maxWall;
          }
          return true;
        };
        if (runsOn(l, -1) || runsOn(r, 1)) continue;
        const lb = band(l), rb = band(r);
        if (!carriesOn(l, lb, tl) && !carriesOn(r, rb, tr)) continue;
        const lo = Math.max(lb[0], rb[0]), hi = Math.min(lb[1], rb[1]);
        if (hi - lo + 1 < thick) continue;
        const key = `${alongX ? 'x' : 'y'}${l},${r},${lo},${hi}`;
        if (seen.has(key)) continue;
        seen.add(key);
        fill.push(alongX ? [l + 1, lo, r - 1, hi] : [lo, l + 1, hi, r - 1]);
      }
    }
  }
  for (const [x0, y0, x1, y1] of fill) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ink[y * W + x] = 1;
  // A window's two or three glass lines each closed the same gap: one window per wall band.
  const gaps: WindowGap[] = [];
  for (const [x0, y0, x1, y1] of fill) {
    const alongX = x1 - x0 >= y1 - y0;
    const g: WindowGap = alongX
      ? { x1: x0, y1: (y0 + y1) / 2, x2: x1 + 1, y2: (y0 + y1) / 2, thickness: y1 - y0 + 1 }
      : { x1: (x0 + x1) / 2, y1: y0, x2: (x0 + x1) / 2, y2: y1 + 1, thickness: x1 - x0 + 1 };
    if (!gaps.some((o) => Math.abs(o.x1 - g.x1) < 2 && Math.abs(o.y1 - g.y1) < 2 && Math.abs(o.x2 - g.x2) < 2 && Math.abs(o.y2 - g.y2) < 2)) gaps.push(g);
  }
  // A door's threshold is a thin line across the gap too, but a door has its leaf's swing drawn
  // beside it. Its gap stays closed for the rooms (they must not run out through it), and it is
  // no window: the opening is left undrawn, so the wall builder puts a door there (Killinge's
  // door out to the terrace came in as glass).
  const marked = lineMarks(gray, W, H, thr);
  const doors = gaps.filter((g) => hasSwing(g, marked));
  return { windows: gaps.filter((g) => !doors.includes(g)), doors };
}

/** Whether a point lies on a drawn line (ink or a faint line), within a pixel. */
export function lineMarks(gray: Uint8Array, W: number, H: number, thr: number): (x: number, y: number) => boolean {
  const lineX = ridges(gray, W, H, thr, true), lineY = ridges(gray, W, H, thr, false);
  return (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = Math.round(x) + dx, yy = Math.round(y) + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const i = yy * W + xx;
      if (gray[i] < thr || lineX[i] || lineY[i]) return true;
    }
    return false;
  };
}

/** Share of a quarter circle's samples that must lie on a line for it to be a door's swing. */
const SWING_SHARE = 0.6;
/**
 * A door is at least this many wall thicknesses wide (and DOOR_MIN_PX): on a narrower gap the
 * quarter circle is a few pixels across and any speck of a sketch lies on it (s6, s7). Killinge's
 * terrace door is 3.1 thicknesses.
 */
export const DOOR_MIN_THICKNESSES = 2.5;
export const DOOR_MIN_PX = 12;

/** A door's swing found beside a gap: hinged at the gap's start (0) or end (1), this wide, px. */
export interface Swing {
  hinge: 0 | 1;
  width: number;
}

/** A door beside a window in one opening (Killinge's front door) is at least this share of it. */
const DOOR_MIN_SHARE = 0.3;

/**
 * A door leaf's swing beside the gap: the leaf standing open from the wall's face at one end of the
 * gap and the quarter circle from its tip back to the wall, on either side of the wall. The door
 * is as wide as the gap, or narrower when a window shares the opening. The arc is sampled away
 * from its ends, where it meets the wall and the leaf.
 */
export function swingBeside(g: WindowGap, marked: (x: number, y: number) => boolean): Swing | null {
  const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
  const least = Math.max(DOOR_MIN_PX, DOOR_MIN_THICKNESSES * g.thickness, DOOR_MIN_SHARE * len);
  if (len < least) return null;
  const ux = (g.x2 - g.x1) / len, uy = (g.y2 - g.y1) / len;
  const SAMPLES = 16;
  // The width the swing is drawn at scores best; the first one past the bar can be a hatched
  // floor's lines falling on a wider circle (Killinge's front door read as the whole opening).
  let best: Swing | null = null, bestHits = 2 * SWING_SHARE * SAMPLES - 1;
  for (let w = len; w >= least; w -= 2) {
    for (const side of [1, -1]) {
      const nx = -uy * side, ny = ux * side;
      // The wall's face on this side.
      const fx = (g.thickness / 2) * nx, fy = (g.thickness / 2) * ny;
      for (const [hinge, hx, hy, dx, dy] of [[0, g.x1, g.y1, ux, uy], [1, g.x2, g.y2, -ux, -uy]] as const) {
        let arc = 0, leaf = 0;
        for (let k = 1; k <= SAMPLES; k++) {
          const t = ((10 + (70 * (k - 1)) / (SAMPLES - 1)) * Math.PI) / 180;
          if (marked(hx + fx + w * (Math.cos(t) * dx + Math.sin(t) * nx), hy + fy + w * (Math.cos(t) * dy + Math.sin(t) * ny))) arc++;
          // The leaf, standing open from the hinge: without it a speck pattern can pass for an arc.
          const r = w * (0.15 + (0.8 * (k - 1)) / (SAMPLES - 1));
          if (marked(hx + fx + r * nx, hy + fy + r * ny)) leaf++;
        }
        if (arc >= SWING_SHARE * SAMPLES && leaf >= SWING_SHARE * SAMPLES && arc + leaf > bestHits) {
          best = { hinge, width: w };
          bestHits = arc + leaf;
        }
      }
    }
  }
  return best;
}

/** Whether a door's swing is drawn beside the gap. */
export function hasSwing(g: WindowGap, marked: (x: number, y: number) => boolean): boolean {
  return swingBeside(g, marked) !== null;
}
