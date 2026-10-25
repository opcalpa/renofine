/**
 * Hollow walls filled (BACKLOG picture-import-broker-plan-corridor-kitchen-2026-10-25): many broker
 * plans draw a wall as two thin parallel lines with white between, in the same pen as the kitchen
 * counter, the wardrobe and the bathtub. Everything downstream (door gaps, window gaps, leaked
 * doors, the wall builder) looks for walls as THICK ink, so on such a plan it finds none and the
 * rooms run out through every doorway. Filled here, a hollow wall is thick ink like a solid one.
 *
 * Told apart by shape, the same in every country: a wall's white is a narrow strip between two
 * thin lines that runs on a long way at one width, with the room's open floor beyond at least one
 * of the lines. A counter or a wardrobe is far wider than a wall; a letter's white is short; a
 * stair's treads are narrow strips side by side, with no open floor beyond either line.
 *
 * Pure: no DOM, no Node APIs.
 */

/** The widest white between a hollow wall's two lines, share of the sheet's long side (~36 px at 1440). */
const MAX_STRIP_SHARE = 0.025;
/** A wall's line is at most this thick, share of the long side; a solid band is not a hollow wall's line. */
const MAX_LINE_SHARE = 0.004;
/** A strip runs on at least this far along the wall, share of the long side (~30 px at 1440)… */
const MIN_RUN_SHARE = 0.02;
/** …and at least this many times its own width. */
const MIN_RUN_WIDTHS = 2.5;
/** A fixture against the wall breaks its strip for at most this many strip widths… */
const MAX_BREAK_WIDTHS = 3;
/** …and the strip's pieces cover at least this share of the wall's stretch. */
const MIN_COVER = 0.6;
/** Beyond a wall's line lies open floor: white at least this many strip widths across. */
const OPEN_BEYOND = 1.5;
/** Lighter than this (0–255) is paper; a hairline anti-aliased to grey is still a line. */
const LINE_GRAY = 215;
/** An outer or a shaft wall is drawn up to this much wider than the commonest wall (Treor's 26 px beside 12). */
const WIDEST_OF_COMMON = 2.5;
/** Kept strips must cover at least this many squares of the shortest wall run to be a plan's walls. */
const MIN_WALL_RUNS = 4;

/**
 * Fill, in `ink`, the white inside hollow walls. Returns how many pixels were filled; 0 on a plan
 * whose walls are drawn solid.
 */
