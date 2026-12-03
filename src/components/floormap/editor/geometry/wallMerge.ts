/**
 * Slå ihop väggarna (Carl 2026-10-27, CLAUDE.md "Väggmodellen"): two walls on one
 * line become one, so what is greppat gets fewer while a wall stays straight with
 * one thickness and one height. The wall kept is the longer one; it grows to cover
 * both, and every door, window and wall-hung object on the other moves onto it at
 * the same place in the room. A wall running the other way turns its doors round
 * (hinge and swing together, as Vänd öppning does), so nothing changes on screen.
 *
 * Two parallel walls at different depths are a jog (väggar med hörn), never one
 * wall: `mergeable` only says yes when the second lies on the first one's line,
 * within `aside` of it. A T stays two walls: the stem's end lies on the merged
 * wall's centre line, which the wall graph reads as a T.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import type { ShapeUpdateParams } from '../core/commands';
import { mmToWorld, worldToMm } from '../core/units';
import { worldFromWallRelative } from '../objects/objectModel';
import { WALL_WELD_MM } from './wallGraph';
import { phaseOf } from '../phase';
import { hasShapedTop } from './wallTop';

type Point = { x: number; y: number };

/** A wall drawn on this far off another's line still runs straight on. */
const STRAIGHT_ON_MM = 10;
/** Two walls this close to parallel may be one. */
const PARALLEL_SIN = Math.sin((2 * Math.PI) / 180);

export interface MergePlan {
  keepId: string;
  dropId: string;
  /** The kept wall's new line, thickness and length, plus everything that hung on either wall. */
  changes: ShapeUpdateParams[];
}

const lineOf = (w: FloorMapShape) => w.coordinates as LineCoordinates;
const isLine = (w: FloorMapShape | undefined): w is FloorMapShape =>
  !!w && w.type === 'wall' && typeof (w.coordinates as LineCoordinates | undefined)?.x1 === 'number';
const lengthOf = (w: FloorMapShape) => {
  const c = lineOf(w);
  return Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
};

function frame(w: FloorMapShape) {
  const c = lineOf(w);
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const u = { x: (c.x2 - c.x1) / L, y: (c.y2 - c.y1) / L };
  return { a: { x: c.x1, y: c.y1 }, u, L };
}

const hasSides = (w: FloorMapShape) => !!w.sides && Object.values(w.sides).some(Boolean);
/** A wall's finishes named as seen along `f`: a wall drawn the other way has its front at the back. */
function sidesAlong(w: FloorMapShape, f: ReturnType<typeof frame>): FloorMapShape['sides'] {
  const turned = frame(w).u.x * f.u.x + frame(w).u.y * f.u.y < 0;
  return turned ? { front: w.sides?.back, back: w.sides?.front } : { front: w.sides?.front, back: w.sides?.back };
}

const along = (p: Point, f: ReturnType<typeof frame>) => (p.x - f.a.x) * f.u.x + (p.y - f.a.y) * f.u.y;
const across = (p: Point, f: ReturnType<typeof frame>) => (p.x - f.a.x) * -f.u.y + (p.y - f.a.y) * f.u.x;

/**
 * Why two walls cannot be one, or null when they can. `asideMm` is how far off the
 * first one's line the second may lie (default: half the thicker wall).
 */
export function whyNotMergeable(
  a: FloorMapShape | undefined,
  b: FloorMapShape | undefined,
  asideMm?: number
): 'not-walls' | 'not-parallel' | 'aside' | 'apart' | 'kind' | 'phase' | 'finish' | 'top' | null {
  if (!isLine(a) || !isLine(b) || a.id === b.id) return 'not-walls';
  // A sloping or rounded top belongs to its own wall's length: merged, it would stretch over the other.
  if (hasShapedTop(a) || hasShapedTop(b)) return 'top';
  if ((a.metadata?.wallKind ?? null) !== (b.metadata?.wallKind ?? null)) return 'kind';
  // A wall partly torn out is two walls on purpose (Rivs på en del av en lång vägg).
  if (phaseOf(a) !== phaseOf(b)) return 'phase';
  const fa = frame(a);
  const fb = frame(b);
  // Paint or tiles on both, and not the same: one would be lost.
  if (hasSides(a) && hasSides(b) && JSON.stringify(sidesAlong(a, fa)) !== JSON.stringify(sidesAlong(b, fa))) return 'finish';
  if (Math.abs(fa.u.x * fb.u.y - fa.u.y * fb.u.x) > PARALLEL_SIN) return 'not-parallel';
  const cb = lineOf(b);
  const reach = mmToWorld(asideMm ?? Math.max(a.thicknessMM ?? 100, b.thicknessMM ?? 100) / 2);
  const b1 = { x: cb.x1, y: cb.y1 };
  const b2 = { x: cb.x2, y: cb.y2 };
  if (Math.abs(across(b1, fa)) > reach || Math.abs(across(b2, fa)) > reach) return 'aside';
  const lo = Math.min(along(b1, fa), along(b2, fa));
  const hi = Math.max(along(b1, fa), along(b2, fa));
  const weld = mmToWorld(WALL_WELD_MM);
  if (lo > fa.L + weld || hi < -weld) return 'apart';
  return null;
}

