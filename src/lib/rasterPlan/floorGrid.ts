/**
 * Tiles drawn on a floor (a bathroom's klinker, a kitchen's grid): thin lines repeated at one
 * spacing. On a rendered sale plan they cut the bathroom into a hundred 15 cm pockets, so a
 * room grown from its name stays 0.4 m². They are a floor pattern, not walls: taken out of the
 * ink before the rooms grow, the way vectorPlan/hatch.ts takes hatching out of the lines.
 *
 * A pixel is grid when it lies on a thin line (at most THIN px across) and at least MIN_OTHERS
 * other thin lines run parallel to it at whole multiples of one spacing, within four steps on
 * either side. A wall is thick; a window symbol has three or four lines, never five; a word's
 * strokes do not repeat at one spacing.
 *
 * Pure: no DOM, no Node APIs.
 */

/** A grid line is this thin, px (a 0.1 mm line at 100 dpi, with antialiasing). */
const THIN = 2;
/** Parallel lines at the same spacing needed besides this one: five lines in a row at least. */
const MIN_OTHERS = 4;
/** A grid line runs straight along its axis for at least this many px. */
const MIN_RUN = 5;
/** The closest spacing taken for tiles, px. */
const MIN_SPACING = 3;

/**
 * Clear the floor grid out of `ink` (1 = ink) in place. `maxSpacing` is the widest tile in px
 * (a 30 cm tile at the sheet's scale). Returns how many pixels were cleared.
 */
export function removeFloorGrid(ink: Uint8Array, W: number, H: number, maxSpacing: number): number {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && ink[y * W + x] === 1;
  // Thin across: the run of ink through (x, y) along (dx, dy) is at most THIN long.
  const thinAcross = (x: number, y: number, dx: number, dy: number) => {
    if (!at(x, y)) return false;
    let n = 1;
    for (let s = 1; s <= THIN && at(x + dx * s, y + dy * s); s++) n++;
    for (let s = 1; s <= THIN && at(x - dx * s, y - dy * s); s++) n++;
    return n <= THIN;
  };
  // Along the line (perpendicular to (dx, dy)) the ink runs on: a tile edge is straight and
  // long, a diagonal hatch line (a cut wall's hatching) crosses each row in a pixel or two.
  const runAlong = (x: number, y: number, dx: number, dy: number) => {
    let n = 1;
    for (let s = 1; s <= MIN_RUN && at(x + dy * s, y + dx * s); s++) n++;
    for (let s = 1; s <= MIN_RUN && at(x - dy * s, y - dx * s); s++) n++;
    return n;
  };
  // A thin straight line through (x, y) lying along the axis perpendicular to (dx, dy), within a pixel.
  const lineAt = (x: number, y: number, dx: number, dy: number) => thinAcross(x, y, dx, dy) && runAlong(x, y, dx, dy) >= MIN_RUN;
  const lineNear = (x: number, y: number, dx: number, dy: number) =>
    lineAt(x, y, dx, dy) || lineAt(x + dx, y + dy, dx, dy) || lineAt(x - dx, y - dy, dx, dy);
  const repeats = (x: number, y: number, dx: number, dy: number) => {
    if (!thinAcross(x, y, dx, dy) || runAlong(x, y, dx, dy) < MIN_RUN) return false;
    for (let p = MIN_SPACING; p <= maxSpacing; p++) {
      let others = 0;
      for (let k = -4; k <= 4 && others < MIN_OTHERS; k++) if (k && lineNear(x + dx * k * p, y + dy * k * p, dx, dy)) others++;
      if (others >= MIN_OTHERS) return true;
    }
    return false;
  };
  const clear: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!ink[y * W + x]) continue;
      // A horizontal grid line is thin vertically and repeats vertically; a vertical one the other way.
      if (repeats(x, y, 0, 1) || repeats(x, y, 1, 0)) clear.push(y * W + x);
    }
  const gone = new Uint8Array(W * H);
  for (const i of clear) gone[i] = 1;
  // Where a horizontal and a vertical grid line cross, the pixel is thick both ways: it goes
  // with the lines on either side of it.
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (ink[i] && !gone[i] && ((gone[i - 1] && gone[i + 1]) || (gone[i - W] && gone[i + W]))) clear.push(i);
    }
  for (const i of clear) ink[i] = 0;
  return clear.length;
}
