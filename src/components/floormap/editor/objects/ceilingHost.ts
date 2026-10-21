/**
 * The ceiling as a host (object-host-ceiling-and-bath step 1): a downlight, a
 * spot track, a pendant or a lowered ceiling hangs in the ceiling of the room
 * it is in, at that room's ceiling height, not at a number of its own. A
 * fitting inside a lowered ceiling ("Sänkt tak") hangs from the lowered
 * ceiling's underside instead, and is hosted by it like any object in another
 * (objectHost.ts): it follows it and goes with it.
 *
 * The room's ceiling is derived from where the fitting is (as its room is,
 * geometry/objectRooms.ts), never stored, so it cannot go stale. When the room
 * is moved whole, the fittings in its ceiling move with it
 * (`buildCeilingFollowPatches`), in the same undo step.
 */

import type { FloorMapShape } from '../../types';
import { type Patch, makeUpdatePatch } from '../core/patches';
import { worldPerMm } from '../core/units';
import { roomAt } from '../geometry/objectRooms';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { type Point, getObjectDef, isUnifiedObjectShape, objectDimensionsMM, objectHeightMM, objectPlacement } from './objectModel';

/** Fixed to the ceiling: it hangs from a ceiling line instead of standing at a height. */
export function isCeilingMounted(shape: FloorMapShape): boolean {
  return getObjectDef(shape)?.wallBehavior.mount === 'ceiling';
}

/** A lowered ceiling: a ceiling-mounted part of the house that other fittings sit in. */
export function isLoweredCeiling(shape: FloorMapShape): boolean {
  return getObjectDef(shape)?.grammar?.kind === 'loweredCeiling';
}

const pointsOf = (s: FloorMapShape | Partial<FloorMapShape>): Point[] | null => {
  const pts = (s.coordinates as { points?: Point[] } | undefined)?.points;
  return Array.isArray(pts) && pts.length >= 3 ? pts : null;
};

/** The footprint's corners in world units (rotated with the object). */
function footprintCorners(shape: FloorMapShape): Point[] | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const { center, rotation } = objectPlacement(shape);
  const ppm = worldPerMm();
  const r = (rotation * Math.PI) / 180;
  const hw = (dims.width * ppm) / 2;
  const hd = (dims.depth * ppm) / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
    x: center.x + Math.cos(r) * hw * sx - Math.sin(r) * hd * sy,
    y: center.y + Math.sin(r) * hw * sx + Math.cos(r) * hd * sy,
  }));
}

/** Does the lowered ceiling `host` hold `child`'s centre, seen from above? */
export function hangsIn(child: FloorMapShape, host: FloorMapShape): boolean {
  if (child.id === host.id || !isCeilingMounted(child) || !isLoweredCeiling(host) || isLoweredCeiling(child)) return false;
  if ((child.planId ?? null) !== (host.planId ?? null)) return false;
  const corners = footprintCorners(host);
  return !!corners && pointInPolygon(objectPlacement(child).center, corners);
}

export type CeilingHost =
  | { kind: 'ceiling'; room: FloorMapShape }
  | { kind: 'object'; host: FloorMapShape };

/** What a ceiling fitting hangs from: a lowered ceiling it sits in, else the ceiling of its room. Null when it is in no room. */
export function ceilingHostOf(shape: FloorMapShape, shapes: FloorMapShape[]): CeilingHost | null {
  if (!isCeilingMounted(shape)) return null;
  const hostId = (shape.metadata?.host as { id?: unknown } | undefined)?.id;
  const host = typeof hostId === 'string' ? shapes.find((s) => s.id === hostId) : undefined;
  if (host && isLoweredCeiling(host)) return { kind: 'object', host };
  const rooms = shapes.filter((s) => s.type === 'room' && !s.metadata?.detached && (s.planId ?? null) === (shape.planId ?? null));
  const room = roomAt(objectPlacement(shape).center, rooms);
  return room ? { kind: 'ceiling', room } : null;
}

/**
 * The ceiling line a fitting hangs from, mm above the floor: a lowered
 * ceiling's underside, else its room's ceiling (`roomCeilingMM(room)`, the
 * height the room's walls give it), else `fallbackMM`.
 */
export function ceilingLineMM(
  shape: FloorMapShape,
  shapes: FloorMapShape[],
  roomCeilingMM: (room: FloorMapShape) => number,
  fallbackMM: number,
  depth = 0,
): number {
  const at = ceilingHostOf(shape, shapes);
  if (!at) return fallbackMM;
  if (at.kind === 'ceiling') return roomCeilingMM(at.room);
  // A lowered ceiling hangs from its own room's ceiling (guarded against a cycle).
  const above = depth < 4 ? ceilingLineMM(at.host, shapes, roomCeilingMM, fallbackMM, depth + 1) : fallbackMM;
  return above - (objectHeightMM(at.host) ?? 0);
}

/** How far a ceiling object's underside is below its ceiling line, mm: its height, plus a pendant's cord. */
export function hangsBelowMM(shape: FloorMapShape): number {
  const pendant = typeof shape.metadata?.pendantMM === 'number' && shape.metadata.pendantMM > 0 ? (shape.metadata.pendantMM as number) : 0;
  return (objectHeightMM(shape) ?? 0) + pendant;
}

const EPS = 0.01;

/** The rigid move a room patch made (every corner shifted the same), or null. */
function roomShift(patch: Patch, shapes: FloorMapShape[]): { room: FloorMapShape; before: Point[]; dx: number; dy: number } | null {
  if (patch.op !== 'update' || !('coordinates' in patch.after)) return null;
  const room = shapes.find((s) => s.id === patch.id);
  if (room?.type !== 'room') return null;
  const before = pointsOf(patch.before);
  const after = pointsOf(patch.after);
  if (!before || !after || before.length !== after.length) return null;
  const dx = after[0].x - before[0].x;
  const dy = after[0].y - before[0].y;
  if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return null;
  const rigid = before.every((p, i) => Math.abs(after[i].x - p.x - dx) < EPS && Math.abs(after[i].y - p.y - dy) < EPS);
  return rigid ? { room, before, dx, dy } : null;
}

/**
 * The room moved whole (its name dragged): what hangs in its ceiling comes
 * along. Fittings that moved in the same step (a marquee took them) and
 * fittings in a lowered ceiling (they follow it, objectHost.ts) are left alone.
 */
export function buildCeilingFollowPatches(patches: Patch[], shapes: FloorMapShape[]): Patch[] {
  const moved = new Set(patches.map((p) => (p.op === 'update' ? p.id : p.op === 'add' ? p.shape.id : '')));
  const out: Patch[] = [];
  const done = new Set<string>();
  for (const p of patches) {
    const shift = roomShift(p, shapes);
    if (!shift) continue;
    for (const s of shapes) {
      if (done.has(s.id) || moved.has(s.id) || !isUnifiedObjectShape(s) || !isCeilingMounted(s)) continue;
      if ((s.planId ?? null) !== (shift.room.planId ?? null)) continue;
      const hostId = (s.metadata?.host as { id?: unknown } | undefined)?.id;
      if (typeof hostId === 'string' && shapes.some((h) => h.id === hostId)) continue;
      const { center } = objectPlacement(s);
      if (!pointInPolygon(center, shift.before)) continue;
      const at = { x: center.x + shift.dx, y: shift.dy + center.y };
      done.add(s.id);
      out.push(
        makeUpdatePatch(s, {
          coordinates: { points: [at, { x: at.x + 1, y: at.y + 1 }] },
          metadata: { ...s.metadata, placementX: at.x, placementY: at.y },
        }),
      );
    }
  }
  return out;
}
