/**
 * What the seeded growth (seeds.ts) does with its regions before they become rooms: a name
 * printed on furniture moves to the room around it, a closed area nobody named becomes a room
 * unless it is a room's furniture.
 *
 * Not done: merging two regions that share a name. Tried 19 Oct (one KITCHEN written twice in a
 * sketch's open kitchen): on a printed villa (B2) a bedroom that grew into the entrance met the
 * next "Sovrum" over a longer open stretch than the sketch's two kitchens did, and one bedroom
 * was lost. Two rooms with one name are common on Swedish plans; one room named twice is rare.
 *
 * Regions are a label per pixel: 0 unclaimed, OUTSIDE, else region id (seed index + 1, then
 * unnamed rooms after). Pure: no DOM, no Node APIs.
 */

import type { Point } from '../vectorPlan/rooms.ts';

export const OUTSIDE = -1;

/** A region's name: the seed it grew from (index into the seeds), or none for a room nobody named. */
export interface RegionName {
  name: string;
  unnamed: boolean;
  seed?: number;
  /** A piece cut off at a neck: the region id of the room it ran out from. */
  cutFrom?: number;
}

export function neighbours(i: number, W: number, H: number): number[] {
  const x = i % W, y = (i / W) | 0;
  return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
}

/**
 * A closed white area no seed reached is a room nobody named — a hall behind a
 * drawn door, the main room of a sketch where only the garage is written. Not:
 * the paper inside a drawn frame (spans most of the sheet), a wall's hollow
 * (narrow everywhere), furniture or a closet drawn inside one room (meets only
 * that room across the ink).
 */
export function findUnnamedRooms(
  label: Int32Array,
  wall: Uint8Array,
  dist: Float32Array,
  W: number,
  H: number,
  minPx: number,
  names: RegionName[]
) {
  const N = W * H, S = Math.max(W, H);
  // Each grown room's box: a closed area lying inside one is the room's furniture when the room
  // is on three of its four sides, or when it is drawn full of lines (a bed's pillows and sheet,
  // a sofa's cushions). A bed against the facade sees the outside across the wall, so the touch
  // test alone keeps it. An empty closet in the room's corner is a room.
  const named = names.length;
  const box = Array.from({ length: named + 1 }, () => ({ x0: W, y0: H, x1: -1, y1: -1 }));
  for (let i = 0; i < N; i++) {
    const l = label[i];
    if (l <= 0 || l > named) continue;
    const b = box[l], x = i % W, y = (i / W) | 0;
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  const seen = new Uint8Array(N);
  const stack = new Int32Array(N);
  for (let s0 = 0; s0 < N; s0++) {
    if (seen[s0] || wall[s0] || label[s0]) continue;
    let sp = 0, border = false;
    const px: number[] = [];
    stack[sp++] = s0;
    seen[s0] = 1;
    while (sp) {
      const i = stack[--sp];
      px.push(i);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
      for (const j of neighbours(i, W, H)) if (j >= 0 && !seen[j] && !wall[j] && !label[j]) {
        seen[j] = 1;
        stack[sp++] = j;
      }
    }
    if (border || px.length < minPx) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, open = 0;
    for (const i of px) {
      const x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      open = Math.max(open, dist[i]);
    }
    if (x1 - x0 > 0.75 * W && y1 - y0 > 0.75 * H) continue;
    if (open < 0.015 * S) continue;
    const touch = touchesAcrossInk(px, label, wall, W, H, Math.max(4, Math.round(0.025 * S)));
    if (touch.size <= 1 && !touch.has(OUTSIDE)) continue;
    const sides = sidesAcrossInk(px, label, wall, W, H, Math.max(4, Math.round(0.025 * S)));
    const drawnIn = inkInside(wall, W, x0, y0, x1, y1) >= FURNITURE_INK;
    const host = [...touch].find(
      (l) =>
        l > 0 && l <= named && box[l].x0 <= x0 && box[l].x1 >= x1 && box[l].y0 <= y0 && box[l].y1 >= y1 &&
        (drawnIn || sides.filter((v) => v === l).length >= 3),
    );
    if (host) {
      for (const i of px) label[i] = host;
      continue;
    }
    names.push({ name: '', unnamed: true });
    for (const i of px) label[i] = names.length;
  }
}

/** The regions a set of floor pixels sees across the ink around it, looking up to `reach` pixels through it. */
function touchesAcrossInk(px: number[], label: Int32Array, wall: Uint8Array, W: number, H: number, reach: number): Set<number> {
  const touch = new Set<number>();
  for (const i of px) {
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx0 = x + dx, yy0 = y + dy;
      if (xx0 < 0 || yy0 < 0 || xx0 >= W || yy0 >= H || !wall[yy0 * W + xx0]) continue;
      for (let k = 2; k <= reach; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) {
          touch.add(OUTSIDE);
          break;
        }
        const j = yy * W + xx;
        if (wall[j]) continue;
        if (label[j] !== label[i]) touch.add(label[j]);
        break;
      }
    }
  }
  return touch;
}

