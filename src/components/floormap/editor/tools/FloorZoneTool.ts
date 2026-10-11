/**
 * FloorZoneTool — draw a golvzon inside a room. Drag for a rectangle; click
 * corner by corner for any other shape and finish with a double-click, a click
 * on the first corner, or Enter. The zone belongs to the room whose
 * Golvdetaljer panel is open (or the room the first point lands in), is one
 * undo step, and opens in the panel straight away for its material.
 */

import { v4 as uuidv4 } from 'uuid';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm } from '../core/units';
import { Point, useEditorUiStore } from '../state/uiStore';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { roomAt } from '../../utils/floorZones';
import { pointInPolygon } from '../../utils/roomItemLink';

/** Below this drag (world units ≈ 150 mm) a press is a click, not a rectangle. */
const MIN_DRAG = 15;
/** Screen px within which a click closes the polygon on its first corner. */
const CLOSE_PX = 10;
/** Screen px within which the two clicks of a double-click count as one spot. */
const SAME_SPOT_PX = 5;
const DOUBLE_CLICK_MS = 400;

export class FloorZoneTool extends BaseTool {
  readonly id = 'floor_zone';

  private room: FloorMapShape | null = null;
  private dragStart: Point | null = null;
  private points: Point[] = [];
  /** The previous corner click, to tell a double-click on the same spot. */
  private lastClick: { at: Point; time: number } | null = null;

  deactivate(): void {
    this.reset();
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  private snapAt(e: ToolPointerEvent, anchor?: Point) {
    return snap({ point: e.world, anchor, disabled: e.metaOrCtrl });
  }

  /** The room the zone goes into: the open panel's room, else the one under the point. */
  private targetRoom(p: Point): FloorMapShape | null {
    const store = useFloorMapStore.getState();
    const panelId = this.ui().roomPanelId;
    const panelRoom = panelId ? store.shapes.find((s) => s.id === panelId && s.type === 'room') : null;
    const pts = (panelRoom?.coordinates as { points?: Point[] } | undefined)?.points;
    if (panelRoom && pts && pointInPolygon(p, pts)) return panelRoom;
    return roomAt(store.shapes, store.currentPlanId, p) ?? panelRoom ?? null;
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    const p = this.snapAt(e, this.points.at(-1)).point;
    if (this.points.length === 0) {
      this.room = this.targetRoom(p);
      if (!this.room) return;
    }
    this.dragStart = p;
  }

  onPointerMove(e: ToolPointerEvent): void {
    const last = this.points.at(-1);
    const result = this.snapAt(e, this.dragStart ?? last);
    this.ui().setSnapFeedback(result.glyphs, result.guides);
    const p = result.point;
    if (this.dragStart && this.points.length === 0 && Math.hypot(p.x - this.dragStart.x, p.y - this.dragStart.y) >= MIN_DRAG) {
      const a = this.dragStart;
      this.ui().setDraft(
        [a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }, a],
        p,
        `${formatWorldAsMm(Math.abs(p.x - a.x))} × ${formatWorldAsMm(Math.abs(p.y - a.y))}`
      );
      return;
    }
    if (last) this.ui().setDraft([...this.points, p], p, formatWorldAsMm(Math.hypot(p.x - last.x, p.y - last.y)));
  }

  onPointerUp(e: ToolPointerEvent): void {
    const start = this.dragStart;
    this.dragStart = null;
    if (!start || !this.room) return;
    const p = this.snapAt(e, start).point;
    // A drag on the first press is a rectangle.
    if (this.points.length === 0 && Math.abs(p.x - start.x) >= MIN_DRAG && Math.abs(p.y - start.y) >= MIN_DRAG) {
      this.commit([start, { x: p.x, y: start.y }, p, { x: start.x, y: p.y }]);
      return;
    }
    // Otherwise each click is a corner; a click on the first corner closes.
    const first = this.points[0];
    const zoom = useFloorMapStore.getState().viewState.zoom || 1;
    if (first && this.points.length >= 3 && Math.hypot(start.x - first.x, start.y - first.y) <= CLOSE_PX / zoom) {
      this.commit(this.points);
      return;
    }
    // A second click on the same spot within the double-click window finishes.
    const now = performance.now();
    const prev = this.lastClick;
    this.lastClick = { at: e.screen, time: now };
    if (prev && this.points.length >= 3 && now - prev.time < DOUBLE_CLICK_MS && Math.hypot(e.screen.x - prev.at.x, e.screen.y - prev.at.y) <= SAME_SPOT_PX) {
      this.commit(this.points);
      return;
    }
    const last = this.points.at(-1);
    if (!last || Math.hypot(start.x - last.x, start.y - last.y) > 1 / zoom) this.points.push(start);
    this.ui().setDraft(this.points, start, null);
  }

  onDoubleClick(): void {
    // Handled in onPointerUp: Konva counts two quick clicks on different spots
    // as a double-click and then misses the real one.
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' && this.points.length >= 3) {
      this.commit(this.points);
      return true;
    }
    if (e.key === 'Backspace' && this.points.length > 0) {
      this.points.pop();
      this.ui().setDraft(this.points, this.points.at(-1) ?? null, null);
      return true;
    }
    if (e.key === 'Escape') {
      // First Escape drops the half-drawn zone, the next one leaves the tool.
      if (this.points.length > 0 || this.dragStart) this.reset();
      else this.leave();
      return true;
    }
    return false;
  }

  private commit(points: Point[]): void {
    const room = this.room;
    this.reset();
    if (!room) return;
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === room.id);
    if (!fresh) return;
    const zone = { id: uuidv4(), points: points.map((p) => ({ x: p.x, y: p.y })) };
    execute('shape.update', { id: room.id, updates: { floorZones: [...(fresh.floorZones ?? []), zone] } });
    this.leave();
    this.ui().setRoomPanelId(room.id, zone.id);
  }

  private leave(): void {
    useFloorMapStore.getState().setActiveTool('select');
  }

  private reset(): void {
    this.room = null;
    this.dragStart = null;
    this.points = [];
    this.lastClick = null;
    this.ui().setDraft([], null, null);
    this.ui().setSnapFeedback([], []);
  }
}
