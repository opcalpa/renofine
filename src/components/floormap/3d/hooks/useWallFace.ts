/**
 * The picked part of a selected wall's face (dom 9 dec D2): the face the click landed on and the room's stretch of it.
 * Only while that wall alone is selected; a wall selected some other way (the plan, Shift) has no face.
 */
import { useMemo } from 'react';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { faceSpanAt } from '../wallFace';

export function useWallFace(wall: FloorMapShape | null) {
  const pick = useEditorUiStore((s) => s.wallFace);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  return useMemo(() => {
    if (!wall || !pick || pick.wallId !== wall.id) return null;
    // The stored wall, not the scene's copy: the rooms are read in the plan's units, as the right-click reads them.
    const stored = shapes.find((s) => s.id === wall.id);
    if (!stored) return null;
    return { side: pick.side, t: pick.t, ...faceSpanAt(stored, pick.side, pick.t, shapes, planId) };
  }, [wall, pick, shapes, planId]);
}
