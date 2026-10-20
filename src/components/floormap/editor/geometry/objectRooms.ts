/**
 * Which room an object is in, derived from where it stands (granskning 2026-10-20,
 * beslut 4 / TWIN-01). Placement used to stamp `roomId` once and nothing moved it:
 * an outlet dragged 8 m out of the kitchen was still "in Kök". The executor runs
 * this in the same commit as the move, so one Cmd+Z takes both back.
 *
 * `roomId` is the rooms-table id carried by the room shape (that is what
 * floor_map_shapes.room_id and room_items.room_id point at).
 *
 * Two cautions:
 *  - An object on a wall (an outlet) has its centre on or just outside the room's
 *    polygon, which runs along the wall's inside face; within NEAR_MM it still
 *    belongs to the nearest room.
 *  - An object whose current roomId names no room shape on this plan was linked
 *    from a room's list with nothing drawn to judge by: it is left alone.
 */

import { FloorMapShape } from '../../types';
import { Patch, makeUpdatePatch } from '../core/patches';
import { mmToWorld } from '../core/units';
import { isUnifiedObjectShape, objectPlacement } from '../objects/objectModel';
import { pointInPolygon } from './pointInPolygon';

type Point = { x: number; y: number };

/** An object this close to a room (its centre past the wall's inside face) belongs to it. */
const NEAR_MM = 300;

const pointsOf = (room: FloorMapShape): Point[] | null => {
  const pts = (room.coordinates as { points?: Point[] })?.points;
  return Array.isArray(pts) && pts.length >= 3 ? pts : null;
};

const area = (pts: Point[]) =>
  Math.abs(pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + p.x * q.y - q.x * p.y;
  }, 0)) / 2;

function distanceToEdges(p: Point, pts: Point[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

/** The room shape an object at `center` is in: the smallest that holds it, else the nearest within reach. */
export function roomAt(center: Point, rooms: FloorMapShape[]): FloorMapShape | null {
  let inside: { room: FloorMapShape; size: number } | null = null;
  let near: { room: FloorMapShape; d: number } | null = null;
  const reach = mmToWorld(NEAR_MM);
  for (const room of rooms) {
    const pts = pointsOf(room);
    if (!pts) continue;
    if (pointInPolygon(center, pts)) {
      const size = area(pts);
      if (!inside || size < inside.size) inside = { room, size };
      continue;
    }
    const d = distanceToEdges(center, pts);
    if (d <= reach && (!near || d < near.d)) near = { room, d };
  }
  return inside?.room ?? near?.room ?? null;
}

/**
 * roomId patches for objects whose room changed. `only` limits the pass to
 * those objects (a move); without it every object is checked (rooms changed).
 */
export function buildObjectRoomPatches(shapes: FloorMapShape[], only?: Set<string>): Patch[] {
  const roomsByPlan = new Map<string, FloorMapShape[]>();
  for (const s of shapes) {
    if (s.type !== 'room' || s.metadata?.detached) continue;
    const key = s.planId ?? '';
    roomsByPlan.set(key, [...(roomsByPlan.get(key) ?? []), s]);
  }
  const patches: Patch[] = [];
  for (const shape of shapes) {
    if (!isUnifiedObjectShape(shape) || (only && !only.has(shape.id))) continue;
    const rooms = [...(roomsByPlan.get(shape.planId ?? '') ?? []), ...(shape.planId ? roomsByPlan.get('') ?? [] : [])];
    if (shape.roomId && !rooms.some((r) => r.roomId === shape.roomId)) continue;
    const derived = roomAt(objectPlacement(shape).center, rooms)?.roomId ?? undefined;
    if (derived !== (shape.roomId ?? undefined)) patches.push(makeUpdatePatch(shape, { roomId: derived }));
  }
  return patches;
}
