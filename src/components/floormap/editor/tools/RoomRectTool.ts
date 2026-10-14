/**
 * RoomRectTool (R) — quick-path room drawing: drag a rectangle and it becomes
 * four walls; the closed loop then auto-creates the room via face detection
 * (walls stay the source of truth, per the v2 room model).
 *
 * User test 14 Oct (F01/F02): the diagonal used to snap to 45°, so a nearly
 * square bathroom (2 100 × 2 400) came out square. Now only Shift makes a
 * square. And the measure can be typed mid-drag like a wall's: width, Tab,
 * depth, Enter — the rectangle opens towards the pointer.
 */

import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm, mmToWorld } from '../core/units';
import { checkLengthMm } from '../core/lengthGuard';
import { Point, useEditorUiStore } from '../state/uiStore';

export class RoomRectTool extends BaseTool {
  readonly id = 'room';

  private start: Point | null = null;
  private last: Point | null = null;
  /** Typed measure in mm: width, then depth after Tab. */
  private typed: { w: string; d: string; field: 'w' | 'd' } | null = null;

  deactivate(): void {
    this.cancel();
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    const result = snap({ point: e.world, disabled: e.metaOrCtrl });
    this.start = { ...result.point };
  }

  /** Shift draws a square; otherwise the corner snaps on its own, never to 45°. */
  private corner(e: ToolPointerEvent) {
    return snap({
      point: e.world,
      anchor: e.shiftKey && this.start ? this.start : undefined,
      forceOrtho: e.shiftKey,
      disabled: e.metaOrCtrl,
    });
  }

  /** The far corner from what was typed, opening towards the pointer. */
  private typedCorner(): Point | null {
    if (!this.start || !this.typed) return null;
    const w = parseInt(this.typed.w, 10);
    if (!Number.isFinite(w) || w <= 0) return null;
    const towards = this.last ?? { x: this.start.x + 1, y: this.start.y + 1 };
    const sx = towards.x >= this.start.x ? 1 : -1;
    const sy = towards.y >= this.start.y ? 1 : -1;
    const typedD = parseInt(this.typed.d, 10);
    const d = Number.isFinite(typedD) && typedD > 0 ? mmToWorld(typedD) : Math.abs(towards.y - this.start.y);
    return { x: this.start.x + sx * mmToWorld(w), y: this.start.y + sy * d };
  }

  private preview(p: Point): void {
    if (!this.start) return;
    const label = `${formatWorldAsMm(Math.abs(p.x - this.start.x))} × ${formatWorldAsMm(Math.abs(p.y - this.start.y))}`;
    // Preview the rectangle outline via the draft polyline
    this.ui().setDraft(
      [
        this.start,
        { x: p.x, y: this.start.y },
        p,
        { x: this.start.x, y: p.y },
        this.start,
      ],
      p,
      label
    );
    if (this.typed) this.ui().setDimensionInput(`${this.typed.w || '…'} × ${this.typed.d || '…'}`);
  }

  onPointerMove(e: ToolPointerEvent): void {
    const result = this.corner(e);
    this.ui().setSnapFeedback(result.glyphs, result.guides);
    if (!this.start) return;
    this.last = result.point;
    this.preview(this.typedCorner() ?? result.point);
  }

  onPointerUp(e: ToolPointerEvent): void {
    if (!this.start) return;
    // A typed measure waits for Enter: letting go of the mouse is not "done".
    if (this.typed) return;
    const a = this.start;
    const b = this.corner(e).point;
    this.cancel();
    this.commit(a, b);
  }

  private commit(a: Point, b: Point): void {
    // Ignore accidental clicks — require a footprint of at least 300 mm
    if (Math.abs(b.x - a.x) < 30 || Math.abs(b.y - a.y) < 30) return;
    execute('wall.draw', {
      points: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a],
    });
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (!this.start) return false;
    if (e.key === 'Escape') {
      this.cancel();
      return true;
    }
    if (/^[0-9]$/.test(e.key)) {
      const t = this.typed ?? { w: '', d: '', field: 'w' as const };
      this.typed = { ...t, [t.field]: (t[t.field] + e.key).slice(0, 6) };
      this.refresh();
      return true;
    }
    if (!this.typed) return false;
    if (e.key === 'Backspace') {
      const f = this.typed.field;
      this.typed = { ...this.typed, [f]: this.typed[f].slice(0, -1) };
      this.refresh();
      return true;
    }
    if (e.key === 'Tab' || e.key === 'x' || e.key === '*') {
      this.typed = { ...this.typed, field: this.typed.field === 'w' ? 'd' : 'w' };
      this.refresh();
      return true;
    }
    if (e.key === 'Enter') {
      const typedW = parseInt(this.typed.w, 10);
      const typedD = parseInt(this.typed.d, 10);
      if ((this.typed.w && !checkLengthMm(typedW)) || (this.typed.d && !checkLengthMm(typedD))) {
        this.typed = { w: '', d: '', field: 'w' };
        this.refresh();
        return true;
      }
      const a = this.start;
      const b = this.typedCorner();
      this.cancel();
      if (b) this.commit(a, b);
      return true;
    }
    return false;
  }

  private refresh(): void {
    const p = this.typedCorner() ?? this.last;
    if (p) this.preview(p);
  }

  private cancel(): void {
    this.start = null;
    this.last = null;
    this.typed = null;
    this.ui().clearDraft();
    this.ui().setSnapFeedback([], []);
  }
}
