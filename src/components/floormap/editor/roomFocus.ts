/**
 * Visa bara rummet (Carl 17 dec: "ett Rum fokus läge, som bara visar det specifika rummet man vill arbeta med ... som
 * inte tar bort annan funktion"). Every view shows one room: its floor, every wall it lies against (whole, a wall is
 * one), the doors and windows in them, and what stands in it. The rest of the home is a hairline. Like the möbel view
 * it is a filter on what is shown, never a mode of its own: every tool works, nothing in the drawing changes, and
 * what is hidden is gone for snapping and collisions too. What is made while it is on stays in sight.
 */
import { useMemo } from 'react';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { wallsAroundRoom } from './sync/roomDrawnMetrics';
import { isUnifiedObjectShape, objectPlacement } from './objects/objectModel';
import { boundsCenter, shapeBounds } from './geometry/bounds';
import { roomAt } from '../utils/floorZones';
import { boxOf, frameBesideDock } from './review/dockCamera';

type Focus = { roomId: string; known: ReadonlySet<string> };

const centerOf = (s: FloorMapShape) => {
  if (isUnifiedObjectShape(s)) return objectPlacement(s).center;
  const b = shapeBounds(s);
  return b ? boundsCenter(b) : null;
};

/**
 * The walls a room shows: every wall that faces it, shared or not. A wall that only touches one of its corners (the
 * next room's stub) is not one of them (blind review 17 dec: it floated beside the kitchen in 3D).
 */
export function focusWallIds(room: FloorMapShape, shapes: FloorMapShape[]): Set<string> {
  return new Set(wallsAroundRoom(room, shapes).map((w) => w.id));
}

/**
 * The shapes shown while one room is: the room, its walls and their openings, what stands in it, what was made since,
 * and everything on other plans (not drawn here anyway). The drawing under the plan stays.
 */
export function roomFocusShapes(shapes: FloorMapShape[], focus: Focus | null): FloorMapShape[] {
  if (!focus) return shapes;
  const room = shapes.find((s) => s.id === focus.roomId && s.type === 'room');
  if (!room) return shapes;
  const planId = room.planId ?? null;
  const walls = focusWallIds(room, shapes);
  return shapes.filter((s) => {
    if (s.id === room.id || !focus.known.has(s.id)) return true;
    if (planId && s.planId && s.planId !== planId) return true;
    if (s.type === 'room') return false;
    if (s.type === 'wall') return walls.has(s.id);
    if (s.type === 'opening' || s.parentWallId) return !!s.parentWallId && walls.has(s.parentWallId);
    if (s.type === 'image') return true;
    const at = centerOf(s);
    if (!at) return true;
    const inRoom = roomAt(shapes, planId, at);
    if (inRoom) return inRoom.id === room.id;
    // In no room: in the thickness of one of its walls (a radiator, a hung cabinet) it is the room's; out in the
    // garden or in a neighbour's wall it is not.
    return !!s.wallRelative?.wallId && walls.has(s.wallRelative.wallId);
  });
}

/** What the views show now (render), with the room focus applied. */
export function useRoomFocusShapes(shapes: FloorMapShape[]): FloorMapShape[] {
  const focus = useEditorUiStore((s) => s.roomFocus);
  return useMemo(() => roomFocusShapes(shapes, focus), [shapes, focus]);
}

/** What a tool may snap to or collide with now (callbacks). */
export function viewShapes(shapes: FloorMapShape[]): FloorMapShape[] {
  return roomFocusShapes(shapes, useEditorUiStore.getState().roomFocus);
}

/** The walls hidden by the focus, for the hairline of the rest of the home. */
export function hiddenWalls(shapes: FloorMapShape[], focus: Focus | null, planId: string | null): FloorMapShape[] {
  if (!focus) return [];
  const shown = new Set(roomFocusShapes(shapes, focus).map((s) => s.id));
  return shapes.filter((s) => s.type === 'wall' && !shown.has(s.id) && (!planId || !s.planId || s.planId === planId));
}

/** The rooms one can show alone on the plan in view, named, in reading order. */
export function focusableRooms(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'sv'));
}

/** Show this room alone, in the view one is in: the plan frames it, 3D turns to it. */
export function showOnlyRoom(roomId: string): void {
  const store = useFloorMapStore.getState();
  const room = store.shapes.find((s) => s.id === roomId && s.type === 'room');
  if (!room) return;
  const ui = useEditorUiStore.getState();
  ui.setRoomFocus({ roomId, known: new Set(store.shapes.map((s) => s.id)) });
  // A selection outside the room would be invisible and still be what Delete takes.
  const shown = new Set(viewShapes(store.shapes).map((s) => s.id));
  store.setSelectedShapeIds(store.selectedShapeIds.filter((id) => shown.has(id)));
  if (store.viewMode === '3d') ui.setFocusRoomId(roomId);
  // The room's floor, not its walls: a long wall shared with the hall would pull the room off centre.
  else if (store.viewMode === 'floor') frameBesideDock(boxOf([roomId]), 0.7);
}

export function showWholeHome(): void {
  useEditorUiStore.getState().setRoomFocus(null);
}
