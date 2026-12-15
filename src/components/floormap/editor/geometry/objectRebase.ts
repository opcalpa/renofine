/**
 * Things on a wall stay where they stand when the wall changes length.
 *
 * An object's place is mm from its wall's START, so lengthening a wall by that end slid everything on it: a toilet
 * went through the wall to the hall when the bedroom further down the same façade was made longer (blind review
 * 16 dec). The same rule as for doors and windows (openingRebase.ts): the end that stood still is the one measured
 * from; a wall moved or turned whole carries its things along. One the same edit placed itself is left alone.
 */
import type { FloorMapShape } from '../../types';
import { type Patch, makeUpdatePatch } from '../core/patches';
import { worldToMm } from '../core/units';
import { objectSize } from '../objects/objectSize';

type Line = { x1: number; y1: number; x2: number; y2: number };

const EPSILON = 0.01; // world units
/** A corner pulled in past a thing pushes it, and it keeps at most this much of the room it had to that corner. */
const CORNER_MM = 100;

const isLine = (c: unknown): c is Line => !!c && typeof (c as Line).x1 === 'number';
const lengthOf = (l: Line) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);

/** Where (mm from the new start) a thing `width` wide that stood at `at` on the old line stands now. */
export function rebasedDistance(at: number, width: number, before: Line, after: Line): number {
  const L0 = lengthOf(before), L1 = lengthOf(after);
  if (L0 <= 0 || L1 <= 0 || Math.abs(L1 - L0) < EPSILON) return at; // moved or turned whole
  const u0 = { x: (before.x2 - before.x1) / L0, y: (before.y2 - before.y1) / L0 };
  const u1 = { x: (after.x2 - after.x1) / L1, y: (after.y2 - after.y1) / L1 };
  if (u0.x * u1.x + u0.y * u1.y <= 0) return at; // turned round: nothing to compare with
  const len0 = worldToMm(L0), len1 = worldToMm(L1);
  // How far the start went along the wall; both ends moved = the spot in the world, seen from the new line.
  const startStill = Math.hypot(after.x1 - before.x1, after.y1 - before.y1) < EPSILON;
  const endStill = Math.hypot(after.x2 - before.x2, after.y2 - before.y2) < EPSILON;
  let d = at;
  if (endStill) d = at + (len1 - len0);
  else if (!startStill) d = at - worldToMm((after.x1 - before.x1) * u1.x + (after.y1 - before.y1) * u1.y);
  if (width >= len1) return d;
  const lo = Math.min(at, CORNER_MM);
  const hi = len1 - width - Math.min(len0 - at - width, CORNER_MM);
  return lo <= hi ? Math.max(lo, Math.min(hi, d)) : d;
}

export function buildObjectRebasePatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const moved = new Map<string, { before: Line; after: Line }>();
  const placed = new Set<string>();
  for (const p of patches) {
    if (p.op === 'add') placed.add(p.shape.id);
    if (p.op !== 'update') continue;
    if ('wallRelative' in p.after) placed.add(p.id);
    if (!isLine(p.before.coordinates) || !isLine(p.after.coordinates)) continue;
    const prior = moved.get(p.id);
    moved.set(p.id, { before: prior?.before ?? p.before.coordinates, after: p.after.coordinates });
  }
  if (!moved.size) return [];
  const walls = new Set(shapes.filter((s) => s.type === 'wall').map((s) => s.id));
  const out: Patch[] = [];
  for (const s of shapes) {
    const rel = s.wallRelative;
    if (!rel?.wallId || placed.has(s.id) || !walls.has(rel.wallId)) continue;
    const m = moved.get(rel.wallId);
    const size = m && objectSize(s);
    if (!m || !size) continue;
    const d = rebasedDistance(rel.distanceFromWallStart, size.width, m.before, m.after);
    if (Math.abs(d - rel.distanceFromWallStart) < 0.1) continue;
    out.push(makeUpdatePatch(s, { wallRelative: { ...rel, distanceFromWallStart: d } }));
  }
  return out;
}
