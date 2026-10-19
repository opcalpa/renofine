/**
 * Openings stay where they stand when their wall changes length.
 *
 * An opening's place is `positionOnWall` (0–1 of the wall), so stretching the
 * wall or pulling one end slid every door and window along it (Carl
 * 2026-10-19, BACKLOG planner-polish-after-import punkt 5). After a wall's
 * line changes, each opening on it keeps its distance in mm from the end that
 * stayed still. When both ends moved (the whole wall shifted or both were
 * pulled), the opening keeps its spot in the world, projected onto the new line.
 * An opening the same edit placed itself (slide, resize) is left alone.
 */

import { FloorMapShape } from '../../types';
import { Patch, makeUpdatePatch } from '../core/patches';
import { mmToWorld } from '../core/units';

type Line = { x1: number; y1: number; x2: number; y2: number };

const EPSILON = 0.01; // world units
const isLine = (c: unknown): c is Line => !!c && typeof (c as Line).x1 === 'number';
const lengthOf = (l: Line) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
const same = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by) < EPSILON;

/** Where along the new line (0–1) the opening that sat at `t` on the old line now stands. */
function rebased(t: number, before: Line, after: Line): number {
  const L0 = lengthOf(before), L1 = lengthOf(after);
  if (L1 <= 0) return t;
  const startStill = same(before.x1, before.y1, after.x1, after.y1);
  const endStill = same(before.x2, before.y2, after.x2, after.y2);
  if (startStill && endStill) return t;
  if (startStill) return (t * L0) / L1;
  if (endStill) return 1 - ((1 - t) * L0) / L1;
  // Both ends moved: the opening keeps its spot, seen from the new line.
  const cx = before.x1 + (before.x2 - before.x1) * t, cy = before.y1 + (before.y2 - before.y1) * t;
  const dx = after.x2 - after.x1, dy = after.y2 - after.y1;
  return ((cx - after.x1) * dx + (cy - after.y1) * dy) / (L1 * L1);
}

export function buildOpeningRebasePatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const moved = new Map<string, { before: Line; after: Line }>();
  const placed = new Set<string>();
  for (const p of patches) {
    if (p.op !== 'update') continue;
    if (p.after.positionOnWall !== undefined || p.after.parentWallId !== undefined) placed.add(p.id);
    if (!isLine(p.before.coordinates) || !isLine(p.after.coordinates)) continue;
    // Several steps on one wall in a commit: from the first line to the last.
    const prior = moved.get(p.id);
    moved.set(p.id, { before: prior?.before ?? p.before.coordinates, after: p.after.coordinates });
  }
  if (!moved.size) return [];
  const walls = new Set(shapes.filter((s) => s.type === 'wall').map((s) => s.id));
  const out: Patch[] = [];
  for (const s of shapes) {
    if (s.type !== 'opening' || !s.parentWallId || placed.has(s.id)) continue;
    const m = walls.has(s.parentWallId) ? moved.get(s.parentWallId) : undefined;
    if (!m) continue;
    const L1 = lengthOf(m.after);
    const half = mmToWorld(((s.metadata?.widthMM as number) ?? 900) / 2) / L1;
    let t = rebased(s.positionOnWall ?? 0.5, m.before, m.after);
    // Still on the wall: a wall pulled shorter than the opening's spot pushes it in from that end.
    t = half >= 0.5 ? 0.5 : Math.max(half, Math.min(1 - half, t));
    if (Math.abs(t - (s.positionOnWall ?? 0.5)) * L1 < EPSILON) continue;
    out.push(makeUpdatePatch(s, { positionOnWall: t }));
  }
  return out;
}