/** Share of ink inside an area's box, its edges left out: furniture is drawn full of lines, a closet is empty. */
const FURNITURE_INK = 0.06;
function inkInside(wall: Uint8Array, W: number, x0: number, y0: number, x1: number, y1: number): number {
  let ink = 0, n = 0;
  for (let y = y0 + 2; y <= y1 - 2; y++) for (let x = x0 + 2; x <= x1 - 2; x++) {
    n++;
    if (wall[y * W + x]) ink++;
  }
  return n ? ink / n : 0;
}

/** Per side of an area (right, left, down, up): the region most of that side sees across the ink. */
function sidesAcrossInk(px: number[], label: Int32Array, wall: Uint8Array, W: number, H: number, reach: number): number[] {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.map(([dx, dy]) => {
    const votes = new Map<number, number>();
    for (const i of px) {
      const x = i % W, y = (i / W) | 0;
      const xx0 = x + dx, yy0 = y + dy;
      if (xx0 < 0 || yy0 < 0 || xx0 >= W || yy0 >= H || !wall[yy0 * W + xx0]) continue;
      // A ray still in ink at `reach` saw nothing and does not vote; one leaving the sheet saw the outside.
      let hit: number | null = null;
      for (let k = 2; k <= reach; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) {
          hit = OUTSIDE;
          break;
        }
        const j = yy * W + xx;
        if (wall[j]) continue;
        hit = label[j];
        break;
      }
      // Its own floor again (across a pillow line) or unclaimed white (inside other furniture) says nothing.
      if (hit !== null && hit !== 0 && hit !== label[i]) votes.set(hit, (votes.get(hit) ?? 0) + 1);
    }
    return [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  });
}

/**
 * Named regions that are a pocket inside ONE other named region (all they see across their ink
 * is that region, on three sides at least, and it is at least four times their size): for each, the pixel of the
 * surrounding region nearest the pocket's middle, where its seed starts again. Keyed by region id.
 */
export function seedsOutOfPockets(label: Int32Array, wall: Uint8Array, W: number, H: number, named: number): Map<number, number> {
  const N = W * H, S = Math.max(W, H);
  const pixels: number[][] = Array.from({ length: named }, () => []);
  for (let i = 0; i < N; i++) if (label[i] > 0 && label[i] <= named) pixels[label[i] - 1].push(i);
  const reach = Math.max(4, Math.round(0.025 * S));
  const moved = new Map<number, number>();
  pixels.forEach((px, k) => {
    if (!px.length) return;
    const touch = [...touchesAcrossInk(px, label, wall, W, H, reach)].filter((l) => l !== 0);
    if (touch.length !== 1 || touch[0] <= 0 || touch[0] > named || pixels[touch[0] - 1].length < 4 * px.length) return;
    const host = touch[0];
    // Furniture stands in the room: the room on three sides at least (a WC bowl whose room
    // nobody reached sees unclaimed floor around it, and its name must not jump the wall).
    if (sidesAcrossInk(px, label, wall, W, H, reach).filter((l) => l === host).length < 3) return;
    const cx = px.reduce((a, i) => a + (i % W), 0) / px.length, cy = px.reduce((a, i) => a + ((i / W) | 0), 0) / px.length;
    let best = -1, bd = Infinity;
    for (const i of pixels[host - 1]) {
      const d = (i % W - cx) ** 2 + (((i / W) | 0) - cy) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) moved.set(k + 1, best);
  });
  return moved;
}

