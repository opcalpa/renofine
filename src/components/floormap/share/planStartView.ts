/**
 * Where a shared link starts (beslut-fable-2026-12-14 § 3): `?view=plan|wall|3d|walk` and `&room=<rummets namn>`.
 * An unknown view is the plan. Gå runt without a room starts in the hall when there is one, else the largest room.
 */
import { useEffect, useRef } from 'react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { busiestWall } from '../PlannerViewSwitch';
import { polygonAreaM2 } from '../utils/floorZones';
import type { FloorMapShape } from '../types';
import type { PlanLinkView } from '@/services/planShareLinks';

const HALL = /hall|entr[ée]|entrance|flur|vestib/i;

const pointsOf = (room: FloorMapShape) => (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('sv') === b.trim().toLocaleLowerCase('sv');

/** The room a link names, the hall, or the largest room: the one a visitor is stood in. */
export function startRoomOf(rooms: FloorMapShape[], name: string | null, preferHall: boolean): FloorMapShape | undefined {
  if (name) {
    const named = rooms.find((r) => r.name && sameName(r.name, name));
    if (named) return named;
  }
  if (preferHall) {
    const hall = rooms.find((r) => r.name && HALL.test(r.name));
    if (hall) return hall;
  }
  return rooms.reduce<FloorMapShape | undefined>((a, r) => (!a || polygonAreaM2(pointsOf(r)) > polygonAreaM2(pointsOf(a)) ? r : a), undefined);
}

/** Puts the planner in the link's view once, as soon as the drawing has its rooms. */
export function usePlanStartView(view: PlanLinkView, roomName: string | null): void {
  const done = useRef(false);
  useEffect(() => {
    const apply = (): boolean => {
      const { shapes, currentPlanId } = useFloorMapStore.getState();
      if (!currentPlanId || shapes.length === 0) return false;
      done.current = true;
      const rooms = shapes.filter((s) => s.type === 'room' && (!s.planId || s.planId === currentPlanId) && pointsOf(s).length > 2);
      const ui = useEditorUiStore.getState();
      const floor = useFloorMapStore.getState();
      const named = roomName ? startRoomOf(rooms, roomName, false) : undefined;
      if (view === 'plan') {
        if (named && roomName) floor.setSelectedShapeIds([named.id]);
        return true;
      }
      if (view === 'wall') {
        const room = startRoomOf(rooms, roomName, false);
        if (room) ui.setElevationRequest({ roomShapeId: room.id, wallId: busiestWall(room, shapes) });
        return true;
      }
      if (view === '3d') {
        if (named && roomName) ui.setFocusRoomId(named.id);
        ui.setMode3d('orbit');
        floor.setViewMode('3d');
        return true;
      }
      // Gå runt, exactly as the view switch does it from the plan: framed on the room, then stood in it.
      const room = startRoomOf(rooms, roomName, true);
      if (room) {
        ui.setFocusRoomId(room.id);
        ui.setWalkRoomId(room.id);
      }
      ui.setMode3d('orbit');
      floor.setViewMode('3d');
      return true;
    };
    if (apply()) return;
    const unsubscribe = useFloorMapStore.subscribe(() => {
      if (!done.current && apply()) unsubscribe();
    });
    return unsubscribe;
  }, [view, roomName]);
}
