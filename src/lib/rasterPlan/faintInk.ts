/**
 * Faint lines are lines too. Otsu's threshold splits a picture into ink and
 * paper by the two big classes, so a hairline drawn in light grey falls on the
 * paper side: the frame lines of a window symbol across a wall (Killinge,
 * 160–230 on paper of 241), a light pencil stroke, the strokes of a yellowed
 * photo. A room grown from its name then runs out through every window.
 *
 * A faint pixel counts as ink when it is THIN (a line, not a floor tone or a
 * shadow: at most THIN px across in one axis) and CONNECTED to real ink (a
 * window frame meets the wall ends). The floor tone of a sale plan is wide in
 * both axes, so it stays floor.
 *
 * LAB SWITCH, off by default (`SeedOptions.faint`, eval `--faint`). Measured
 * 19 Oct 2026: Killinge (broker PNG, white window gaps) 9 → 21 of 23 room
 * names; but on the rendered sale plans the faint furniture and dimension
 * lines become walls too (08: bedrooms shrink to the pockets between them,
 * 117 → 93 m²; 06 loses a room). Restricting it to lines that bridge a gap
 * between two wall-thick ink ends was worse everywhere (Killinge 16, s6
 * 263 → 971 m²): every change to the ink moves `confineToPlan`'s island vote.
 * Next: make the plan's outline stable first, then this rule can be judged.
 *
 * Pure: no DOM, no Node APIs.
 */

/** A faint line is at most this wide across, px. */
const THIN = 3;
/** Faint is this much darker than the paper, and never lighter than this. */
const BELOW_PAPER = 25;
const MAX_FAINT = 235;

/**
 * Add faint thin lines to `ink` (1 = ink) in place. `thr` is the ink threshold
 * the strong ink was cut at. Returns how many pixels were added.
 */
export function addFaintLines(ink: Uint8Array, gray: Uint8Array, W: number, H: number, thr: number): number {
  const N = W * H;
  // Paper: the most common value among the non-ink pixels.
  const hist = new Uint32Array(256);
  for (let i = 0; i < N; i++) if (gray[i] >= thr) hist[gray[i]]++;
  let paper = 255;
  for (let v = 0; v < 256; v++) if (hist[v] > hist[paper]) paper = v;
  const faintThr = Math.min(MAX_FAINT, paper - BELOW_PAPER);
  if (faintThr <= thr) return 0;

  const weak = new Uint8Array(N);
  for (let i = 0; i < N; i++) weak[i] = gray[i] < faintThr ? 1 : 0;

  // Thin: the run of weak pixels through (x, y) is at most THIN long along x or along y.
  const runX = new Uint16Array(N), runY = new Uint16Array(N);
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < W) {
      if (!weak[y * W + x]) { x++; continue; }
      let e = x;
      while (e < W && weak[y * W + e]) e++;
      const len = Math.min(65535, e - x);
      for (let k = x; k < e; k++) runX[y * W + k] = len;
      x = e;
    }
  }
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H) {
      if (!weak[y * W + x]) { y++; continue; }
      let e = y;
      while (e < H && weak[e * W + x]) e++;
      const len = Math.min(65535, e - y);
      for (let k = y; k < e; k++) runY[k * W + x] = len;
      y = e;
    }
  }
  const thin = (i: number) => weak[i] === 1 && ink[i] === 0 && (runX[i] <= THIN || runY[i] <= THIN);

  // Grow from the strong ink into the thin faint pixels that touch it (8-connected).
  const stack: number[] = [];
  for (let i = 0; i < N; i++) if (ink[i]) stack.push(i);
  let added = 0;
  while (stack.length) {
    const i = stack.pop() as number;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx;
      if (!thin(j)) continue;
      ink[j] = 1;
      added++;
      stack.push(j);
    }
  }
  return added;
}
