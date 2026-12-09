/**
 * What a click means on a thing in 3D: Shift adds or takes away; a plain click on one of several selects only it,
 * unless a double-click follows; a part of a möbel selects the whole möbel, a second click goes in to the part;
 * double-click opens Detaljer; right-click opens the menu on it. (Step 4 of en sanning per sak shares this with the
 * plan and the wall view, which have their own copies today.)
 */
import { useCallback, useEffect, useRef } from 'react';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { isSizedObject } from '../../editor/objects/objectSize';

/** A click on one of several selected waits this long for a second click before it selects only that one. */
const COLLAPSE_DELAY_MS = 300;

export function useSceneClicks(onMenu: (x: number, y: number) => void) {
  /** What was selected before a wall's click, so the double-click that follows can put it back. */
  const collapse = useRef<number | null>(null);
  const cancelCollapse = () => {
    if (collapse.current !== null) window.clearTimeout(collapse.current);
    collapse.current = null;
  };
  useEffect(() => cancelCollapse, []);

  /** Shift adds or takes away; a plain click on one of several selects only it, unless a double-click follows. */
  const clickObject = useCallback((id: string, adding: boolean) => {
    useEditorUiStore.getState().setWorktopDetailsIds(null);
    cancelCollapse();
    const store = useFloorMapStore.getState();
    const ids = store.selectedShapeIds;
    if (adding) {
      store.setSelectedShapeIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
      return;
    }
    if (ids.length > 1 && ids.includes(id)) {
      collapse.current = window.setTimeout(() => useFloorMapStore.getState().setSelectedShapeId(id), COLLAPSE_DELAY_MS);
      return;
    }
    // A part of a möbel selects the whole möbel, as in the plan; a second click goes in to the part.
    const groupId = store.shapes.find((s) => s.id === id)?.groupId;
    if (groupId) {
      store.setSelectedShapeIds(store.shapes.filter((s) => s.groupId === groupId).map((s) => s.id));
      return;
    }
    store.setSelectedShapeId(id);
  }, []);
  const openObject = useCallback((id: string) => {
    cancelCollapse();
    const store = useFloorMapStore.getState();
    const ids = store.selectedShapeIds;
    const several = ids.length > 1 && ids.includes(id);
    if (several && store.shapes.filter((s) => ids.includes(s.id)).every(isSizedObject)) {
      useEditorUiStore.getState().setMultiDetailsOpen(true);
      return;
    }
    store.setSelectedShapeId(id);
    useEditorUiStore.getState().setObjectDetailsId(id);
  }, []);
  const menuOnObject = useCallback((id: string, x: number, y: number) => {
    cancelCollapse();
    const store = useFloorMapStore.getState();
    if (!store.selectedShapeIds.includes(id)) store.setSelectedShapeId(id);
    onMenu(x, y);
  }, [onMenu]);
  return { cancelCollapse, clickObject, openObject, menuOnObject };
}
