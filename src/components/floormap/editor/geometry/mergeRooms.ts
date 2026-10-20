/**
 * Slå ihop rum (BACKLOG planner-merge-rooms-2026-10-20): the opposite of Dela rum. What parts two rooms is
 * taken away, and the room reconciler does the rest: the one with a record (else the larger) keeps its name
 * and record, the other's floor stays as a zone where it lay, and a room with its own record is asked about
 * as on any deletion. A wall that also lies against a third room is never taken: that would open it too.
 */
import type { FloorMapShape } from '../../types';
import { wallTouchesRoom } from './roomWalls';

/** The walls and room boundaries that lie between a and b, and against no other room. */
export function wallsBetween(a: FloorMapShape, b: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  const others = shapes.filter((s) => s.type === 'room' && s.id !== a.id && s.id !== b.id && s.planId === a.planId && !s.metadata?.detached);
  return shapes.filter(
    (w) =>
      w.type === 'wall' &&
      w.planId === a.planId &&
      wallTouchesRoom(w, a) &&
      wallTouchesRoom(w, b) &&
      !others.some((r) => wallTouchesRoom(w, r))
  );
}

/** Two rooms that follow their walls and have something between them to take away. */
export function mergeableRooms(selected: FloorMapShape[], shapes: FloorMapShape[]): { walls: FloorMapShape[]; onlyBoundaries: boolean } | null {
  if (selected.length !== 2 || !selected.every((s) => s.type === 'room' && s.metadata?.boundToWalls)) return null;
  const walls = wallsBetween(selected[0], selected[1], shapes);
  if (!walls.length) return null;
  return { walls, onlyBoundaries: walls.every((w) => w.metadata?.wallKind === 'boundary') };
}
