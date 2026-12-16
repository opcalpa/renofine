/**
 * The same room on another drawing of the home: what the wall view shows when the drawing is switched under it.
 * A copy's room remembers the room it was copied from; two drawings of one home otherwise share the room's name.
 */
import type { FloorMapShape } from '../types';

const originOf = (s: FloorMapShape): string => {
  const from = s.metadata?.copiedFrom;
  return typeof from === 'string' ? from : s.id;
};

export function sameRoomOnPlan(room: FloorMapShape, shapes: FloorMapShape[], planId: string): FloorMapShape | null {
  const rooms = shapes.filter((s) => s.type === 'room' && s.planId === planId);
  const copied = rooms.find((r) => originOf(r) === originOf(room));
  if (copied) return copied;
  const named = room.name ? rooms.filter((r) => r.name === room.name) : [];
  // Two rooms with that name: which one is meant is not known, so the room list asks.
  return named.length === 1 ? named[0] : null;
}
