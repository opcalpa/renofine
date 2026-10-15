/**
 * Dela rum (room-boundaries-and-free-rooms step 1): click where the line
 * starts and where it ends, from wall to wall across a room, and the room is
 * two — the kitchen end of a living room. The line is a room boundary: it
 * closes both loops but is no wall. The part holding the name keeps the name
 * and the room's record (the reconciler does that). Esc cancels.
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

const REACH_PX = 10;

const liveRooms = () => useFloorMapStore.getState().shapes.filter((s) => s.type === 'room' && !s.metadata?.detached).length;

export class RoomSplitTool extends BaseTool {
  readonly id = 'room_split';
  private start: Point | null = null;
  private last: Point | null = null;

  deactivate(): void {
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
    execute('wall.draw', { points: [from, p], wallKind: 'boundary' });
    const split = liveRooms() > before;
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
