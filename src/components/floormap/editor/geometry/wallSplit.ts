/**
 * Splitting a long wall where rooms meet it (phasing-existing-demolish-new, rest c).
 *
 * One wall often runs past several rooms: the bathroom's piece and the
 * kitchen's piece are the same line in the drawing. Tearing out "the kitchen
 * wall" must not take the bathroom's piece (and its door) with it, so the wall
 * is first cut where another wall meets it (a T: the wall between the two
 * rooms), and only the piece along the room gets the phase. The cut keeps the
 * line where it is: doors, windows and wall-hung objects move to the piece they
 * stand in, at the same spot, and the rooms see the same walls they saw.
 */

import type { FloorMapShape } from '../../types';
import type { Patch } from '../core/patches';
import { makeUpdatePatch } from '../core/patches';
import { mmToWorld, worldToMm } from '../core/units';
import { roomsBesideWall, wallSideOf, type WallSideKey } from './wallSides';
import { pieceTop, wallTopFields, wallTopOf } from './wallTop';

type Line = { x1: number; y1: number; x2: number; y2: number };

/** A piece shorter than this is no piece: two Ts this close are one cut. */
const MIN_PIECE_MM = 150;
/** How far off the centre line, beyond the wall's half thickness, another wall's end may stop and still meet it. */
const MEET_REACH_MM = 30;
/** A wall meeting at less than this angle continues the line; it is no T. */
const MIN_MEET_SIN = Math.sin((20 * Math.PI) / 180);

const lineOf = (wall: FloorMapShape): Line | null => {
  const c = wall.coordinates as Line;
  return typeof c?.x1 === 'number' ? c : null;
};

const onPlan = (s: FloorMapShape, planId: string | null) => !planId || !s.planId || s.planId === planId;

/** A T on the wall: where (0–1) and half the meeting wall's width (as a share of this wall's length). */
interface Cut {
  t: number;
  half: number;
}

function cutPoints(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null): Cut[] {
  const c = lineOf(wall);
  if (!c) return [];
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const L = Math.hypot(dx, dy);
  if (L === 0) return [];
  const reach = mmToWorld((wall.thicknessMM ?? 100) / 2 + MEET_REACH_MM);
  const minPiece = mmToWorld(MIN_PIECE_MM);
  const cuts: Cut[] = [];
  for (const other of shapes) {
    if (other.id === wall.id || other.type !== 'wall' || !onPlan(other, planId)) continue;
    const o = lineOf(other);
    if (!o) continue;
    const oL = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
    if (oL === 0) continue;
    const sin = Math.abs(dx * (o.y2 - o.y1) - dy * (o.x2 - o.x1)) / (L * oL);
    if (sin < MIN_MEET_SIN) continue;
    for (const p of [{ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }]) {
      const along = ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / L;
      const off = Math.abs((p.x - c.x1) * dy - (p.y - c.y1) * dx) / L;
      if (off > reach || along < minPiece || along > L - minPiece) continue;
      cuts.push({ t: along / L, half: mmToWorld((other.thicknessMM ?? 100) / 2) / sin / L });
    }
  }
  cuts.sort((a, b) => a.t - b.t);
  const merged: Cut[] = [];
  for (const cut of cuts) {
    const last = merged[merged.length - 1];
    if (!last || (cut.t - last.t) * L >= minPiece) merged.push(cut);
    else last.half = Math.max(last.half, cut.half);
  }
  return merged;
}

/** Where along the wall (0–1, sorted) other walls meet it in a T. */
export function wallCuts(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null): number[] {
  return cutPoints(wall, shapes, planId).map((c) => c.t);
}

/** A stretch of the wall along one room on one side. */
export interface WallSpan {
  /** From and to (0–1): the centre lines of the walls meeting it there, or the wall's ends. */
  t0: number;
  t1: number;
  /**
   * Where the stretch is cut off on its own: at the face of the meeting wall
   * on this stretch's side, so the junction stays with the wall that stays
   * and the piece that goes runs from that face to the corner.
   */
  cut0: number;
  cut1: number;
  side: WallSideKey;
  room: FloorMapShape | null;
}

const pieceOf = (wall: FloorMapShape, c: Line, t0: number, t1: number): FloorMapShape => ({
  ...wall,
  coordinates: {
    x1: c.x1 + (c.x2 - c.x1) * t0,
    y1: c.y1 + (c.y2 - c.y1) * t0,
    x2: c.x1 + (c.x2 - c.x1) * t1,
    y2: c.y1 + (c.y2 - c.y1) * t1,
  },
});

