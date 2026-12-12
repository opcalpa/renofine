/**
 * Doors in a picture's walls (BACKLOG picture-import-hand-sketches-2026-10-19, point 3). A door
 * on a broker's plan or a sketch is a gap in a thick wall, the wall running on in line on both
 * sides; often its leaf and swing are drawn, often not. Read three ways:
 *
 * - a gap with its leaf and swing beside it is closed before the rooms grow, so a room does not
 *   run out through an open front door (Killinge's Syplats ran out of the house);
 * - a gap closed before the growth (a window's lines, a swing) with a room on each side is a door
 *   between them, never a window;
 * - an open gap two rooms meet in gets its door line straight across the wall, where the rooms'
 *   own meeting line runs aslant through the opening and lands on no wall.
 *
 * Pure: no DOM, no Node APIs.
 */
import { DOOR_MIN_PX, DOOR_MIN_THICKNESSES, MAX_GAP_SHARE, MAX_WALL_SHARE, WALL_SHARE, runs, swingBeside, type WindowGap } from './windowGaps.ts';

/** A door is at most this many wall thicknesses wide: wider is an opening in an open plan. */
const DOOR_MAX_THICKNESSES = 9;
/** How far back from a wall's end its thickness is read, px. */
const END_BACK_PX = 6;
/** A meeting line this close to a door found in the wall is that door's. */
const MEET_REACH_PX = 12;

/** A gap in a thick wall, with the box that fills it across the wall's band, px. */
export interface WallGap extends WindowGap {
  box: [number, number, number, number];
}

/** A door line between two rooms (indexes into the rooms), px. */
export interface DoorLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  a: number;
  b: number;
  /** See MeetLine.neck. */
  neck?: boolean;
  /** See WindowGap.doorway: an opening the walls leave, not a door anyone drew. */
  doorway?: boolean;
}

/**
 * Door-wide gaps in thick walls: a run of no ink between two ends of wall of the same thickness,
 * one of which carries on along the wall (the other may be a cross wall's face).
 */
