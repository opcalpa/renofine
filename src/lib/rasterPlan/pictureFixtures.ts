/**
 * Furnishings on a picture (BACKLOG picture-import-broker-plan-corridor-kitchen-2026-10-25): the
 * kitchen counter, the wardrobe, the WC and the basin a broker draws in the thin pen. The rooms
 * grew under them (hollowWalls.ts `dropThinInk`); here each closed thin outline inside a room
 * becomes a box, and `classifyFixtures` says what it is from its size and its room, as it does for
 * a PDF's line work. The shape decides, never a letter: an unknown box is an "Objekt" to rename.
 *
 * A closed outline is a white pocket in the drawing with every line drawn: an area much smaller
 * than its room, inside it. A pocket inside a pocket is a basin's bowl, a hob's ring or an oven's
 * door (`inner`); a tiny one is a drain.
 *
 * Pure: no DOM, no Node APIs.
 */
import type { Fixture } from '../vectorPlan/fixtureShapes.ts';

/** A furnishing is at least this big on its short side, mm (a basin is ~350). */
const MIN_SIDE_MM = 250;
/** …and at most this long, mm (a kitchen run's cabinet, a wardrobe row). */
const MAX_SIDE_MM = 3600;
/** A pocket smaller than this is a drain or a letter's hole, mm². */
const DRAIN_MM2 = 150 * 150;
/** A pocket at least this share of its room is floor cut off by a line, not furniture. */
const MAX_ROOM_SHARE = 0.3;
/** A side this close to a wall stands against it, mm. */
const AGAINST_MM = 120;
/** Filling less of its box than this, the outline has curves: sanitary ware. */
const ROUNDED_FILL = 0.82;
/** Ink inside an outline on this share of its box at least: something is drawn in it. */
const MARK_SHARE = 0.01;
/** Ink within this many px of one line is that line (dashes), not something drawn in the outline. */
const LINE_BAND_PX = 3;
/** A kitchen module, mm. */
const UNIT_MM = 600;
/** Longer than this, an outline is a run (a counter): what is set in it is read on its own, mm. */
const LONG_RUN_MM = 1200;

interface Pocket {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  size: number;
  room: number;
  outside: boolean;
}

/**
 * Fixtures in mm. `drawn` is every line the picture draws (faint ones too), `labels` the grown
 * rooms (room index + 1, 0 for ink, negative outside), `k` mm per pixel.
 */
