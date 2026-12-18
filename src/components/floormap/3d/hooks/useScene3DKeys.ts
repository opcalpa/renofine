/**
 * The plan's keys in 3D (dom 3 dec § 1.2): Esc lets go of one thing at a time, arrows nudge, Delete takes what is
 * selected, R/F/O/D as on the plan, ⌘A selects what the view shows, and the history and the clipboard.
 */

import { useEffect, type MutableRefObject } from 'react';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { sceneShapes, showRoomAgain } from '../isolate';
import { showWholeHome } from '../../editor/roomFocus';
import { sceneGesture } from '../scene/clickSlop';
import { arrowDirection, currentViewDir, nudgeStepMM } from '../utils/nudge3d';
import { mmToWorld } from '../../editor/core/units';
import { beginGesture, endGesture, redo, undo } from '../../editor/core/executor';
import { execute } from '../../editor/core/commands';
import { modalOpen } from '../../editor/core/modalOpen';
import { deleteWithUndo } from '../../editor/core/deleteWithUndo';
import { copySelection, cutSelection, pasteClipboard } from '../../editor/core/clipboard';
import { pointerFloor, pointerWall } from './usePointerFloor';
import { isUnifiedObjectShape, objectPlacement } from '../../editor/objects/objectModel';
import { keepClear } from '../../editor/objects/objectClearance';
import { applySettledUnit, isStandingUnit, settleUnit } from '../../editor/objects/settleUnit';
import type { OpeningKind } from '../utils/openingGhost';
import { flipSofaUpdates } from '../../editor/objects/sofaEnds';

interface Held {
  placingId: string | null;
  placingOpening: OpeningKind | null;
  drawingWall: boolean;
}