/**
 * A name printed on a fixture in a room nobody reached (WC written in the bowl of a WC whose
 * floor no growth entered, the room being too small to count on its own): the name grows into
 * that unclaimed floor. Only for a pocket (at most `pocketPx`, a fixture's size: a room that
 * grew to a room's size and sees white beyond a window band is not one), when most of what it
 * sees across its ink is unclaimed, and the unclaimed floor is closed (it does not reach the
 * sheet's edge) and no larger than `maxPx`.
 */
export function growPocketsIntoUnclaimed(label: Int32Array, wall: Uint8Array, W: number, H: number, named: number, pocketPx: number, maxPx: number) {
  const N = W * H, S = Math.max(W, H);
  const reach = Math.max(4, Math.round(0.025 * S));
  const pixels: number[][] = Array.from({ length: named }, () => []);
  for (let i = 0; i < N; i++) if (label[i] > 0 && label[i] <= named) pixels[label[i] - 1].push(i);
  pixels.forEach((px, k) => {
    if (!px.length || px.length > pocketPx) return;
    const id = k + 1;
    const free: number[] = [];
    let seen = 0;
    for (const i of px) {
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x0 = x + dx, y0 = y + dy;
        if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H || !wall[y0 * W + x0]) continue;
        for (let s = 2; s <= reach; s++) {
          const xx = x + dx * s, yy = y + dy * s;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) break;
          const j = yy * W + xx;
          if (wall[j]) continue;
          if (label[j] !== id) {
            seen++;
            if (label[j] === 0) free.push(j);
          }
          break;
        }
      }
    }
    if (!seen || free.length * 2 < seen) return;
    // The unclaimed floor those rays reach, as one closed piece.
    const take: number[] = [];
    const mark = new Uint8Array(N);
    const stack = free.filter((j) => !mark[j] && (mark[j] = 1));
    let open = false;
    while (stack.length && take.length <= maxPx) {
      const i = stack.pop()!;
      take.push(i);
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) open = true;
      for (const j of neighbours(i, W, H)) if (j >= 0 && !mark[j] && !wall[j] && label[j] === 0) {
        mark[j] = 1;
        stack.push(j);
      }
    }
    if (open || take.length > maxPx) return;
    for (const i of take) label[i] = id;
  });
}

/**
 * A name printed on furniture ("Informal living" across the island, "Sovrum" on the bed) grows
 * only the pocket inside the drawn piece, and the room around it ends up unnamed. A named region
 * that sees nothing but one larger unnamed region across its ink lies inside it: the name moves
 * to the room, and the pocket becomes its floor (furniture stands on the floor).
 */
export function liftNamesOffFurniture(label: Int32Array, wall: Uint8Array, W: number, H: number, names: RegionName[]) {
  const N = W * H, S = Math.max(W, H);
  const pixels: number[][] = names.map(() => []);
  for (let i = 0; i < N; i++) if (label[i] > 0) pixels[label[i] - 1].push(i);
  const reach = Math.max(4, Math.round(0.025 * S));
  names.forEach((n, k) => {
    if (n.unnamed || !pixels[k].length) return;
    // Unclaimed white (0) is a pocket in other furniture; it says nothing about where the room is.
    const touch = [...touchesAcrossInk(pixels[k], label, wall, W, H, reach)].filter((l) => l !== 0);
    if (touch.length !== 1) return;
    const u = touch[0];
    if (u <= 0 || !names[u - 1].unnamed || pixels[u - 1].length < 2 * pixels[k].length) return;
    names[u - 1] = { name: n.name, unnamed: false, seed: n.seed };
    names[k] = { name: n.name, unnamed: true };
    for (const i of pixels[k]) label[i] = u;
    pixels[u - 1].push(...pixels[k]);
    pixels[k] = [];
  });
}