export function pictureFixtures(drawn: Uint8Array, labels: Int32Array, W: number, H: number, k: number, roomSize: number[]): Fixture[] {
  const N = W * H;
  const area = new Int32Array(N);
  const pockets: Pocket[] = [];
  const stack: number[] = [];
  for (let s = 0; s < N; s++) {
    if (drawn[s] || area[s]) continue;
    const p: Pocket = { x0: W, y0: H, x1: 0, y1: 0, size: 0, room: -1, outside: false };
    const votes = new Map<number, number>();
    let outside = false;
    area[s] = pockets.length + 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i / W) | 0;
      p.size++;
      if (x < p.x0) p.x0 = x;
      if (x > p.x1) p.x1 = x;
      if (y < p.y0) p.y0 = y;
      if (y > p.y1) p.y1 = y;
      const l = labels[i];
      if (l < 0) outside = true;
      else if (l > 0) votes.set(l, (votes.get(l) ?? 0) + 1);
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j >= 0 && !drawn[j] && !area[j]) { area[j] = pockets.length + 1; stack.push(j); }
      }
    }
    const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!outside && top) p.room = top[0] - 1;
    p.outside = outside;
    pockets.push(p);
  }
  const out: Fixture[] = [];
  const isFurniture = (p: Pocket) => {
    if (p.room < 0) return false;
    const w = (p.x1 - p.x0 + 1) * k, h = (p.y1 - p.y0 + 1) * k;
    if (Math.min(w, h) < MIN_SIDE_MM || Math.max(w, h) > MAX_SIDE_MM) return false;
    return p.size < MAX_ROOM_SHARE * (roomSize[p.room] ?? 0);
  };
  const furniture = pockets.filter(isFurniture);
  const inside = (a: Pocket, b: Pocket) => a !== b && a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
  // An outline drawn inside another (a basin in its cabinet, a hob in the counter) is part of it.
  const outer = furniture.filter((p) => !furniture.some((q) => inside(p, q)));
  const against = (p: Pocket) => {
    const reach = Math.max(2, Math.round(AGAINST_MM / k));
    // A side against a wall: past it, within reach, the rooms' floor stops (ink or outside) along most of the side.
    const side = (xs: number[], ys: number[]) => {
      let hit = 0;
      for (let n = 0; n < xs.length; n++) {
        const x = xs[n], y = ys[n];
        if (x < 0 || y < 0 || x >= W || y >= H || labels[y * W + x] <= 0) hit++;
      }
      return hit >= 0.6 * xs.length;
    };
    const span = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const xs = span(p.x0, p.x1), ys = span(p.y0, p.y1);
    return (
      side(xs, xs.map(() => p.y0 - reach)) || side(xs, xs.map(() => p.y1 + reach)) ||
      side(ys.map(() => p.x0 - reach), ys) || side(ys.map(() => p.x1 + reach), ys)
    );
  };
  // Something drawn inside the outline: a letter (K/F, G), a basin's bowl, a hob's rings.
  // A dashed line through it (the cupboards overhead) is no mark: its ink lies in one thin band.
  const marked = (p: Pocket) => {
    let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let y = p.y0 + 2; y <= p.y1 - 2; y++) for (let x = p.x0 + 2; x <= p.x1 - 2; x++) {
      if (!drawn[y * W + x]) continue;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (n < MARK_SHARE * (p.x1 - p.x0 + 1) * (p.y1 - p.y0 + 1)) return false;
    return Math.min(x1 - x0, y1 - y0) > LINE_BAND_PX;
  };
  const box = (p: Pocket, within: Pocket[], inner: boolean): Fixture => {
    const w = (p.x1 - p.x0 + 1) * k, h = (p.y1 - p.y0 + 1) * k;
    return {
      x: ((p.x0 + p.x1 + 1) / 2) * k,
      y: ((p.y0 + p.y1 + 1) / 2) * k,
      w,
      h,
      rotationDeg: w >= h ? 0 : 90,
      layer: '',
      room: p.room,
      againstWall: against(p),
      inner,
      drains: within.filter((q) => q.size * k * k < DRAIN_MM2).length,
      rounded: p.size / ((p.x1 - p.x0 + 1) * (p.y1 - p.y0 + 1)) < ROUNDED_FILL,
      picture: true,
    };
  };
  for (const p of outer) {
    const w = (p.x1 - p.x0 + 1) * k, h = (p.y1 - p.y0 + 1) * k;
    const within = pockets.filter((q) => inside(q, p));
    // A long run (a counter) is its units and what is set in it: a sink's bowl is a fixture of its own.
    if (Math.max(w, h) > LONG_RUN_MM) {
      // The bowl is drawn smaller than its unit: placed as a unit the run's depth across, a module along.
      const alongX = w >= h;
      for (const q of within) {
        const qw = (q.x1 - q.x0 + 1) * k, qh = (q.y1 - q.y0 + 1) * k;
        if (Math.min(qw, qh) < MIN_SIDE_MM) continue;
        const f = box({ ...q, room: p.room }, pockets.filter((d) => inside(d, q)), true);
        const along = Math.max(alongX ? qw : qh, UNIT_MM);
        out.push({ ...f, ...(alongX ? { y: ((p.y0 + p.y1 + 1) / 2) * k, w: along, h } : { x: ((p.x0 + p.x1 + 1) / 2) * k, w, h: along }), drains: Math.max(1, f.drains), bowl: { x: f.x, y: f.y } });
      }
    }
    const bowl = bowlOf(p, within);
    out.push({ ...box(p, within, within.some((q) => q.size * k * k >= DRAIN_MM2) || marked(p)), ...(bowl ? { bowl: { x: bowl.x * k, y: bowl.y * k } } : {}) });
  }
  return [...out, ...hearths(pockets, labels, W, H, k)];
}

/** A bowl's pocket is at least this share of the counter's depth on its short side; a letter's hole is less. */
const BOWL_SHARE = 0.2;
/** Pockets closer than this share of the depth are one sink: its rim, its two bowls, what the tap cuts off. */
const BOWL_GAP_SHARE = 0.15;