export function fillHollowWalls(ink: Uint8Array, W: number, H: number, gray?: Uint8Array): number {
  const S = Math.max(W, H);
  const maxStrip = Math.max(4, Math.round(MAX_STRIP_SHARE * S));
  const maxLine = Math.max(3, Math.round(MAX_LINE_SHARE * S));
  const minRun = Math.max(8, Math.round(MIN_RUN_SHARE * S));
  const N = W * H;
  // A hollow wall's lines are often a hairline, anti-aliased lighter than the sheet's ink split
  // (ho04): any visible line counts as one of its two lines.
  const line = new Uint8Array(N);
  for (let i = 0; i < N; i++) line[i] = ink[i] || (gray !== undefined && gray[i] < LINE_GRAY) ? 1 : 0;
  // Per pixel: the width of the strip it lies in, scanning across (0: none).
  const stripX = new Uint16Array(N), stripY = new Uint16Array(N);

  const scan = (alongX: boolean, out: Uint16Array) => {
    const A = alongX ? W : H, B = alongX ? H : W;
    const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
    // Runs along one scan line: [start, length, isInk].
    const runsOf = (b: number) => {
      const r: [number, number, boolean][] = [];
      let a = 0;
      while (a < A) {
        const on = line[at(a, b)] === 1;
        let e = a;
        while (e < A && (line[at(e, b)] === 1) === on) e++;
        r.push([a, e - a, on]);
        a = e;
      }
      return r;
    };
    for (let b = 0; b < B; b++) {
      const r = runsOf(b);
      for (let i = 2; i < r.length - 2; i++) {
        const [s, g, on] = r[i];
        if (on || g > maxStrip) continue;
        const left = r[i - 1], right = r[i + 1];
        if (left[1] > maxLine || right[1] > maxLine) continue;
        // Open floor beyond one line at least (a stair tread has another strip on both sides).
        const beyondL = r[i - 2], beyondR = r[i + 2];
        const open = (q: [number, number, boolean]) => !q[2] && q[1] >= OPEN_BEYOND * g;
        if (!open(beyondL) && !open(beyondR)) continue;
        for (let a = s; a < s + g; a++) out[at(a, b)] = g;
      }
    }
  };
  scan(true, stripX);
  scan(false, stripY);

  // A strip found scanning across x is a wall running along y: it must run on along y at about one width.
  let filled = 0;
  const keep = (strip: Uint16Array, alongX: boolean) => {
    const A = alongX ? H : W, B = alongX ? W : H;
    const at = (a: number, b: number) => (alongX ? a * W + b : b * W + a);
    const mark = new Uint8Array(N);
    for (let b = 0; b < B; b++) {
      let a = 0;
      while (a < A) {
        if (!strip[at(a, b)]) { a++; continue; }
        // Pieces of one width along the wall (a hand's tolerance), joined across short breaks: a
        // corner, a crossing wall or a fixture drawn against the wall (a WC, a shower, ho04) breaks
        // the pattern for a few pixels, and the wall carries on past it at the same width. The
        // pieces must cover most of the stretch: a letter's or a stair's white is scattered.
        const first = strip[at(a, b)];
        const same = (q: number) => strip[at(q, b)] > 0 && Math.abs(strip[at(q, b)] - first) <= Math.max(2, 0.5 * first);
        const maxBreak = Math.max(4, MAX_BREAK_WIDTHS * first);
        let e = a, covered = 0, last = a;
        for (let q = a; q < A; q++) {
          if (same(q)) { covered++; last = q; continue; }
          if (q - last > maxBreak) break;
        }
        e = last + 1;
        const span = e - a;
        if (span >= Math.max(minRun, MIN_RUN_WIDTHS * first) && covered >= MIN_COVER * span) {
          for (let q = a; q < e; q++) {
            const i = at(q, b);
            if (same(q)) mark[i] = 1;
            else if (!line[i]) { mark[i] = 1; strip[i] = first; }
          }
        } else {
          // Not a wall from here: move past this piece only, the next may start one.
          e = a + 1;
          while (e < A && same(e)) e++;
        }
        a = e;
      }
    }
    return mark;
  };
  const vertical = keep(stripX, true), horizontal = keep(stripY, false);
  // The plan's own wall width: the commonest strip width among the kept ones. A wardrobe beside a
  // wall is a strip too, but wider than any wall on the sheet, and few.
  const count = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    if (vertical[i]) count.set(stripX[i], (count.get(stripX[i]) ?? 0) + 1);
    if (horizontal[i]) count.set(stripY[i], (count.get(stripY[i]) ?? 0) + 1);
  }
  const total = [...count.values()].reduce((a, b) => a + b, 0);
  // Too little to be a building's walls: the plan's walls are solid (a window's glazing lines are strips too).
  if (total < MIN_WALL_RUNS * minRun * minRun) return 0;
  const common = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const widest = Math.max(common + 3, Math.round(WIDEST_OF_COMMON * common));
  for (let i = 0; i < N; i++) {
    if (ink[i] || line[i]) continue;
    if ((vertical[i] && stripX[i] <= widest) || (horizontal[i] && stripY[i] <= widest)) {
      ink[i] = 1;
      filled++;
    }
  }
  // The hairlines beside a filled strip are the wall's own faces.
  for (let i = 0; i < N; i++) {
    if (ink[i] || !line[i]) continue;
    const x = i % W;
    const by = (j: number) => j >= 0 && j < N && ink[j] && !line[j];
    if ((x > 0 && by(i - 1)) || (x < W - 1 && by(i + 1)) || by(i - W) || by(i + W)) { ink[i] = 1; filled++; }
  }
  return filled + fillCorners(ink, W, H, widest + 4, fillMark(ink, vertical, horizontal));
}

/** Pixels the fill set: kept strip pixels now ink. */
function fillMark(ink: Uint8Array, vertical: Uint8Array, horizontal: Uint8Array): Uint8Array {
  const m = new Uint8Array(ink.length);
  for (let i = 0; i < ink.length; i++) m[i] = ink[i] & (vertical[i] | horizontal[i]);
  return m;
}

/**
 * Where two hollow walls meet, the square between their lines is white but no strip: a hole in the
 * wall a room would run out through. A small white area with filled wall beside it is filled too.
 */
function fillCorners(ink: Uint8Array, W: number, H: number, side: number, filledMark: Uint8Array): number {
  const seen = new Uint8Array(W * H);
  const stack: number[] = [];
  let filled = 0;
  for (let s = 0; s < W * H; s++) {
    if (ink[s] || seen[s]) continue;
    const comp: number[] = [];
    let x0 = W, y0 = H, x1 = 0, y1 = 0, touches = false, small = true;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i / W) | 0;
      if (small) comp.push(i);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x1 - x0 > side || y1 - y0 > side) small = false;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0) { small = false; continue; }
        if (ink[j]) { if (filledMark[j]) touches = true; continue; }
        if (!seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (small && touches) for (const i of comp) { ink[i] = 1; filled++; }
  }
  return filled;
}

