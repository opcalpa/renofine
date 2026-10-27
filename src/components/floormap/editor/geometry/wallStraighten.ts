/**
 * Räta en sned vägg (Cowork F612, 27 okt): a wall a degree or two off the plan's own
 * square, as a read picture leaves it (5 px on 300). The plan's square is read from its
 * walls, length weighted, so a whole plan drawn turned is square to itself and nothing in
 * it is slanted. A slanted wall is set onto that square with the walls in line with it
 * (straightRun); its corners move straight across it, so a wall meeting it at a right
 * angle only grows or shrinks.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld, worldToMm } from '../core/units';

type Point = { x: number; y: number };

/** Off the square by less than this is drawn straight. */
export const SLANT_MIN_DEG = 0.2;
/** Off by more than this is drawn on purpose (a bay, a turned wall). */
export const SLANT_MAX_DEG = 5;
/** The ends must lie this far off the straight line before it shows. */
const SLANT_MIN_OFFSET_MM = 5;
/** Shorter walls are too short to tell. */
const SLANT_MIN_LENGTH_MM = 300;
/** Walls within this of the square's angle make it. */
const SQUARE_WINDOW_DEG = 0.6;

const DEG = Math.PI / 180;
const lineOf = (w: FloorMapShape) => w.coordinates as LineCoordinates;
const isLine = (w: FloorMapShape) => typeof (w.coordinates as LineCoordinates | undefined)?.x1 === 'number';
const lengthOf = (c: LineCoordinates) => Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
/** A wall's angle folded into (-45, 45]: walls at right angles share it. */
const folded = (c: LineCoordinates) => {
  let a = Math.atan2(c.y2 - c.y1, c.x2 - c.x1) / DEG;
  a = ((a % 90) + 90) % 90;
  return a > 45 ? a - 90 : a;
};
const offSquare = (a: number, square: number) => {
  let d = a - square;
  if (d > 45) d -= 90;
  if (d <= -45) d += 90;
  return d;
};

/** The plan's square: the folded angle most wall length lies at. */
export function planSquare(walls: FloorMapShape[]): number {
  walls = walls.filter(isLine);
  const angles = walls.map((w) => ({ a: folded(lineOf(w)), L: lengthOf(lineOf(w)) })).filter((x) => x.L > 0);
  if (!angles.length) return 0;
  let best = { at: 0, weight: -1 };
  for (const { a } of angles) {
    const weight = angles.filter((o) => Math.abs(offSquare(o.a, a)) <= SQUARE_WINDOW_DEG).reduce((s, o) => s + o.L, 0);
    if (weight > best.weight + 1e-9) best = { at: a, weight };
  }
  const near = angles.filter((o) => Math.abs(offSquare(o.a, best.at)) <= SQUARE_WINDOW_DEG);
  const sum = near.reduce((s, o) => s + o.L, 0) || 1;
  return best.at + near.reduce((s, o) => s + offSquare(o.a, best.at) * o.L, 0) / sum;
}

export interface Slant {
  id: string;
  /** Degrees off the plan's square, signed. */
  deg: number;
}

/** The walls a little off the plan's square, most askew first. */
export function slantedWalls(walls: FloorMapShape[]): Slant[] {
  const square = planSquare(walls);
  const out: Slant[] = [];
  for (const w of walls.filter(isLine)) {
    const c = lineOf(w);
    const Lmm = worldToMm(lengthOf(c));
    if (Lmm < SLANT_MIN_LENGTH_MM) continue;
    const deg = offSquare(folded(c), square);
    if (Math.abs(deg) < SLANT_MIN_DEG || Math.abs(deg) > SLANT_MAX_DEG) continue;
    if (Lmm * Math.abs(Math.sin(deg * DEG)) < SLANT_MIN_OFFSET_MM) continue;
    out.push({ id: w.id, deg });
  }
  return out.sort((x, y) => Math.abs(y.deg) - Math.abs(x.deg));
}

/** Ends this close are one corner (wallGraph WALL_WELD_MM). */
const WELD_MM = 30;
/** A wall continuing the run this far aside of it is still the same line. */
const RUN_ASIDE_MM = 100;

export interface StraightRun {
  /** Every wall on the line, straight pieces too: they end on one line. */
  ids: string[];
  /** Each corner of the run, where it goes: straight across onto the run's line. */
  moves: { at: Point; to: Point }[];
}

/**
 * The run a slanted wall is part of, and where its corners go. Walls drawn in pieces on
 * one line (an import splits at every stem) are set straight together: one at a time,
 * each piece would tip the next. The line runs on the plan's square through the run's
 * middle, length weighted, so every corner moves straight across it, never along.
 */
export function straightRun(walls: FloorMapShape[], seedId: string): StraightRun | null {
  const lines = walls.filter(isLine);
  const seed = lines.find((w) => w.id === seedId);
  if (!seed) return null;
  const sq = planSquare(lines) * DEG;
  const u = { x: Math.cos(sq), y: Math.sin(sq) }, n = { x: -Math.sin(sq), y: Math.cos(sq) };
  const c0 = lineOf(seed);
  // Along u (the square's x) or along n: the axis the seed runs on.
  const alongU = Math.abs((c0.x2 - c0.x1) * u.x + (c0.y2 - c0.y1) * u.y) >= Math.abs((c0.x2 - c0.x1) * n.x + (c0.y2 - c0.y1) * n.y);
  const across = alongU ? n : u;
  const acrossOf = (p: Point) => p.x * across.x + p.y * across.y;
  const onAxis = (w: FloorMapShape) => {
    const c = lineOf(w);
    const L = lengthOf(c) || 1;
    const along = alongU ? u : n;
    return Math.abs(((c.x2 - c.x1) * along.x + (c.y2 - c.y1) * along.y) / L) >= Math.cos(SLANT_MAX_DEG * DEG);
  };
  const weld = mmToWorld(WELD_MM);
  const aside = mmToWorld(RUN_ASIDE_MM);
  const ends = (w: FloorMapShape) => {
    const c = lineOf(w);
    return [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }];
  };
  const mid = (w: FloorMapShape) => {
    const [a, b] = ends(w);
    return acrossOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  };
  const run = [seed];
  const level = mid(seed);
  for (let i = 0; i < run.length; i++) {
    for (const e of ends(run[i])) {
      for (const o of lines) {
        if (run.includes(o) || !onAxis(o) || Math.abs(mid(o) - level) > aside) continue;
        if (ends(o).some((f) => Math.hypot(f.x - e.x, f.y - e.y) < weld)) run.push(o);
      }
    }
  }
  const total = run.reduce((s, w) => s + lengthOf(lineOf(w)), 0) || 1;
  const target = run.reduce((s, w) => s + mid(w) * lengthOf(lineOf(w)), 0) / total;
  const moves: { at: Point; to: Point }[] = [];
  for (const p of run.flatMap(ends)) {
    if (moves.some((m) => Math.hypot(m.at.x - p.x, m.at.y - p.y) < weld)) continue;
    const by = target - acrossOf(p);
    if (Math.abs(by) < 1e-9) continue;
    moves.push({ at: p, to: { x: p.x + across.x * by, y: p.y + across.y * by } });
  }
  return { ids: run.map((w) => w.id), moves };
}
