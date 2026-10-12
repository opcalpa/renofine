/**
 * Selecting several objects in the wall view, with the plan's rules:
 * Shift-click adds or removes one; a drag on empty wall draws a box —
 * left→right takes what lies wholly inside, right→left everything it
 * touches. Space held (or the middle button) pans instead.
 *
 * The selection lives in the store (`selectedShapeIds`), so the multi
 * details panel from the plan edits it as is. `selectedObjectId` stays the
 * view's single selection: it is set when exactly one object is selected
 * and drives the single-object grips and details.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';

export interface ElevBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

/** Ids a box from `start` to `end` (layer px) picks, by the plan's window/crossing rule. */
export function boxHits(boxes: Map<string, ElevBox>, start: Point, end: Point): string[] {
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  const crossing = end.x < start.x;
  const hits: string[] = [];
  boxes.forEach((b, id) => {
    const inside = b.x >= minX && b.x + b.width <= maxX && b.y >= minY && b.y + b.height <= maxY;
    const touches = b.x + b.width >= minX && b.x <= maxX && b.y + b.height >= minY && b.y <= maxY;
    if (inside || (crossing && touches)) hits.push(id);
  });
  return hits;
}

export function useElevationSelection(
  segmentObjectIds: string[],
  selectedObjectId: string | null,
  setSelectedObjectId: (id: string | null) => void,
  segmentKey: number
) {
  const storeSelection = useFloorMapStore((s) => s.selectedShapeIds);
  const inView = storeSelection.filter((id) => segmentObjectIds.includes(id));
  /** Two or more objects on this wall selected together; empty otherwise. */
  const multiIds = inView.length > 1 ? inView : [];

  // Filled while the objects render; read when a box is let go.
  const boxesRef = useRef(new Map<string, ElevBox>());
  boxesRef.current = new Map();

  const [marquee, setMarquee] = useState<{ start: Point; end: Point } | null>(null);
  const spaceRef = useRef(false);

  const apply = useCallback(
    (ids: string[]) => {
      useFloorMapStore.getState().setSelectedShapeIds(ids);
      setSelectedObjectId(ids.length === 1 ? ids[0] : null);
      const ui = useEditorUiStore.getState();
      if (ids.length !== 1 && ui.objectDetailsId) ui.setObjectDetailsId(null);
    },
    [setSelectedObjectId]
  );

  const current = useCallback(() => {
    const ids = useFloorMapStore.getState().selectedShapeIds.filter((id) => segmentObjectIds.includes(id));
    if (ids.length > 1) return ids;
    return selectedObjectId ? [selectedObjectId] : [];
  }, [selectedObjectId, segmentObjectIds]);

  /** A click on an object: Shift toggles it in the selection, a plain click selects only it. */
  const clickObject = useCallback(
    (id: string, shift: boolean) => {
      if (!shift) return apply([id]);
      const ids = current();
      apply(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    },
    [apply, current]
  );

  const clear = useCallback(() => apply([]), [apply]);

  const finishMarquee = useCallback(
    (end: Point, shift: boolean) => {
      if (!marquee) return;
      const hits = boxHits(boxesRef.current, marquee.start, end);
      apply(shift ? Array.from(new Set([...current(), ...hits])) : hits);
      setMarquee(null);
    },
    [apply, current, marquee]
  );

  // The plan's selection is not this wall's: start clean, and again on the next wall.
  useEffect(() => {
    useFloorMapStore.getState().setSelectedShapeIds([]);
  }, [segmentKey]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.key !== ' ' || typing(e)) return;
      spaceRef.current = true;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  return { multiIds, boxesRef, marquee, setMarquee, spaceRef, clickObject, clear, finishMarquee };
}