/** The middle of the largest bowl drawn in a long outline, in px; null for a short one or one with nothing in it. */
function bowlOf(p: Pocket, within: Pocket[]): { x: number; y: number } | null {
  const w = p.x1 - p.x0 + 1, h = p.y1 - p.y0 + 1, depth = Math.min(w, h);
  if (Math.max(w, h) < 2 * depth) return null;
  const groups: { x0: number; y0: number; x1: number; y1: number; size: number }[] = [];
  for (const q of within) {
    const qw = q.x1 - q.x0 + 1, qh = q.y1 - q.y0 + 1;
    if (Math.min(qw, qh) < BOWL_SHARE * depth || Math.max(qw, qh) > 1.5 * depth) continue;
    let g = { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, size: q.size };
    const gap = BOWL_GAP_SHARE * depth;
    for (let i = groups.length - 1; i >= 0; i--) {
      const o = groups[i];
      if (o.x0 - g.x1 > gap || g.x0 - o.x1 > gap || o.y0 - g.y1 > gap || g.y0 - o.y1 > gap) continue;
      g = { x0: Math.min(g.x0, o.x0), y0: Math.min(g.y0, o.y0), x1: Math.max(g.x1, o.x1), y1: Math.max(g.y1, o.y1), size: g.size + o.size };
      groups.splice(i, 1);
    }
    groups.push(g);
  }
  const best = groups.sort((a, b) => b.size - a.size)[0];
  return best ? { x: (best.x0 + best.x1 + 1) / 2, y: (best.y0 + best.y1 + 1) / 2 } : null;
}

/** A fireplace's frame is at least this big on its short side, and at most this long, mm. */
const HEARTH_MIN_MM = 500;
const HEARTH_MAX_MM = 1800;
const fillOf = (p: Pocket) => p.size / ((p.x1 - p.x0 + 1) * (p.y1 - p.y0 + 1));

/**
 * An open fireplace drawn hollow (Treor's living room): the hollow walls swallowed it, so its pockets
 * lie in no room. Its sign is the hearth in perspective: inside a frame, a full rectangle (the
 * opening) against one side with two like trapezoids (the cheeks) beside it. Placed as the chimney
 * a broker draws black (solidBlocks), in the room beside it.
 */
function hearths(pockets: Pocket[], labels: Int32Array, W: number, H: number, k: number): Fixture[] {
  const out: Fixture[] = [];
  const inside = (a: Pocket, b: Pocket) => a !== b && a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
  for (const f of pockets) {
    if (f.room >= 0 || f.outside) continue;
    const w = (f.x1 - f.x0 + 1) * k, h = (f.y1 - f.y0 + 1) * k;
    if (Math.min(w, h) < HEARTH_MIN_MM || Math.max(w, h) > HEARTH_MAX_MM || Math.max(w, h) > 2.2 * Math.min(w, h)) continue;
    const within = pockets.filter((q) => inside(q, f) && q.size * k * k >= DRAIN_MM2);
    const opening = within.filter((q) => fillOf(q) >= 0.95);
    const cheeks = within.filter((q) => fillOf(q) >= 0.6 && fillOf(q) < 0.9);
    if (opening.length !== 1 || cheeks.length < 2) continue;
    const o = opening[0];
    const touch = 3;
    const onSide = o.y0 - f.y0 <= touch || f.y1 - o.y1 <= touch || o.x0 - f.x0 <= touch || f.x1 - o.x1 <= touch;
    const alike = cheeks.some((a) => cheeks.some((b) => a !== b && Math.abs(a.size - b.size) <= 0.15 * Math.max(a.size, b.size)));
    if (!onSide || !alike) continue;
    // The room it stands in: the floor most of the way round the frame, a wall's reach out.
    const reach = Math.max(2, Math.round(AGAINST_MM / k));
    const votes = new Map<number, number>();
    for (let x = f.x0 - reach; x <= f.x1 + reach; x++) for (let y = f.y0 - reach; y <= f.y1 + reach; y++) {
      if (x < 0 || y < 0 || x >= W || y >= H || (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1)) continue;
      const l = labels[y * W + x];
      if (l > 0) votes.set(l, (votes.get(l) ?? 0) + 1);
    }
    const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) continue;
    out.push({
      x: ((f.x0 + f.x1 + 1) / 2) * k,
      y: ((f.y0 + f.y1 + 1) / 2) * k,
      w,
      h,
      rotationDeg: 0,
      layer: '',
      room: top[0] - 1,
      againstWall: true,
      inner: true,
      drains: 0,
      rounded: false,
      picture: true,
      part: { kind: 'chimney', across: w, along: h, rotationDeg: 0 },
    });
  }
  return out;
}

/** Lighter than this (0–255) is paper: a line drawn faint still closes an outline. */
const FAINT_LINE = 215;

/** Every line the picture draws, faint ones too, from its grey. */
export function drawnLines(gray: Uint8Array, threshold: number): Uint8Array {
  const level = Math.max(FAINT_LINE, threshold);
  return gray.map((g) => (g < level ? 1 : 0));
}

/** Pixels per grown room (labels: room index + 1). */
export function roomSizes(labels: Int32Array, rooms: number): number[] {
  const size = new Array<number>(rooms).fill(0);
  for (const l of labels) if (l > 0 && l <= rooms) size[l - 1]++;
  return size;
}