/** A line at most this thick (share of the long side, ~4 px at 1440) is drawn with the thin pen: furniture, text, a swing. */
const THIN_SHARE = 0.0015;
/** The thick ink left must be at least this share of all ink, or the plan draws its walls thin too and nothing is dropped. */
const MIN_THICK_SHARE = 0.25;

/** Square min (erode) or max (dilate) filter of radius r, separable. */
function squareFilter(src: Uint8Array, W: number, H: number, r: number, max: boolean): Uint8Array {
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
  const pass = (from: Uint8Array, to: Uint8Array, alongX: boolean) => {
    const A = alongX ? W : H, B = alongX ? H : W;
    const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
    for (let b = 0; b < B; b++) {
      // Count of set pixels in the window around a; outside the sheet counts as unset.
      let n = 0;
      for (let a = 0; a <= Math.min(r, A - 1); a++) n += from[at(a, b)];
      for (let a = 0; a < A; a++) {
        const width = Math.min(A - 1, a + r) - Math.max(0, a - r) + 1;
        to[at(a, b)] = max ? (n > 0 ? 1 : 0) : n === width && a - r >= 0 && a + r < A ? 1 : 0;
        if (a + r + 1 < A) n += from[at(a + r + 1, b)];
        if (a - r >= 0) n -= from[at(a - r, b)];
      }
    }
  };
  pass(src, tmp, true);
  pass(tmp, out, false);
  return out;
}

/**
 * Drop, from `ink`, everything drawn with the thin pen (BACKLOG
 * picture-import-broker-plan-corridor-kitchen-2026-10-25): the kitchen counter, the wardrobe, the
 * bathtub, the room names and the doors' swings. A room's floor runs under its counter, so the
 * rooms grow through them; only walls (thick, solid or filled hollow) and the doors and windows
 * closed in them part rooms. Returns false and leaves `ink` alone on a plan whose walls are thin.
 */
export function dropThinInk(ink: Uint8Array, W: number, H: number, names: { x: number; y: number }[] = []): boolean {
  const r = Math.max(1, Math.round(THIN_SHARE * Math.max(W, H)));
  const thick = squareFilter(squareFilter(ink, W, H, r, false), W, H, r, true);
  let all = 0, kept = 0;
  for (let i = 0; i < ink.length; i++) {
    all += ink[i];
    kept += thick[i] & ink[i];
  }
  if (!all || kept < MIN_THICK_SHARE * all) return false;
  const walls = new Uint8Array(ink.length);
  for (let i = 0; i < ink.length; i++) walls[i] = thick[i] & ink[i];
  const outside = paperOutside(ink, W, H);
  bridgeWindows(walls, ink, outside, W, H);
  sealEnvelope(walls, ink, outside, W, H);
  keepDividers(walls, ink, names, W, H);
  ink.set(walls);
  return true;
}

/** How far from a written name its floor is looked for, share of the long side. */
const NAME_REACH_SHARE = 0.03;

/**
 * A thin line between two named rooms stays: it is a line the architect drew to part them (a knee
 * wall in front of the kattvind, ho07; a door's leaf and swing). A counter, a wardrobe or a letter
 * only closes off white that no name is written in. Told by the white each thin piece borders
 * with every line still drawn: two areas with a name each, and the piece parts rooms.
 */
function keepDividers(walls: Uint8Array, ink: Uint8Array, names: { x: number; y: number }[], W: number, H: number) {
  if (names.length < 2) return;
  const N = W * H;
  // White areas with every line drawn, 4-connected.
  const area = new Int32Array(N);
  const size: number[] = [0];
  const stack: number[] = [];
  for (let s = 0; s < N; s++) {
    if (ink[s] || area[s]) continue;
    const id = size.length;
    size.push(0);
    area[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      size[id]++;
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < N && !ink[j] && !area[j]) { area[j] = id; stack.push(j); }
      }
    }
  }
  // Each name's area: the largest white area within reach of where it is written (its letters' holes are tiny).
  const reach = Math.max(4, Math.round(NAME_REACH_SHARE * Math.max(W, H)));
  const named = new Set<number>();
  for (const n of names) {
    let best = 0;
    for (let dy = -reach; dy <= reach; dy += 2) for (let dx = -reach; dx <= reach; dx += 2) {
      const x = Math.round(n.x) + dx, y = Math.round(n.y) + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const a = area[y * W + x];
      if (a && size[a] > size[best]) best = a;
    }
    if (best) named.add(best);
  }
  if (named.size < 2) return;
  // Thin pieces, 8-connected, and the named areas each one borders.
  const seen = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    if (!ink[s] || walls[s] || seen[s]) continue;
    const piece: number[] = [];
    const borders = new Set<number>();
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      piece.push(i);
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (!ink[j]) { if (named.has(area[j])) borders.add(area[j]); continue; }
        if (!walls[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (borders.size >= 2) for (const i of piece) walls[i] = 1;
  }
}