/** Each side's stretches, a stretch per room it runs along (pieces beside the same room are one stretch). */
export function wallSpans(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null): Record<WallSideKey, WallSpan[]> {
  const c = lineOf(wall);
  const out: Record<WallSideKey, WallSpan[]> = { front: [], back: [] };
  if (!c) return out;
  const bounds: Cut[] = [{ t: 0, half: 0 }, ...cutPoints(wall, shapes, planId), { t: 1, half: 0 }];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];
    const rooms = roomsBesideWall(pieceOf(wall, c, a.t, b.t), shapes, planId);
    for (const side of ['front', 'back'] as const) {
      const list = out[side];
      const last = list[list.length - 1];
      const room = rooms[side];
      if (last && (last.room?.id ?? null) === (room?.id ?? null)) {
        last.t1 = b.t;
        last.cut1 = b.t - b.half;
      } else list.push({ t0: a.t, t1: b.t, cut0: a.t + a.half, cut1: b.t - b.half, side, room });
    }
  }
  return out;
}

/**
 * The rooms a wall runs along, on either side, in order along it: what the selection row and the
 * right-click say ("Vägg mot Kök, Hall och Badrum"), so a wall longer than it looks is seen before
 * its type or thickness is changed (blind review 1 nov: Lättvägg in the kitchen changed the bathroom).
 */
