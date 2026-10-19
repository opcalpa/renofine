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
 * across it) are not windows and stay as they are.
 *
 * Pure: no DOM, no Node APIs.
 */

/** A wall is at least this share of the sheet thick. */
const WALL_SHARE = 0.006;
/** A wall is at most this share of the sheet thick: a run across longer than that is a wall seen end-on. */
const MAX_WALL_SHARE = 0.04;
/** A window is at most this share of the sheet wide. */
const MAX_GAP_SHARE = 0.12;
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
function ridges(gray: Uint8Array, W: number, H: number, thr: number, acrossY: boolean): Uint8Array {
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
function runs(on: Uint8Array, W: number, H: number, alongX: boolean): Uint16Array {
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
}

/**
 * Close window gaps in `ink` (1 = ink) in place. `thr` is the threshold the ink
 * was cut at. Returns the gaps closed, so the wall builder can put a window there.
 */
export function closeWindowGaps(ink: Uint8Array, gray: Uint8Array, W: number, H: number, thr: number): WindowGap[] {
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
  return gaps;
}
