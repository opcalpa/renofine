/**
 * An object's derived room (geometry/objectRooms.ts) reaches its post in the room's
 * list: when an object's roomId changes on the canvas, room_items.room_id follows,
 * so Rumsdetaljer and the worker view list it under the room it now stands in
 * (granskning beslut 4, TWIN-01). Undo changes roomId back and the mirror follows.
 *
 * Moving an object out of every room leaves the post where it was: a post with
 * no room drops out of every list, which is worse than a stale room.
 * A shape seen for the first time (plan load, plan switch) is remembered, not written.
 */
import { supabase } from '@/integrations/supabase/client';
import { useFloorMapStore } from '../../store';
import { isUnifiedObjectShape } from '../objects/objectModel';
import { writesToProject } from './projectWrites';

/** A drag crosses rooms many times; write where it ends up. */
const SETTLE_MS = 800;

export function startObjectRoomMirror(): () => void {
  const known = new Map<string, string | undefined>();
  const pending = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    const projectId = useFloorMapStore.getState().currentProjectId;
    if (!projectId || !writesToProject()) {
      pending.clear();
      return;
    }
    for (const [shapeId, roomId] of pending) {
      supabase
        .from('room_items')
        .update({ room_id: roomId })
        .eq('floor_map_shape_id', shapeId)
        .eq('project_id', projectId)
        .then(({ error }) => {
          if (error) console.error('Failed to move room item to its new room:', error);
        });
    }
    pending.clear();
  };

  const look = (shapes: ReturnType<typeof useFloorMapStore.getState>['shapes']) => {
    for (const s of shapes) {
      if (!isUnifiedObjectShape(s)) continue;
      const now = s.roomId ?? undefined;
      if (!known.has(s.id)) {
        known.set(s.id, now);
        continue;
      }
      if (known.get(s.id) === now) continue;
      known.set(s.id, now);
      if (now) pending.set(s.id, now);
      else pending.delete(s.id);
    }
    if (pending.size > 0) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, SETTLE_MS);
    }
  };

  look(useFloorMapStore.getState().shapes);
  const unsubscribe = useFloorMapStore.subscribe((state, prev) => {
    if (state.currentPlanId !== prev.currentPlanId) known.clear();
    if (state.shapes !== prev.shapes) look(state.shapes);
  });
  return () => {
    unsubscribe();
    if (timer) {
      clearTimeout(timer);
      flush();
    }
  };
}
