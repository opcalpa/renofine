/**
 * Dela rum (room-boundaries-and-free-rooms step 1): click where the line
 * starts and where it ends, from wall to wall across a room, and the room is
 * two — the kitchen end of a living room. The line is a room boundary: it
 * closes both loops but is no wall. The part holding the name keeps the name
 * and the room's record (the reconciler does that). Esc cancels.
 *
 * A room outside a wall loop (the import's rooms stage, a hand-shaped floor)
 * is cut on its own outline instead (beslut M, 19 Oct): the ends snap to the
 * outline, a line that stops short is carried to it, and the cut is kept as
 * the same room boundary so it shows and the walls agree with it later.
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm } from '../core/units';
import { Point, useEditorUiStore } from '../state/uiStore';
import { useFloorMapStore } from '../../store';
import { snapToWallLine } from '../geometry/wallLineSnap';
import { chordThrough, ringArea, snapToOutline, splitAlong } from '../geometry/splitFreeRoom';
import { inheritedFloor } from '../geometry/roomReconciler';
import { transaction } from '../core/executor';
import { worldToMm } from '../core/units';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { polygonCentroid } from '../../utils/floorZones';

const REACH_PX = 10;

const liveRooms = () => useFloorMapStore.getState().shapes.filter((s) => s.type === 'room' && !s.metadata?.detached).length;

/** Rooms on this plan that no wall loop holds: they are cut on their own outline. */
const freeRooms = (): FloorMapShape[] => {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return shapes.filter(
    (s) => s.type === 'room' && !s.metadata?.detached && !s.metadata?.boundToWalls && !s.hidden && (!currentPlanId || !s.planId || s.planId === currentPlanId)
  );
};
const outline = (room: FloorMapShape) => (room.coordinates as PolygonCoordinates)?.points ?? [];
const m2 = (world2: number) => parseFloat(((worldToMm(1) * worldToMm(1) * world2) / 1_000_000).toFixed(2));

/** Cut a free room along the line a–b; false when the line does not cross one. */
function splitFreeRoom(a: Point, b: Point): boolean {
  for (const room of freeRooms()) {
    const points = outline(room);
    const chord = chordThrough(points, a, b);
    const halves = chord && splitAlong(points, chord);
    if (!chord || !halves) continue;
    // The half under the room's name keeps the name, record and floor; the other is new. The name sits at the area centroid.
    const centre = polygonCentroid(points);
    const [h0, h1] = halves;
    const keepFirst = inside(centre, h0) || (!inside(centre, h1) && ringArea(h0) >= ringArea(h1));
    const [keep, other] = keepFirst ? [h0, h1] : [h1, h0];
    const rooms = useFloorMapStore.getState().shapes.filter((s) => s.type === 'room' && !s.metadata?.detached).length;
    // An imported room's new half is asked about in the import's own questions, not in a dialog over the stages.
    const naming = room.metadata?.importId
      ? { importId: room.metadata.importId, importName: room.metadata.importName, importUnnamed: true }
      : { needsNaming: true };
    transaction(i18n.t('floormap.roomSplit.undo', 'Dela rum'), () => {
      execute('shape.update', { id: room.id, updates: { coordinates: { points: keep }, area: m2(ringArea(keep)) } });
      execute('shape.add', {
        shape: {
          type: 'room',
          coordinates: { points: other },
          name: `Rum ${rooms + 1}`,
          area: m2(ringArea(other)),
          planId: room.planId,
          zIndex: room.zIndex,
          ...inheritedFloor(room),
          metadata: naming,
        } as FloorMapShape,
      });
      execute('wall.draw', { points: [chord.from, chord.to], wallKind: 'boundary' });
    });
    return true;
  }
  return false;
}

function inside(p: Point, polygon: Point[]): boolean {
  let c = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export class RoomSplitTool extends BaseTool {
  readonly id = 'room_split';
  private start: Point | null = null;
  private last: Point | null = null;

  /** The page says how the tool works the moment it is picked (blind review 19 Oct: a cursor alone told nothing). */
  activate(): void {
    // At the top with the app's other notes: at the bottom it lay where the line is clicked to its end.
    toast.info(i18n.t('floormap.roomSplit.hint', 'Klicka där linjen börjar och där den slutar, över rummet från kant till kant. Rummet blir två, utan att en vägg byggs.'), {
      id: 'room-split-hint',
    });
  }

  deactivate(): void {
    toast.dismiss('room-split-hint');
    this.start = null;
    this.last = null;
    useEditorUiStore.getState().setDraft([], null, null);
    useEditorUiStore.getState().setSnapFeedback([], []);
  }

  /** Onto another wall's end or centre line when near one, else where the pointer is. */
  private point(e: ToolPointerEvent): Point {
    const store = useFloorMapStore.getState();
    const result = snap({ point: e.world, anchor: this.start ?? undefined, disabled: e.metaOrCtrl, forceOrtho: e.shiftKey });
    useEditorUiStore.getState().setSnapFeedback(result.glyphs, result.guides);
    if (result.glyphs.some((g) => g.kind === 'endpoint') || e.metaOrCtrl) return result.point;
    // A room without walls: onto its own outline, corner first.
    const reach = REACH_PX / store.viewState.zoom;
    for (const room of freeRooms()) {
      const hit = snapToOutline(e.world, outline(room), reach);
      if (!hit) continue;
      useEditorUiStore.getState().setSnapFeedback([{ kind: hit.corner ? 'endpoint' : 'midpoint', at: hit.point }], []);
      return hit.point;
    }
    return snapToWallLine(result.point, store.shapes, store.currentPlanId, REACH_PX / store.viewState.zoom)?.point ?? result.point;
  }

  onPointerMove(e: ToolPointerEvent): void {
    this.last = this.point(e);
    const label = this.start ? formatWorldAsMm(Math.hypot(this.last.x - this.start.x, this.last.y - this.start.y)) : null;
    useEditorUiStore.getState().setDraft(this.start ? [this.start] : [], this.last, label);
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    const p = this.point(e);
    if (!this.start) {
      this.start = p;
      useEditorUiStore.getState().setDraft([p], p, null);
      return;
    }
    const from = this.start;
    this.start = null;
    useEditorUiStore.getState().setDraft([], null, null);
    if (Math.hypot(p.x - from.x, p.y - from.y) < 1) return;
    const before = liveRooms();
    const split = splitFreeRoom(from, p) || (execute('wall.draw', { points: [from, p], wallKind: 'boundary' }), liveRooms() > before);
    toast[split ? 'success' : 'info'](
      split
        ? i18n.t('floormap.roomSplit.done', 'Rummet är delat i två')
        : i18n.t('floormap.roomSplit.notClosed', 'Linjen ligger kvar, men den når inte vägg till vägg: dra den från en vägg till en annan för att dela rummet.')
    );
    useFloorMapStore.getState().setActiveTool('select');
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (e.key !== 'Escape') return false;
    this.deactivate();
    useFloorMapStore.getState().setActiveTool('select');
    return true;
  }
}