export function wallGaps(ink: Uint8Array, W: number, H: number, widest?: { thicknesses: number; share: number }): WallGap[] {
  const S = Math.max(W, H);
  const thick = Math.max(3, Math.round(WALL_SHARE * S));
  const maxGap = Math.round((widest?.share ?? MAX_GAP_SHARE) * S);
  const maxWall = Math.round(MAX_WALL_SHARE * S);
  const runX = runs(ink, W, H, true), runY = runs(ink, W, H, false);
  const out: WallGap[] = [];
  const seen = new Set<string>();
  for (const alongX of [true, false]) {
    const A = alongX ? W : H, B = alongX ? H : W;
    const at = (a: number, b: number) => (alongX ? b * W + a : a * W + b);
    const along = alongX ? runX : runY, across = alongX ? runY : runX;
    for (let b = 0; b < B; b++) {
      let a = 0;
      while (a < A && !ink[at(a, b)]) a++;
      while (a < A) {
        while (a < A && ink[at(a, b)]) a++;
        const l = a - 1;
        while (a < A && !ink[at(a, b)]) a++;
        if (a >= A) break;
        const r = a, gap = r - l - 1;
        // The wall's thickness a few pixels back from its end: a fixture drawn against the wall's
        // end (a sink cabinet beside the bathroom door, Treor) makes the end pixel itself thick.
        const back = (p: number, dir: number) => {
          let t = across[at(p, b)];
          for (let k = 1; k <= END_BACK_PX && p + dir * k >= 0 && p + dir * k < A && ink[at(p + dir * k, b)]; k++) t = Math.min(t, across[at(p + dir * k, b)]);
          return t;
        };
        const tl = back(l, -1), tr = back(r, 1);
        if (tl < thick || tr < thick || tl > maxWall || tr > maxWall) continue;
        if (Math.abs(tl - tr) > Math.max(2, 0.5 * Math.min(tl, tr))) continue;
        const t = Math.max(tl, tr);
        if (gap < Math.max(DOOR_MIN_PX, DOOR_MIN_THICKNESSES * t) || gap > Math.min(maxGap, (widest?.thicknesses ?? DOOR_MAX_THICKNESSES) * t)) continue;
        if (along[at(l, b)] < 2 * t && along[at(r, b)] < 2 * t) continue;
        const band = (p: number) => {
          let lo = b, hi = b;
          while (lo > 0 && ink[at(p, lo - 1)]) lo--;
          while (hi < B - 1 && ink[at(p, hi + 1)]) hi++;
          return [lo, hi];
        };
        const [l0, l1] = band(l), [r0, r1] = band(r);
        const lo = Math.max(l0, r0), hi = Math.min(l1, r1);
        if (hi - lo + 1 < thick) continue;
        const key = `${alongX ? 'x' : 'y'}${l},${r},${lo},${hi}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const mid = (lo + hi) / 2, th = hi - lo + 1;
        out.push(
          alongX
            ? { x1: l + 1, y1: mid, x2: r, y2: mid, thickness: th, box: [l + 1, lo, r - 1, hi] }
            : { x1: mid, y1: l + 1, x2: mid, y2: r, thickness: th, box: [lo, l + 1, hi, r - 1] },
        );
      }
    }
  }
  return out;
}

/**
 * Close, in `ink`, the gaps whose door leaf and swing are drawn beside them. Returns the doors, and
 * the windows that share an opening with a door (the rest of the gap past the door's width).
 */
export function closeSwingDoors(ink: Uint8Array, W: number, H: number, marked: (x: number, y: number) => boolean): { doors: WindowGap[]; windows: WindowGap[] } {
  const doors: WindowGap[] = [], windows: WindowGap[] = [];
  for (const { box: [x0, y0, x1, y1], ...g } of wallGaps(ink, W, H)) {
    const swing = swingBeside(g, marked);
    if (!swing) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ink[y * W + x] = 1;
    const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
    const at = (t: number) => ({ x: g.x1 + ((g.x2 - g.x1) * t) / len, y: g.y1 + ((g.y2 - g.y1) * t) / len });
    const [d0, d1] = swing.hinge === 0 ? [0, swing.width] : [len - swing.width, len];
    const piece = (t0: number, t1: number): WindowGap => {
      const p = at(t0), q = at(t1);
      return { x1: p.x, y1: p.y, x2: q.x, y2: q.y, thickness: g.thickness };
    };
    doors.push(piece(d0, d1));
    const rest = swing.hinge === 0 ? piece(swing.width, len) : piece(0, len - swing.width);
    if (len - swing.width >= DOOR_MIN_PX) windows.push(rest);
  }
  return { doors, windows };
}

/**
 * What lies on the two sides of a gap: the first labelled pixel out from the wall's face on each
 * side (labels: room index + 1, negative outside, 0 none).
 */
function besides(g: WindowGap, labels: Int32Array, W: number, H: number): [number, number] {
  const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1) || 1;
  const nx = -(g.y2 - g.y1) / len, ny = (g.x2 - g.x1) / len;
  const mx = (g.x1 + g.x2) / 2, my = (g.y1 + g.y2) / 2;
  const side = (dir: number) => {
    for (let s = g.thickness / 2; s <= g.thickness / 2 + 8; s++) {
      const x = Math.round(mx + dir * s * nx), y = Math.round(my + dir * s * ny);
      if (x < 0 || y < 0 || x >= W || y >= H) return 0;
      const l = labels[y * W + x];
      if (l) return l;
    }
    return 0;
  };
  return [side(1), side(-1)];
}

/** The two rooms (indexes) on the sides of a gap, or null unless both sides are different rooms. */
export function roomsBeside(g: WindowGap, labels: Int32Array, W: number, H: number): [number, number] | null {
  const [a, b] = besides(g, labels, W, H);
  return a > 0 && b > 0 && a !== b ? [a - 1, b - 1] : null;
}

/**
 * A shut doorway that still parts something: two rooms, or a room and the outside (the front door: Gotlandsgatan's
 * kapprum ran out to the stairwell when its door was opened again, 27 nov). Only a gap with no room on either side,
 * or the same floor on both, cut a floor off into nothing.
 */
export function stillParts(g: WindowGap, labels: Int32Array, W: number, H: number, outside: number): boolean {
  const [a, b] = besides(g, labels, W, H);
  return a !== b && (a > 0 || b > 0) && (a > 0 || a === outside) && (b > 0 || b === outside);
}

/**
 * Door lines straight across the walls. A closed window gap with a room on each side is a door
 * between them; a door closed before the growth (its swing drawn) is a door wherever it has a
 * room on one side at least (-1 for outside); and each open gap two rooms meet in replaces the
 * rooms' own aslant meeting line there. Returns the doors, and which window gaps were doors.
 */
export function doorsInWalls(
  glass: WindowGap[],
  shut: WindowGap[],
  ink: Uint8Array,
  labels: Int32Array,
  W: number,
  H: number,
  meets: DoorLine[],
): { doors: DoorLine[]; between: Set<WindowGap> } {
  const between = new Set<WindowGap>();
  const found: DoorLine[] = [];
  const line = (g: WindowGap, a: number, b: number): DoorLine => ({ x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, a, b });
  for (const g of glass) {
    const ab = roomsBeside(g, labels, W, H);
    if (!ab) continue;
    between.add(g);
    found.push(line(g, ab[0], ab[1]));
  }
  for (const g of shut) {
    const [a, b] = besides(g, labels, W, H);
    if (a <= 0 && b <= 0) continue;
    const door = a > 0 && b > 0 ? line(g, a - 1, b - 1) : line(g, Math.max(a, b) - 1, -1);
    found.push(g.doorway ? { ...door, doorway: true } : door);
  }
  for (const g of wallGaps(ink, W, H)) {
    const ab = roomsBeside(g, labels, W, H);
    if (ab) found.push(line(g, ab[0], ab[1]));
  }
  const pair = (d: DoorLine) => (d.a < d.b ? `${d.a}|${d.b}` : `${d.b}|${d.a}`);
  const near = (m: DoorLine, d: DoorLine) => {
    // The rooms' meeting line runs through the same opening: within a door's width of its middle.
    const reach = Math.max(Math.hypot(d.x2 - d.x1, d.y2 - d.y1), MEET_REACH_PX);
    return Math.hypot((m.x1 + m.x2) / 2 - (d.x1 + d.x2) / 2, (m.y1 + m.y2) / 2 - (d.y1 + d.y2) / 2) <= reach;
  };
  const kept = meets.filter((m) => !found.some((d) => pair(d) === pair(m) && near(m, d)));
  return { doors: [...kept, ...found], between };
}

/** A doorway a room leaks through is at most this many wall thicknesses wide (a door, not an opening). */
const LEAK_MAX_THICKNESSES = 7;

/**
 * Doorways with the same room on both sides: the room grew out through its own open door. Only a
 * door's width; a wider opening with one room around it is an open plan.
 */
export function leakedDoors(ink: Uint8Array, labels: Int32Array, W: number, H: number): WallGap[] {
  return wallGaps(ink, W, H).filter((g) => {
    if (Math.hypot(g.x2 - g.x1, g.y2 - g.y1) > LEAK_MAX_THICKNESSES * g.thickness) return false;
    const [a, b] = besides(g, labels, W, H);
    return a > 0 && a === b;
  });
}

/**
 * Every door-wide gap in the walls (BACKLOG picture-import-broker-plan-corridor-kitchen-2026-10-25):
 * on a printed plan a door stops a room's growth, so the hall behind it is its own room instead of
 * the part of whichever room reached it first. Wider openings are open plan and stay open.
 */
export function doorways(ink: Uint8Array, W: number, H: number): WallGap[] {
  return wallGaps(ink, W, H).filter((g) => Math.hypot(g.x2 - g.x1, g.y2 - g.y1) <= LEAK_MAX_THICKNESSES * g.thickness);
}

/** An opening between two wall ends in line is at most this share of the sheet's long side: wider is two walls of one room. */
const OPENING_MAX_SHARE = 0.18;

/**
 * Two rooms that meet on open floor meet in the wall's line (CLAUDE.md "Köket är ett eget rum": a wall end parts it
 * off). The growth lets them meet wherever the two fronts happened to run into each other: Gotlandsgatan's kitchen
 * ran 25 cm out past the wall ends toward the living room, so the stubs stood inside the kitchen and became no wall
 * (12 dec). Where a room has grown out through an opening between two wall ends and meets another room beyond it,
 * the floor beyond the wall's line goes to that room. One room on both sides and nobody else beyond is open plan,
 * and is left. `seedAt`: the pixel each label (seed index + 1) grew from. Returns the openings the rooms now meet in.
 */
export function meetAtWallEnds(label: Int32Array, ink: Uint8Array, W: number, H: number, seedAt: Map<number, number>): WallGap[] {
  const N = W * H;
  const met: WallGap[] = [];
  for (const g of wallGaps(ink, W, H, { thicknesses: Infinity, share: OPENING_MAX_SHARE })) {
    const [a, b] = besides(g, label, W, H);
    if (a <= 0 || a !== b) continue;
    const from = seedAt.get(a);
    if (from === undefined || label[from] !== a) continue;
    const [x0, y0, x1, y1] = g.box;
    const inBox = (i: number) => { const x = i % W, y = (i / W) | 0; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
    if (inBox(from)) continue;
    // The room's floor on its name's side of the wall's line.
    const near = new Uint8Array(N);
    const stack = [from];
    near[from] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= N || near[j] || label[j] !== a || inBox(j)) continue;
        near[j] = 1;
        stack.push(j);
      }
    }
    // What lies beyond, and the room it touches most.
    const beyond: number[] = [];
    const touch = new Map<number, number>();
    for (let i = 0; i < N; i++) {
      if (label[i] !== a || near[i] || inBox(i)) continue;
      beyond.push(i);
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= N) continue;
        const l = label[j];
        if (l > 0 && l !== a) touch.set(l, (touch.get(l) ?? 0) + 1);
      }
    }
    const to = [...touch.entries()].sort((p, q) => q[1] - p[1])[0]?.[0];
    if (!beyond.length || to === undefined) continue;
    for (const i of beyond) label[i] = to;
    met.push(g);
  }
  return met;
}