/** "Kök, Hall och Badrum": names joined the way a sentence lists them. */
export const listNames = (names: string[], and: string) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`;

export function wallRoomNames(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null): string[] {
  const spans = wallSpans(wall, shapes, planId);
  const all = [...spans.front, ...spans.back].filter((s) => s.room).sort((a, b) => a.t0 - b.t0);
  const names: string[] = [];
  for (const s of all) {
    const name = s.room!.name?.trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

const whole = (s: WallSpan) => s.t0 <= 0 && s.t1 >= 1;

/**
 * The stretches that can be torn out or built on their own: those along a
 * named room on a side that runs past more than one room. Empty when the wall
 * belongs to one room on each side.
 */
export function wallParts(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null): WallSpan[] {
  const spans = wallSpans(wall, shapes, planId);
  const parts: WallSpan[] = [];
  for (const side of ['front', 'back'] as const) {
    if (spans[side].length < 2) continue;
    for (const s of spans[side]) {
      if (!s.room || whole(s)) continue;
      if (parts.some((p) => Math.abs(p.t0 - s.t0) < 1e-6 && Math.abs(p.t1 - s.t1) < 1e-6)) continue;
      parts.push(s);
    }
  }
  return parts.sort((a, b) => a.t0 - b.t0);
}

/**
 * The stretch under a point on the plan (a right-click): the room on the
 * clicked side, else the other side's stretch there. Null when the wall is one
 * stretch on both sides.
 */
export function wallPartAt(
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null,
  point: { x: number; y: number }
): WallSpan | null {
  const c = lineOf(wall);
  if (!c) return null;
  const L2 = (c.x2 - c.x1) ** 2 + (c.y2 - c.y1) ** 2;
  if (!L2) return null;
  const t = Math.max(0, Math.min(1, ((point.x - c.x1) * (c.x2 - c.x1) + (point.y - c.y1) * (c.y2 - c.y1)) / L2));
  const spans = wallSpans(wall, shapes, planId);
  const clicked = wallSideOf(wall, point);
  const other: WallSideKey = clicked === 'front' ? 'back' : 'front';
  for (const side of [clicked, other]) {
    const s = spans[side].find((x) => t >= x.t0 && t <= x.t1);
    if (s && !whole(s) && s.room) return s;
  }
  return null;
}

/**
 * The patches that cut the wall at `ts` (0–1, inside the wall). The first
 * piece keeps the wall's id; the others are new walls with the same thickness,
 * height, finish and phase. What stands in or hangs on the wall moves to the
 * piece its middle is in, at the same spot. Returns the pieces in order.
 */
export function splitWallPatches(
  wall: FloorMapShape,
  ts: number[],
  shapes: FloorMapShape[],
  newId: () => string
): { patches: Patch[]; pieces: { id: string; t0: number; t1: number }[] } {
  const c = lineOf(wall);
  const cuts = [...new Set(ts)].filter((t) => t > 1e-6 && t < 1 - 1e-6).sort((a, b) => a - b);
  if (!c || !cuts.length) return { patches: [], pieces: [{ id: wall.id, t0: 0, t1: 1 }] };
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  const bounds = [0, ...cuts, 1];
  const pieces = bounds.slice(0, -1).map((t0, i) => ({ id: i === 0 ? wall.id : newId(), t0, t1: bounds[i + 1] }));
  const radii = wall.metadata?.cornerRadiiMM as { start?: number; end?: number } | undefined;
  const metaFor = (i: number) => {
    const meta: Record<string, unknown> = { ...wall.metadata };
    meta.lengthMM = Math.round(worldToMm(L * (pieces[i].t1 - pieces[i].t0)));
    // A rounded corner stays at its own end of the wall; the cuts are straight.
    const r: { start?: number; end?: number } = {};
    if (i === 0 && radii?.start) r.start = radii.start;
    if (i === pieces.length - 1 && radii?.end) r.end = radii.end;
    if (Object.keys(r).length) meta.cornerRadiiMM = r;
    else delete meta.cornerRadiiMM;
    return meta as FloorMapShape['metadata'];
  };
  // A shaped top: each piece gets the slope's heights at its cuts, a rounded corner only at the wall's own ends.
  const topFor = (i: number) => (wall.wallTop ? wallTopFields(pieceTop(wallTopOf(wall), pieces[i].t0, pieces[i].t1)) : {});
  const patches: Patch[] = [];
  pieces.forEach((p, i) => {
    const coordinates = pieceOf(wall, c, p.t0, p.t1).coordinates;
    if (i === 0) patches.push(makeUpdatePatch(wall, { coordinates, metadata: metaFor(0), ...topFor(0) }));
    else patches.push({ op: 'add', shape: { ...wall, id: p.id, coordinates, metadata: metaFor(i), ...topFor(i) } });
  });
  const pieceAt = (t: number) => pieces.find((p) => t < p.t1) ?? pieces[pieces.length - 1];
  for (const s of shapes) {
    if (s.parentWallId === wall.id && typeof s.positionOnWall === 'number') {
      const p = pieceAt(s.positionOnWall);
      const positionOnWall = (s.positionOnWall - p.t0) / (p.t1 - p.t0);
      patches.push(makeUpdatePatch(s, p.id === wall.id ? { positionOnWall } : { parentWallId: p.id, positionOnWall }));
    }
    const wr = s.wallRelative;
    if (wr?.wallId === wall.id) {
      const middle = mmToWorld(wr.distanceFromWallStart + wr.width / 2) / L;
      const p = pieceAt(middle);
      const distanceFromWallStart = wr.distanceFromWallStart - worldToMm(L * p.t0);
      patches.push(makeUpdatePatch(s, { wallRelative: { ...wr, wallId: p.id, distanceFromWallStart } }));
    }
  }
  return { patches, pieces };
}

/** A cut by hand lands on a T this close to the click. */
const TEE_PULL_MM = 150;
/** Elsewhere on whole 50 mm from the wall's start. */
const HAND_STEP_MM = 50;

/** Where "Dela väggen här" cuts the wall, or why it does not (beslut verktyg-och-objektmeny § 2). */
export type HandCut = { t: number; tee: boolean } | { blocked: 'opening' | 'end' };

/**
 * The cut for a click on the wall: onto a T within 150 mm, else whole 50 mm along the wall; never through a door or
 * window, never leaving a piece shorter than 150 mm.
 */
export function handCutAt(wall: FloorMapShape, shapes: FloorMapShape[], planId: string | null, at: { x: number; y: number }): HandCut {
  const c = lineOf(wall);
  if (!c) return { blocked: 'end' };
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const L = Math.hypot(dx, dy);
  if (L === 0) return { blocked: 'end' };
  const Lmm = worldToMm(L);
  const clickMm = worldToMm(((at.x - c.x1) * dx + (at.y - c.y1) * dy) / L);
  const tee = cutPoints(wall, shapes, planId)
    .map((p) => p.t * Lmm)
    .filter((mm) => Math.abs(mm - clickMm) <= TEE_PULL_MM)
    .sort((a, b) => Math.abs(a - clickMm) - Math.abs(b - clickMm))[0];
  const mm = tee ?? Math.round(clickMm / HAND_STEP_MM) * HAND_STEP_MM;
  if (mm < MIN_PIECE_MM || mm > Lmm - MIN_PIECE_MM) return { blocked: 'end' };
  for (const o of shapes) {
    if (o.type !== 'opening' || o.parentWallId !== wall.id) continue;
    const centre = (o.positionOnWall ?? 0.5) * Lmm;
    const half = ((o.metadata?.widthMM as number | undefined) ?? 900) / 2;
    if (Math.abs(mm - centre) < half) return { blocked: 'opening' };
  }
  return { t: mm / Lmm, tee: tee !== undefined };
}