/** Points grouped into runs: points further apart than `gap` are another run. */
export function clusters(pts: Point[], gap: number): Point[][] {
  const out: Point[][] = [];
  const left = new Set(pts.map((_, i) => i));
  const cell = (p: Point) => `${Math.floor(p.x / gap)},${Math.floor(p.y / gap)}`;
  const grid = new Map<string, number[]>();
  pts.forEach((p, i) => {
    const k = cell(p);
    const g = grid.get(k);
    if (g) g.push(i);
    else grid.set(k, [i]);
  });
  for (const s of pts.keys()) {
    if (!left.has(s)) continue;
    left.delete(s);
    const run = [pts[s]];
    const queue = [s];
    while (queue.length) {
      const i = queue.pop()!;
      const cx = Math.floor(pts[i].x / gap), cy = Math.floor(pts[i].y / gap);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (!left.has(j) || Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y) > gap) continue;
          left.delete(j);
          run.push(pts[j]);
          queue.push(j);
        }
      }
    }
    out.push(run);
  }
  return out;
}

/**
 * Cut region `id` at the necks around its seed: the floor reachable from the seed without
 * passing anywhere narrower than 2·neckPx (a door), widened back by the neck's half, keeps the
 * name; each other piece of the region of at least minPiecePx becomes an unnamed room (a hall
 * the room ran out into through its door). Smaller pieces (behind a bed, beside a wardrobe)
 * stay with the room, and no cut is made that leaves the name under minKeepPx.
 */
export function splitAtNecks(
  label: Int32Array,
  dist: Float32Array,
  W: number,
  H: number,
  id: number,
  seedAt: number,
  neckPx: number,
  minPiecePx: number,
  minKeepPx: number,
  names: RegionName[],
) {
  const N = W * H;
  // Start from the seed, or the most open floor of the region near it.
  let start = seedAt;
  if (label[start] !== id || dist[start] <= neckPx) {
    let best = -1, bd = Infinity;
    const sx = seedAt % W, sy = (seedAt / W) | 0;
    for (let i = 0; i < N; i++) {
      if (label[i] !== id || dist[i] <= neckPx) continue;
      const d = (i % W - sx) ** 2 + (((i / W) | 0) - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return;
    start = best;
  }
  // The core: open floor reachable from the seed.
  const keep = new Int32Array(N).fill(-1);
  const queue: number[] = [start];
  keep[start] = 0;
  for (let q = 0; q < queue.length; q++) {
    for (const j of neighbours(queue[q], W, H)) {
      if (j >= 0 && keep[j] < 0 && label[j] === id && dist[j] > neckPx) {
        keep[j] = 0;
        queue.push(j);
      }
    }
  }
  // Widened back over the region by the neck's half, step by step.
  let front = queue;
  for (let step = 1; step <= Math.ceil(neckPx); step++) {
    const next: number[] = [];
    for (const i of front) for (const j of neighbours(i, W, H)) {
      if (j >= 0 && keep[j] < 0 && label[j] === id) {
        keep[j] = step;
        next.push(j);
      }
    }
    front = next;
  }
  // What is left: pieces.
  const seen = new Uint8Array(N);
  const pieces: number[][] = [];
  let total = 0;
  for (let i = 0; i < N; i++) if (label[i] === id) total++;
  for (let s0 = 0; s0 < N; s0++) {
    if (label[s0] !== id || keep[s0] >= 0 || seen[s0]) continue;
    const piece: number[] = [s0];
    seen[s0] = 1;
    for (let q = 0; q < piece.length; q++) {
      for (const j of neighbours(piece[q], W, H)) {
        if (j >= 0 && !seen[j] && label[j] === id && keep[j] < 0) {
          seen[j] = 1;
          piece.push(j);
        }
      }
    }
    if (piece.length >= minPiecePx) pieces.push(piece);
  }
  // A seed in a pocket (between furniture) keeps almost nothing: then the cut is wrong, not the room.
  if (total - pieces.reduce((a, p) => a + p.length, 0) < minKeepPx) return;
  for (const piece of pieces) {
    names.push({ name: '', unnamed: true, cutFrom: id });
    for (const i of piece) label[i] = names.length;
  }
}