export function useScene3DKeys({
  isReadOnly,
  mode,
  tools,
  setPlacingId,
  setPlacingOpening,
  setDrawingWall,
  toggleMeasuring,
}: {
  isReadOnly: boolean;
  mode: 'orbit' | 'walk';
  /** What is in hand, read by the keys without re-binding them on every change. */
  tools: MutableRefObject<Held>;
  setPlacingId: (id: string | null) => void;
  setPlacingOpening: (kind: OpeningKind | null) => void;
  setDrawingWall: (on: boolean) => void;
  /** T: Mät in hand, or put down. */
  toggleMeasuring: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (modalOpen()) return;
      // Esc lets go of one thing at a time (dom 3 dec § 1.2, rättad samma natt): what is being placed or drawn, then
      // the möbel shown alone, last the selection. The möbel view comes before the selection because its bar says
      // "Visa rummet igen (Esc)" and the möbel is nearly always selected there: one press must keep that promise,
      // and the selection stays so Esc and back is a blink (dom 2 dec). The wall tool takes its own Esc.
      if (e.key === 'Escape') {
        const held = tools.current;
        if (held.drawingWall) return;
        if (held.placingId || held.placingOpening || sceneGesture.placing) {
          setPlacingId(null);
          setPlacingOpening(null);
          return;
        }
        if (useEditorUiStore.getState().isolatedGroupId) {
          showRoomAgain();
          return;
        }
        // The room shown alone goes last, after the selection: one works long in it.
        if (!useFloorMapStore.getState().selectedShapeIds.length && useEditorUiStore.getState().roomFocus) {
          showWholeHome();
          return;
        }
        useFloorMapStore.getState().clearSelection();
        return;
      }
      // Arrows nudge the selection, along the floor as the camera sees it; walking keeps them for its steps.
      if (!isReadOnly && mode === 'orbit' && e.key.startsWith('Arrow') && !e.metaKey && !e.ctrlKey) {
        const { shapes, selectedShapeIds } = useFloorMapStore.getState();
        const ids = shapes.filter((s) => selectedShapeIds.includes(s.id) && isUnifiedObjectShape(s) && !s.locked).map((s) => s.id);
        const view = currentViewDir();
        const d = view ? arrowDirection(e.key, view) : null;
        if (!ids.length || !d) return;
        e.preventDefault();
        const step = mmToWorld(nudgeStepMM(e));
        let dx = d.x * step;
        let dy = d.y * step;
        // One thing on its own stops against what it meets, as a drag does (Carl 1 dec: "krocka ... åt vilket håll").
        const one = ids.length === 1 ? shapes.find((s) => s.id === ids[0]) : undefined;
        if (one && !one.wallRelative?.wallId) {
          const from = objectPlacement(one).center;
          const to = keepClear(one, { x: from.x + dx, y: from.y + dy }, sceneShapes(shapes));
          dx = to.x - from.x;
          dy = to.y - from.y;
        }
        // A furniture or several standing things: the placement rule moves them as one, no snap on a nudge (dom 8 dec).
        const picked = shapes.filter((s) => ids.includes(s.id));
        if (isStandingUnit(picked)) {
          const seen = sceneShapes(shapes);
          const lead = picked[0];
          const from = objectPlacement(lead).center;
          beginGesture('Flytta');
          applySettledUnit(
            settleUnit({
              lead,
              members: picked.slice(1),
              target: { x: from.x + dx, y: from.y + dy },
              shapes: seen,
              planId: useFloorMapStore.getState().currentPlanId,
              attached: false,
              free: false,
              reach: { capture: 0, release: 0, edge: 0, alongMm: 0 },
            })
          );
          endGesture();
          return;
        }
        if (Math.hypot(dx, dy) < 1e-6) return;
        execute('shape.move', { ids, dx, dy });
        return;
      }
      // Delete takes what is selected, as on the plan: objects, doors and windows, walls (dom 3 dec § 1.2). A room is
      // not deleted from 3D: a click on its floor is about the floor.
      if (!isReadOnly && (e.key === 'Delete' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey) {
        const { shapes, selectedShapeIds, clearSelection } = useFloorMapStore.getState();
        const ids = shapes
          .filter((s) => selectedShapeIds.includes(s.id) && !s.locked && (isUnifiedObjectShape(s) || s.type === 'opening' || s.type === 'wall'))
          .map((s) => s.id);
        if (!ids.length) return;
        e.preventDefault();
        deleteWithUndo(ids);
        clearSelection();
        return;
      }
      // The plan's letters, in orbit only (walking keeps its keys): R turns an object 90°, F flips a door,
      // O opens the library, D puts a door in hand.
      if (!isReadOnly && mode === 'orbit' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const letter = e.key.toLowerCase();
        const store = useFloorMapStore.getState();
        const one = store.selectedShapeIds.length === 1 ? store.shapes.find((s) => s.id === store.selectedShapeIds[0]) : undefined;
        if (letter === 'r' && one && isUnifiedObjectShape(one) && !one.locked) {
          e.preventDefault();
          execute('object.rotate', { id: one.id, degrees: 90 });
          return;
        }
        if (letter === 'f' && one?.type === 'opening' && !one.locked) {
          e.preventDefault();
          execute('opening.flip', { id: one.id });
          return;
        }
        // F turns a sofa's ends the other way (sofa-ends-and-corner): the chaise to the other side.
        const sofaFlip = letter === 'f' && one && !one.locked ? flipSofaUpdates(one, store.shapes) : null;
        if (sofaFlip && one) {
          e.preventDefault();
          execute('shape.update', { id: one.id, updates: sofaFlip });
          return;
        }
        if (letter === 't') {
          e.preventDefault();
          toggleMeasuring();
          return;
        }
        if (letter === 'o') {
          e.preventDefault();
          useEditorUiStore.getState().requestPalette();
          return;
        }
        if (letter === 'd') {
          e.preventDefault();
          // A door goes in a wall of the room: the möbel shown alone lets the room back first (review 3 dec, fynd 5).
          showRoomAgain();
          setPlacingId(null);
          setDrawingWall(false);
          setPlacingOpening('door');
          return;
        }
      }
      // ⌘A selects everything the view shows: walls, doors and windows, objects (in the möbel view, the möbel).
      if (!isReadOnly && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        const { shapes, currentPlanId, setSelectedShapeIds } = useFloorMapStore.getState();
        const isolatedId = useEditorUiStore.getState().isolatedGroupId;
        const ids = sceneShapes(shapes)
          .filter((s) => (!currentPlanId || !s.planId || s.planId === currentPlanId) && !s.locked)
          .filter((s) => (isolatedId ? s.groupId === isolatedId : isUnifiedObjectShape(s) || s.type === 'opening' || s.type === 'wall'))
          .map((s) => s.id);
        e.preventDefault();
        setSelectedShapeIds(ids);
        return;
      }
      if (isReadOnly || !(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      } else if (key === 'c' || key === 'x' || key === 'v' || key === 'd') {
        // The plan's clipboard in 3D too (Carl 30 nov: copy shelves to make legs): the same commands, the same places.
        const ids = useFloorMapStore.getState().selectedShapeIds;
        const done =
          key === 'c' ? copySelection() > 0
          : key === 'x' ? cutSelection() > 0
          : key === 'v' ? pasteClipboard(pointerFloor(), pointerWall()).length > 0
          : ids.length > 0 && (execute('selection.duplicate', { ids }), true);
        if (done) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isReadOnly, mode, tools, setPlacingId, setPlacingOpening, setDrawingWall, toggleMeasuring]);
}
