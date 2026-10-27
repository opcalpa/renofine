/**
 * WallTool — click-click polyline wall drawing.
 *
 * - Click places vertices; the rubber-band segment shows a live mm label.
 * - Type digits + Enter while drawing to commit the segment at an exact
 *   length in the current direction (type-to-dimension). Tab after the length
 *   types an angle, counter-clockwise from east as in CAD ("1500 Tab 45 Enter");
 *   the rubber band shows the typed segment, not the pointer.
 * - Enter/double-click/Escape ends the chain, keeping every placed segment;
 *   snapping back onto the start
 *   point closes it.
 */

import { BaseTool, ToolPointerEvent } from './BaseTool';
import { execute } from '../core/commands';
import { snap } from '../snapping/SnapEngine';
import { formatWorldAsMm, mmToWorld } from '../core/units';
import { checkLengthMm } from '../core/lengthGuard';
import { Point, useEditorUiStore } from '../state/uiStore';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { closeDoorways } from '../doorwayClose';
import i18n from '@/i18n/config';

export class WallTool extends BaseTool {
  readonly id = 'wall';

  private points: Point[] = [];
  private lastSnapped: Point | null = null;
  private lastDownScreen: Point | null = null;
  private prevDownScreen: Point | null = null;
  /** Started from a wall's free end: its thickness and kind, and back to select after. */
  private continued: { thicknessMM?: number; wallKind?: 'boundary' } | null = null;

  activate(): void {
    const start = this.ui().wallStartAt;
    if (!start) return;
    this.ui().setWallStartAt(null);
    this.continued = { thicknessMM: start.thicknessMM, wallKind: start.wallKind };
    this.points = [{ x: start.x, y: start.y }];
    this.updatePreview(null);
  }

  /** An angle being typed after Tab, degrees counter-clockwise from east; null = follow the pointer. */
  private angle: string | null = null;

