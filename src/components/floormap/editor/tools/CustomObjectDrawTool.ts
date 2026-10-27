/**
 * CustomObjectDrawTool — "Rita eget objekt". Not a rail tool of its own: the
 * object tool hands its events here while the picked catalog entry is the
 * draw entry, so the object panel stays the one place objects come from.
 *
 * Two gestures, one tool (the RoomRectTool / WallTool patterns combined):
 * - drag → a rectangle, finished on release;
 * - click → a polygon, one corner per click (L-shaped sofa, corner desk),
 *   finished by clicking the first corner, double-clicking or Enter.
 * Backspace removes the last corner, Escape cancels. Snapping (grid, 45°,
 * walls) is the shared SnapEngine; Cmd/Ctrl suspends it.
 */

import { BaseTool, ToolPointerEvent } from './BaseTool';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm } from '../core/units';
import { Point, useEditorUiStore } from '../state/uiStore';
import { useFloorMapStore } from '../../store';
import { placeDrawnObject } from '../objects/drawnObject';

/** Screen px the pointer must travel before a press becomes a drag. */
const DRAG_THRESHOLD_PX = 6;
/** Screen px around the first corner that closes the polygon. */
const CLOSE_RADIUS_PX = 10;

export class CustomObjectDrawTool extends BaseTool {
  readonly id = 'object-draw';

  private corners: Point[] = [];
  private press: { world: Point; screen: Point; dragging: boolean } | null = null;

  /** Called once the object exists (or drawing was abandoned). */
  constructor(private readonly onDone: () => void) {
    super();
  }

  deactivate(): void {
    this.cancel();
  }

  get isDrawing(): boolean {
    return this.corners.length > 0 || this.press !== null;
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  private zoom(): number {
    return useFloorMapStore.getState().viewState.zoom || 1;
  }

  private snapped(e: ToolPointerEvent, anchor?: Point): Point {
    const result = snap({ point: e.world, anchor, disabled: e.metaOrCtrl });
    this.ui().setSnapFeedback(result.glyphs, result.guides);
    return { ...result.point };
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    if (this.corners.length === 0) {
      this.press = { world: this.snapped(e), screen: e.screen, dragging: false };
      return;
    }
    const p = this.snapped(e, this.corners[this.corners.length - 1]);
    const first = this.corners[0];
    const closeRadius = CLOSE_RADIUS_PX / this.zoom();
    if (this.corners.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) <= closeRadius) {
      this.finish(this.corners);
      return;
    }
    this.corners.push(p);
    this.preview(p);
  }

  onPointerMove(e: ToolPointerEvent): void {
    if (this.press) {
      const moved = Math.hypot(e.screen.x - this.press.screen.x, e.screen.y - this.press.screen.y);
      if (moved >= DRAG_THRESHOLD_PX) this.press.dragging = true;
      if (!this.press.dragging) return;
      const a = this.press.world;
      const b = this.snapped(e, a);
      this.ui().setDraft(
        [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a],
        b,
        `${formatWorldAsMm(Math.abs(b.x - a.x))} × ${formatWorldAsMm(Math.abs(b.y - a.y))}`
      );
      return;
    }
    if (this.corners.length > 0) {
      this.preview(this.snapped(e, this.corners[this.corners.length - 1]));
    } else {
      this.snapped(e);
    }
  }

  onPointerUp(e: ToolPointerEvent): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (press.dragging) {
      const a = press.world;
      const b = this.snapped(e, a);
      this.finish([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]);
      return;
    }
    // A click without a drag starts the polygon at the pressed point.
    this.corners = [press.world];
    this.preview(press.world);
  }

  /**
   * Konva reports two quick clicks as a double-click wherever they land, so
   * only a double-click on ONE spot (its second press repeated the last
   * corner) closes the outline — fast clicking around corners must not.
   */
  onDoubleClick(): void {
    const n = this.corners.length;
    if (n < 4) return;
    const a = this.corners[n - 1];
    const b = this.corners[n - 2];
    if (Math.hypot(a.x - b.x, a.y - b.y) > CLOSE_RADIUS_PX / this.zoom()) return;
    this.finish(this.corners);
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (!this.isDrawing) return false;
    if (e.key === 'Escape') {
      // Not handled: the place tool leaves on the same Escape (beslut 27 okt).
      this.cancel();
      return false;
    }
    if (e.key === 'Enter') {
      if (this.corners.length >= 3) this.finish(this.corners);
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      this.corners.pop();
      if (this.corners.length === 0) this.cancel();
      else this.preview(this.corners[this.corners.length - 1]);
      return true;
    }
    return false;
  }

  /** Corners so far + the rubber-band edge to the cursor, labelled in mm. */
  private preview(cursor: Point): void {
    const last = this.corners[this.corners.length - 1];
    const label = last ? formatWorldAsMm(Math.hypot(cursor.x - last.x, cursor.y - last.y)) : null;
    this.ui().setDraft([...this.corners, cursor], cursor, label);
  }

  private finish(points: Point[]): void {
    const outline = [...points];
    this.cancel();
    // Too small or degenerate → nothing is placed; the tool stays armed so
    // the user can simply try again.
    if (placeDrawnObject(outline)) this.onDone();
  }

  private cancel(): void {
    this.corners = [];
    this.press = null;
    this.ui().setDraft([], null, null);
    this.ui().setSnapFeedback([], []);
  }
}