/** The two walls differ in thickness or height: the person says which applies. */
export function mergeConflict(a: FloorMapShape, b: FloorMapShape): { thickness: [number, number] | null; height: [number, number] | null } {
  const ta = a.thicknessMM ?? 100, tb = b.thicknessMM ?? 100;
  const ha = a.heightMM ?? 2400, hb = b.heightMM ?? 2400;
  return { thickness: ta !== tb ? [ta, tb] : null, height: ha !== hb ? [ha, hb] : null };
}

type ReadAs = { x1: number; y1: number; x2: number; y2: number; thicknessMM?: number };
const readAsOf = (w: FloorMapShape) => {
  const r = w.metadata?.readAs as ReadAs | undefined;
  return r && typeof r.x1 === 'number' && typeof r.x2 === 'number' ? r : null;
};

/**
 * What the drawing said of both walls, as one line: a new version of the drawing is compared with `readAs`, and a
 * wall merged from two read pieces must remember the whole of what was read, or the next version sees it moved.
 */
function readAsOfBoth(keep: FloorMapShape, drop: FloorMapShape): { readAs?: ReadAs } {
  const k = readAsOf(keep), d = readAsOf(drop);
  if (!k || !d) return {};
  const L = Math.hypot(k.x2 - k.x1, k.y2 - k.y1) || 1;
  const u = { x: (k.x2 - k.x1) / L, y: (k.y2 - k.y1) / L };
  const t = (x: number, y: number) => (x - k.x1) * u.x + (y - k.y1) * u.y;
  const ts = [0, L, t(d.x1, d.y1), t(d.x2, d.y2)];
  const lo = Math.min(...ts), hi = Math.max(...ts);
  return { readAs: { ...k, x1: k.x1 + u.x * lo, y1: k.y1 + u.y * lo, x2: k.x1 + u.x * hi, y2: k.y1 + u.y * hi } };
}

/**
 * The changes that make `a` and `b` one wall. Null when they cannot be one.
 * `thicknessMM` / `heightMM` choose when they differ (default: the kept wall's);
 * `keepId` keeps that one (a wall drawn on to an existing one: the existing id stays).
 */
