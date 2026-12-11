/**
 * A move into another room (dom 11 dec, BACKLOG move-thing-to-another-room-2026-12-11): the hand on the floor of
 * another room takes the thing there, when it fits there clear of the walls. The hand on a wall, or in it, is not on
 * any floor, so the thing stops against the wall as before; out of the home it still goes only with Cmd.
 */
import type { FloorMapShape } from '../../types';
import { roomAt } from '../../utils/floorZones';
import { clearBoxOf } from './objectClearance';
import { objectPlacement } from './objectModel';

type Point = { x: number; y: number };

/** Standing on the floor: what is hung on a wall or rests on something else keeps to it. */
function standsOnFloor(shape: FloorMapShape): boolean {
  if ((shape.wallRelative?.elevationBottom ?? 0) > 0) return false;
  return (clearBoxOf(shape)?.bottom ?? 0) <= 1;
}

/**
 * The room the hand points into, when it is another than the one the unit's lead stands in, and the unit stands on the
 * floor. Null otherwise: the move stays in its room.
 */
export function otherRoomAt(parts: FloorMapShape[], into: Point | undefined, shapes: FloorMapShape[], planId: string | null): FloorMapShape | null {
  if (!into || !parts.length || !parts.some(standsOnFloor)) return null;
  const there = roomAt(shapes, planId, into);
  if (!there) return null;
  const here = roomAt(shapes, planId, objectPlacement(parts[0]).center);
  return here?.id === there.id ? null : there;
}

/** The shape set down at `center`, off any wall: where a move into another room starts from. */
export function setDownAt(shape: FloorMapShape, center: Point): FloorMapShape {
  const rotation = objectPlacement(shape).rotation;
  return {
    ...shape,
    rotation,
    wallRelative: undefined,
    coordinates: { points: [{ x: center.x, y: center.y }, { x: center.x + 1, y: center.y + 1 }] },
    metadata: { ...shape.metadata, placementX: center.x, placementY: center.y, rotation },
  };
}

/** The shapes with these set down in their place. */
export function withSetDown(shapes: FloorMapShape[], moved: FloorMapShape[]): FloorMapShape[] {
  const byId = new Map(moved.map((s) => [s.id, s]));
  return shapes.map((s) => byId.get(s.id) ?? s);
}

/** Whether a settled centre landed in the room it was taken to. */
export function landedIn(room: FloorMapShape, center: Point, shapes: FloorMapShape[], planId: string | null): boolean {
  return roomAt(shapes, planId, center)?.id === room.id;
}

/** The room a thing stands in (its centre). */
export function roomOfThing(shape: FloorMapShape, shapes: FloorMapShape[], planId: string | null): FloorMapShape | null {
  return roomAt(shapes, planId, objectPlacement(shape).center);
}