  deactivate(): void {
    // Leaving for another tool: keep the walls, but don't send the user to select over their choice.
    this.finish(false);
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  /** Where a typed length (and angle) puts the next corner; null when nothing usable is typed. */
  private typedPoint(): Point | null {
    const anchor = this.points[this.points.length - 1];
    const lengthMM = parseInt(this.ui().dimensionInput, 10);
    if (!anchor || !(lengthMM > 0)) return null;
    const deg = this.angle !== null && this.angle !== '' ? parseFloat(this.angle) : NaN;
    let ux: number, uy: number;
    if (Number.isFinite(deg)) {
      // Screen y grows downwards: counter-clockwise on screen is a negative y.
      ux = Math.cos((deg * Math.PI) / 180);
      uy = -Math.sin((deg * Math.PI) / 180);
    } else {
      const towards = this.lastSnapped ?? { x: anchor.x + 1, y: anchor.y };
      const dist = Math.hypot(towards.x - anchor.x, towards.y - anchor.y) || 1;
      ux = (towards.x - anchor.x) / dist;
      uy = (towards.y - anchor.y) / dist;
    }
    const world = mmToWorld(lengthMM);
    return { x: anchor.x + ux * world, y: anchor.y + uy * world };
  }

  private updatePreview(cursor: Point | null) {
    const anchor = this.points[this.points.length - 1] ?? null;
    // A typed measure shows where the wall will go, not where the pointer is (CAD review 22 okt).
    const typed = this.typedPoint();
    const end = typed ?? cursor;
    // The wall is drawn on its centre line, and the label says so (F406, beslut 27 okt): the room
    // tool is the way to a size on the inside.
    let label =
      anchor && end
        ? `${formatWorldAsMm(Math.hypot(end.x - anchor.x, end.y - anchor.y))} ${i18n.t('floormap.wallLength.centre', 'väggmitt')}`
        : null;
    if (label && this.angle !== null) label = `${label} · ${this.angle || '…'}°`;
    this.ui().setDraft(this.points, end, label);
  }

  onPointerMove(e: ToolPointerEvent): void {
    const anchor = this.points[this.points.length - 1];
    const result = snap({
      point: e.world,
      anchor,
      disabled: e.metaOrCtrl,
      forceOrtho: e.shiftKey,
      wallBody: true,
    });
    this.lastSnapped = result.point;
    this.ui().setSnapFeedback(result.glyphs, result.guides);
    this.updatePreview(result.point);
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;
    this.prevDownScreen = this.lastDownScreen;
    this.lastDownScreen = { ...e.screen };
    const target = this.lastSnapped ?? e.world;

    // Clicking the start point closes the loop.
    if (this.points.length >= 2) {
      const start = this.points[0];
      if (Math.hypot(target.x - start.x, target.y - start.y) < mmToWorld(50)) {
        this.points.push({ ...start });
        this.finish();
        return;
      }
    }

    this.points.push({ ...target });
    this.ui().setDimensionInput('');
    this.angle = null;
    this.updatePreview(target);
  }

  onDoubleClick(): void {
    // Konva's double-click fires on two QUICK clicks even far apart, which
    // would cut fast polyline drawing short. Only treat it as "finish" when
    // both clicks belong to the CURRENT chain (a dblclick can be synthesized
    // across a just-finished chain, where prevDownScreen is null) and landed
    // on (nearly) the same spot.
    if (!this.prevDownScreen || !this.lastDownScreen) return;
    if (
      Math.hypot(
        this.lastDownScreen.x - this.prevDownScreen.x,
        this.lastDownScreen.y - this.prevDownScreen.y
      ) > 8
    ) {
      return;
    }
    // Drop the duplicate vertex the second click just added.
    if (this.points.length >= 2) this.points.pop();
    this.finish();
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      // One Escape keeps what is drawn, drops the rubber band and goes back to
      // select, as in every drawing tool (beslut 27 okt, F505; C-F28: finished
      // segments are never thrown away). A typed length not yet confirmed is
      // cleared first and the chain stays.
      if (this.ui().dimensionInput.length > 0 || this.angle !== null) {
        this.ui().setDimensionInput('');
        this.angle = null;
        this.updatePreview(this.lastSnapped);
        return true;
      }
      if (this.points.length > 0) this.finish(true);
      return false;
    }

    // Type-to-dimension: digits build up a mm value, Enter commits the
    // segment at that exact length along the current rubber-band direction.
    if (/^[0-9]$/.test(e.key) && this.points.length > 0) {
      if (this.angle !== null) this.angle = (this.angle + e.key).slice(0, 3);
      else this.ui().setDimensionInput(this.ui().dimensionInput + e.key);
      this.updatePreview(this.lastSnapped);
      return true;
    }
    // Tab after a length: the angle comes next (it used to fall through, and "1500 Tab 45" became a 150 m wall).
    if (e.key === 'Tab' && this.points.length > 0 && this.ui().dimensionInput.length > 0) {
      this.angle = this.angle === null ? '' : null;
      this.updatePreview(this.lastSnapped);
      return true;
    }
    if (e.key === 'Backspace' && this.angle !== null) {
      this.angle = this.angle === '' ? null : this.angle.slice(0, -1);
      this.updatePreview(this.lastSnapped);
      return true;
    }
    if (e.key === 'Backspace' && this.ui().dimensionInput.length > 0) {
      this.ui().setDimensionInput(this.ui().dimensionInput.slice(0, -1));
      this.updatePreview(this.lastSnapped);
      return true;
    }
    if (e.key === 'Enter') {
      const input = this.ui().dimensionInput;
      const anchor = this.points[this.points.length - 1];
      if (input && anchor && this.lastSnapped) {
        const lengthMM = parseInt(input, 10);
        if (!checkLengthMm(lengthMM)) {
          this.ui().setDimensionInput('');
    this.angle = null;
          return true;
        }
        const next = lengthMM > 0 ? this.typedPoint() : null;
        if (next) {
          this.points.push(next);
          this.lastSnapped = next;
          this.angle = null;
          this.ui().setDimensionInput('');
    this.angle = null;
          this.updatePreview(next);
          return true;
        }
      }
      // Enter with no pending dimension ends the chain.
      this.finish();
      return true;
    }
    return false;
  }

  private finish(handBack = this.continued !== null): void {
    if (this.points.length >= 2) {
      const drawn = execute('wall.draw', { points: this.points, ...this.continued }) as FloorMapShape[];
      // Only when the chain ends: a doorway-wide gap left at its ends parts the room (never mid-chain).
      closeDoorways(drawn);
    }
    this.continued = null;
    this.cancel();
    if (handBack) useFloorMapStore.getState().setActiveTool('select');
  }

  private cancel(): void {
    this.points = [];
    this.angle = null;
    this.lastSnapped = null;
    this.lastDownScreen = null;
    this.prevDownScreen = null;
    this.ui().clearDraft();
    this.ui().setSnapFeedback([], []);
  }
}