/** A window is at most this share of the long side wide (~3 m on a 1440 px sale plan). */
const MAX_WINDOW_SHARE = 0.15;
/** A window's glazing runs this share of the gap at least, along the wall; a door's swing only touches it. */
const GLAZING_SHARE = 0.6;
/** A window looks out: the paper outside lies within this share of the long side across the wall. */
const WINDOW_OUT_SHARE = 0.02;

/**
 * Keep the windows: a gap in a thick wall that thin lines run across, along the wall (its glazing),
 * stays shut. A doorway is a gap with nothing along it (a swing only touches its ends), so it stays
 * open and the doorway rules find it.
 */
function bridgeWindows(walls: Uint8Array, ink: Uint8Array, outside: Uint8Array, W: number, H: number) {
  const maxGap = Math.round(MAX_WINDOW_SHARE * Math.max(W, H));
  const reach = Math.max(4, Math.round(WINDOW_OUT_SHARE * Math.max(W, H)));
  const add: number[] = [];
  for (const alongX of [true, false]) {
    const A = alongX ? W : H, B = alongX ? H : W;
    const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
    for (let b = 0; b < B; b++) {
      let a = 0;
      while (a < A && !walls[at(a, b)]) a++;
      while (a < A) {
        while (a < A && walls[at(a, b)]) a++;
        const l = a - 1;
        while (a < A && !walls[at(a, b)]) a++;
        if (a >= A) break;
        const gap = a - l - 1;
        if (gap > maxGap) continue;
        let glazing = 0;
        for (let q = l + 1; q < a; q++) glazing += ink[at(q, b)];
        if (glazing < GLAZING_SHARE * gap) continue;
        // A counter's front in line with a wall's end runs along the gap too, but it is one line
        // and inside the home; a window is frame and glass, two lines or more, or it looks out.
        const glazed = (row: number) => {
          let n = 0;
          for (let q = l + 1; q < a; q++) n += ink[at(q, row)];
          return n >= GLAZING_SHARE * gap;
        };
        let lines = 0;
        for (let d = -reach, prev = false; d <= reach; d++) {
          const row = b + d;
          const on = row >= 0 && row < B && glazed(row);
          if (on && !prev) lines++;
          prev = on;
        }
        const mid = (l + a) >> 1;
        let looksOut = false;
        for (let d = 1; d <= reach && !looksOut; d++) {
          if (b - d >= 0 && outside[at(mid, b - d)]) looksOut = true;
          if (b + d < B && outside[at(mid, b + d)]) looksOut = true;
        }
        if (lines < 2 && !looksOut) continue;
        for (let q = l + 1; q < a; q++) add.push(at(q, b));
      }
    }
  }
  for (const i of add) walls[i] = 1;
}

/**
 * Thin ink on the building's outer face stays: an entrance drawn as one line, a window's outer
 * line, a wall too odd to fill. Without it the house is open to the paper. The outer face is the
 * ink the paper outside touches; furniture inside never does.
 */
function sealEnvelope(walls: Uint8Array, ink: Uint8Array, outside: Uint8Array, W: number, H: number) {
  for (let i = 0; i < W * H; i++) {
    if (!ink[i] || walls[i]) continue;
    const x = i % W, y = (i / W) | 0;
    if ((x > 0 && outside[i - 1]) || (x < W - 1 && outside[i + 1]) || (y > 0 && outside[i - W]) || (y < H - 1 && outside[i + W])) walls[i] = 1;
  }
}

/** The paper around the plan: white reached from the sheet's edge without crossing any ink. */
function paperOutside(ink: Uint8Array, W: number, H: number): Uint8Array {
  const outside = new Uint8Array(W * H);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!ink[i] && !outside[i]) { outside[i] = 1; stack.push(i); }
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }
  return outside;
}
