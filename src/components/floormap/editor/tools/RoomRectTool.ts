/**
 * RoomRectTool (R) — quick-path room drawing: drag a rectangle and it becomes
 * four walls; the closed loop then auto-creates the room via face detection
 * (walls stay the source of truth, per the v2 room model).
 *
 * User test 14 Oct (F01/F02): the diagonal used to snap to 45°, so a nearly
 * square bathroom (2 100 × 2 400) came out square. Now only Shift makes a
 * square. And the measure can be typed mid-drag like a wall's: width, Tab,
 * depth, Enter — the rectangle opens towards the pointer.
 *
 * C-F03: the measure is the room's INSIDE, what Sara measured with her
 * folding rule. The pointer still places the walls' centre lines (so a corner
 * snaps onto another room's corner), but the readout says the inside, a
 * thin line marks the inside face, and a typed 2 400 × 3 100 gives a room
 * 2 400 × 3 100 inside: the centre lines lie one wall thickness further out.
 *
 * Blind review 21 Oct: a single click did nothing, and the grid gave insides
 * of 2 350 / 2 450 (centre lines on the grid, 150 mm walls). Now a click
 * fixes the first corner — then type the measure, or click the far corner —
 * and the grid rounds the INSIDE, so a dragged room lands on 2 400.
 */

import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm, mmToWorld, worldToMm } from '../core/units';
import { useFloorMapStore } from '../../store';
import { checkLengthMm } from '../core/lengthGuard';
import { getAdminDefaults } from '../../canvas/constants';
import i18n from '@/i18n/config';
import { Point, useEditorUiStore } from '../state/uiStore';

/** The thickness the new walls get: the inside lies half of it in from each centre line. */
const wallWorld = () => mmToWorld(getAdminDefaults().wallThicknessMM);

export class RoomRectTool extends BaseTool {
  readonly id = 'room';

  private start: Point | null = null;
  private last: Point | null = null;
  /** Where the pointer rests before the first corner: a measure typed now starts the room here. */
  private hover: Point | null = null;
  /** Typed measure in mm: width, then depth after Tab. */
  private typed: { w: string; d: string; field: 'w' | 'd' } | null = null;
  /** The first corner came from a click, not a press-and-drag: the next click is the far corner. */
  private clicked = false;

  deactivate(): void {
    this.cancel();
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    if (this.start && this.clicked) {
      // The second click: the far corner (a typed measure waits for Enter).
      if (this.typed) return;
      const a = this.start;
      const b = this.corner(e).point;
      this.cancel();
      this.commit(a, b);
      return;
    }
    const result = snap({ point: e.world, disabled: e.metaOrCtrl });
    this.start = { ...result.point };
  }

  /** Shift draws a square; otherwise the corner snaps on its own, never to 45°. */
  private corner(e: ToolPointerEvent) {
    const result = snap({
      point: e.world,
      anchor: e.shiftKey && this.start ? this.start : undefined,
      forceOrtho: e.shiftKey,
      disabled: e.metaOrCtrl,
    });
    if (!this.start || e.shiftKey || e.metaOrCtrl || result.glyphs.length) return result;
    return { ...result, point: this.insideOnGrid(this.start, result.point) };
  }

  /** The grid rounds the room's inside, not its centre lines: a dragged room lands on 2 400, not 2 350. */
  private insideOnGrid(a: Point, p: Point): Point {
    const { projectSettings } = useFloorMapStore.getState();
    const grid = projectSettings.gridInterval;
    if (!projectSettings.snapEnabled || !grid) return p;
    const t = wallWorld();
    const axis = (from: number, to: number) => {
      const size = Math.abs(to - from);
      const inside = Math.max(grid, Math.round(worldToMm(size - t) / grid) * grid);
      return from + Math.sign(to - from || 1) * (mmToWorld(inside) + t);
    };
    return { x: axis(a.x, p.x), y: axis(a.y, p.y) };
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
    // Typed = inside: the centre lines are one wall thickness further apart.
    const t = wallWorld();
    const d = Number.isFinite(typedD) && typedD > 0 ? mmToWorld(typedD) + t : Math.abs(towards.y - this.start.y);
    return { x: this.start.x + sx * (mmToWorld(w) + t), y: this.start.y + sy * d };
  }

  private preview(p: Point): void {
    if (!this.start) return;
    const t = wallWorld();
    const insideW = Math.max(0, Math.abs(p.x - this.start.x) - t);
    const insideD = Math.max(0, Math.abs(p.y - this.start.y) - t);
    const label = i18n.t('floormap.roomTool.insideLabel', '{{w}} × {{d}} invändigt', { w: formatWorldAsMm(insideW), d: formatWorldAsMm(insideD) });
    // The inside face, half a wall in from the dashed centre lines: what the measure is about.
    const h = t / 2;
    const x0 = Math.min(p.x, this.start.x) + h, x1 = Math.max(p.x, this.start.x) - h;
    const y0 = Math.min(p.y, this.start.y) + h, y1 = Math.max(p.y, this.start.y) - h;
    this.ui().setDraftFace(x1 > x0 && y1 > y0 ? [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] : null);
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
    if (this.typed) this.ui().setDimensionInput(i18n.t('floormap.roomTool.insideTyped', '{{w}} × {{d}} mm invändigt', { w: this.typed.w || '…', d: this.typed.d || '…' }));
  }

  onPointerMove(e: ToolPointerEvent): void {
    const result = this.corner(e);
    this.ui().setSnapFeedback(result.glyphs, result.guides);
    if (!this.start) {
      this.hover = { ...result.point };
      return;
    }
    this.last = result.point;
    this.preview(this.typedCorner() ?? result.point);
  }

  onPointerUp(e: ToolPointerEvent): void {
    if (!this.start || this.clicked) return;
    // A typed measure waits for Enter: letting go of the mouse is not "done".
    if (this.typed) return;
    const zoom = useFloorMapStore.getState().viewState.zoom || 1;
    if (Math.hypot(e.world.x - this.start.x, e.world.y - this.start.y) * zoom < 6) {
      // A click, not a drag: the first corner stays, the next click (or a typed measure) finishes it.
      this.clicked = true;
      return;
    }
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
    // The hint says "skriv bredd, Tab, djup": a digit before the first click starts the room where the pointer
    // rests, as if that corner was clicked (blind review 22 okt: typing first did nothing, Tab left the canvas).
    if (!this.start && this.hover && /^[0-9]$/.test(e.key)) {
      this.start = { ...this.hover };
      this.clicked = true;
    }
    if (!this.start) return false;
    if (e.key === 'Escape') {
      // A typed size not yet confirmed goes first; otherwise one Escape drops the
      // half-drawn room and the controller goes back to select (beslut 27 okt).
      if (this.typed && (this.typed.w || this.typed.d)) {
        this.typed = null;
        this.refresh();
        return true;
      }
      this.cancel();
      return false;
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
    // A comma as in SketchUp ("4000,3000"): the measure is whole millimetres, so it is never a decimal here (b-06).
    if (e.key === 'Tab' || e.key === 'x' || e.key === '*' || e.key === ',') {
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
    this.clicked = false;
    this.ui().clearDraft();
    this.ui().setDraftFace(null);
    this.ui().setSnapFeedback([], []);
  }
}