export function mergeWalls(
  a: FloorMapShape,
  b: FloorMapShape,
  shapes: FloorMapShape[],
  choice: { thicknessMM?: number; heightMM?: number; asideMm?: number; keepId?: string } = {}
): MergePlan | null {
  if (whyNotMergeable(a, b, choice.asideMm)) return null;
  const keep = choice.keepId ? (a.id === choice.keepId ? a : b) : lengthOf(a) >= lengthOf(b) ? a : b;
  const drop = keep === a ? b : a;
  const fk = frame(keep);
  const ck = lineOf(keep);
  const cd = lineOf(drop);
  const ts = [0, fk.L, along({ x: cd.x1, y: cd.y1 }, fk), along({ x: cd.x2, y: cd.y2 }, fk)];
  const lo = Math.min(...ts);
  const hi = Math.max(...ts);
  const start = { x: fk.a.x + fk.u.x * lo, y: fk.a.y + fk.u.y * lo };
  const end = { x: fk.a.x + fk.u.x * hi, y: fk.a.y + fk.u.y * hi };
  const coordinates = { ...ck, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  const thicknessMM = choice.thicknessMM ?? keep.thicknessMM ?? 100;
  const heightMM = choice.heightMM ?? keep.heightMM ?? 2400;
  const merged = { ...keep, coordinates, thicknessMM, heightMM } as FloorMapShape;
  const fm = frame(merged);
  const changes: ShapeUpdateParams[] = [
    {
      id: keep.id,
      updates: {
        coordinates,
        thicknessMM,
        heightMM,
        metadata: { ...keep.metadata, lengthMM: Math.round(worldToMm(hi - lo)), ...readAsOfBoth(keep, drop) },
        // Only the other wall had paint or tiles: they come along, on the same side of the room.
        ...(!hasSides(keep) && hasSides(drop) ? { sides: sidesAlong(drop, fk) } : {}),
      },
    },
  ];

  const ids = new Set([keep.id, drop.id]);
  // The joints the merge swallows: every other wall's end there is seated on the merged centre line,
  // so a stem stays a T and a room's loop stays closed. Walls a few mm off one line become one straight
  // wall; an end left those mm aside of it was no longer joined, and the rooms fell apart (Cowork F601).
  const weld = mmToWorld(WALL_WELD_MM);
  const joints = [{ x: ck.x1, y: ck.y1 }, { x: ck.x2, y: ck.y2 }, { x: cd.x1, y: cd.y1 }, { x: cd.x2, y: cd.y2 }];
  const seat = (p: Point): Point => {
    const t = along(p, fm);
    return { x: fm.a.x + fm.u.x * t, y: fm.a.y + fm.u.y * t };
  };
  for (const s of shapes) {
    if (ids.has(s.id) || s.type !== 'wall' || !isLine(s)) continue;
    const c = lineOf(s);
    const atJoint = (x: number, y: number) => joints.some((j) => Math.hypot(j.x - x, j.y - y) < weld);
    const moveStart = atJoint(c.x1, c.y1);
    const moveEnd = atJoint(c.x2, c.y2);
    if (!moveStart && !moveEnd) continue;
    const a = moveStart ? seat({ x: c.x1, y: c.y1 }) : { x: c.x1, y: c.y1 };
    const b = moveEnd ? seat({ x: c.x2, y: c.y2 }) : { x: c.x2, y: c.y2 };
    if (a.x === c.x1 && a.y === c.y1 && b.x === c.x2 && b.y === c.y2) continue;
    changes.push({ id: s.id, updates: { coordinates: { ...c, x1: a.x, y1: a.y, x2: b.x, y2: b.y } } });
  }
  for (const s of shapes) {
    if (ids.has(s.id)) continue;
    const host = [s.parentWallId, s.attachedToWall, s.wallRelative?.wallId].find((h) => h && ids.has(h));
    if (!host) continue;
    const old = host === keep.id ? keep : drop;
    const fo = frame(old);
    const turned = fo.u.x * fm.u.x + fo.u.y * fm.u.y < 0;
    const updates: Partial<FloorMapShape> = {};
    if (s.parentWallId && ids.has(s.parentWallId)) updates.parentWallId = keep.id;
    if (s.attachedToWall && ids.has(s.attachedToWall)) updates.attachedToWall = keep.id;
    if (s.type === 'opening' && typeof s.positionOnWall === 'number') {
      const at = { x: fo.a.x + fo.u.x * fo.L * s.positionOnWall, y: fo.a.y + fo.u.y * fo.L * s.positionOnWall };
      updates.positionOnWall = along(at, fm) / fm.L;
      if (turned) {
        updates.openingDirection = s.openingDirection === 'right' ? 'left' : 'right';
        if (s.metadata?.swingSide) updates.metadata = { ...s.metadata, swingSide: s.metadata.swingSide === 'left' ? 'right' : 'left' };
      }
    }
    if (s.wallRelative && ids.has(s.wallRelative.wallId)) {
      const rel = s.wallRelative;
      const placed = worldFromWallRelative(rel, old);
      if (placed) {
        // The object keeps its place along the room and its gap to the wall's face.
        const oldHalf = (old.thicknessMM ?? 100) / 2;
        const centerAcross = worldToMm(across(placed.center, fm));
        const side = centerAcross >= 0 ? 1 : -1;
        const gap = Math.max(0, Math.abs(rel.perpendicularOffset + rel.depth / 2) - rel.depth / 2 - oldHalf);
        const nextRel = {
          ...rel,
          wallId: keep.id,
          distanceFromWallStart: worldToMm(along(placed.center, fm)) - rel.width / 2,
          perpendicularOffset: side > 0 ? thicknessMM / 2 + gap : -thicknessMM / 2 - gap - rel.depth,
        };
        const now = worldFromWallRelative(nextRel, merged);
        updates.wallRelative = nextRel;
        if (now) {
          updates.rotation = now.rotation;
          updates.metadata = { ...(updates.metadata ?? s.metadata), placementX: now.center.x, placementY: now.center.y, rotation: now.rotation };
        }
      }
    }
    changes.push({ id: s.id, updates });
  }
  return { keepId: keep.id, dropId: drop.id, changes };
}

/**
 * The wall a new one drawn on from `wall`'s end runs straight on from: same line, an
 * end on an end, alike in thickness, height, kind, phase and finish. Null when none.
 */
export function straightOnFrom(wall: FloorMapShape, candidates: FloorMapShape[]): FloorMapShape | null {
  const c = lineOf(wall);
  const ends = [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }];
  const weld = mmToWorld(WALL_WELD_MM);
  for (const o of candidates) {
    if (o.id === wall.id || !isLine(o) || o.locked || o.hidden) continue;
    const d = lineOf(o);
    const touch = ends.some((e) => Math.hypot(e.x - d.x1, e.y - d.y1) < weld || Math.hypot(e.x - d.x2, e.y - d.y2) < weld);
    if (!touch || whyNotMergeable(o, wall, STRAIGHT_ON_MM)) continue;
    const conflict = mergeConflict(o, wall);
    if (!conflict.thickness && !conflict.height) return o;
  }
  return null;
}
