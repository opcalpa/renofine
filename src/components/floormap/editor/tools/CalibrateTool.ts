/**
 * CalibrateTool — give a traced background image a real scale.
 *
 * Click along something on the drawing whose true length you know (a wall, a
 * door, the scale bar), then type that length. Until this has been done a layer
 * has no relationship to millimetres: the import assumes a 10 m span and a
 * manual upload uses the image's pixel size, so every wall traced on top
 * measures wrong while looking perfectly reasonable.
 *
 * Does not snap to the grid or to walls: the person is pointing at pixels in a
 * photo, and the drawn plan is what is not yet trustworthy. Shift constrains
 * to horizontal/vertical instead, which is what a plan's walls usually are.
 * The one exception is a drawn room's corner: a click on it is caught, so
 * "this room is 4 000 inside" is measured exactly (kalibrera-om-hela-planen).
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { Point, useEditorUiStore } from '../state/uiStore';
import { useFloorMapStore } from '../../store';
import { CALIBRATE_MIN_SPAN } from '../core/commands';
import type { FloorMapShape } from '../../types';
import { collectGroup, groupAt, groupOf, planHasImportGroup } from '../geometry/importGroup';
import { drawnIds, nearestRoomCorner, planHasDrawing } from '../core/planRescale';
import { worldToMm } from '../core/units';

/** How far off a wall a click may land, in screen pixels. */
const GROUP_HIT_PX = 12;
/** How near a drawn room's corner a click is caught by it, in screen pixels. */
const CORNER_HIT_PX = 10;

const contains = (s: FloorMapShape, p: Point): boolean => {
  const c = s.coordinates as { x?: number; y?: number; width?: number; height?: number } | undefined;
  if (!c || c.x === undefined || c.y === undefined || !c.width || !c.height) return false;
  return p.x >= c.x && p.x <= c.x + c.width && p.y >= c.y && p.y <= c.y + c.height;
};

/** Constrain to the dominant axis, the way a plan's walls run. */
function orthogonal(from: Point, to: Point): Point {
  return Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
    ? { x: to.x, y: from.y }
    : { x: from.x, y: to.y };
}

/**
 * Which layer are we calibrating?
 *
 * A selected image wins — that is the person being explicit. Otherwise, if the
 * plan holds exactly one image there is nothing to be ambiguous about. With
 * several and none selected we refuse rather than guess, because silently
 * rescaling the wrong drawing is worse than an extra click.
 */
export function resolveCalibrationTarget(at?: Point): FloorMapShape | 'ambiguous' | null {
  const store = useFloorMapStore.getState();
  const onPlan = store.shapes.filter(
    (s) => s.type === 'image' && s.planId === store.currentPlanId,
  );
  if (onPlan.length === 0) return null;

  const selected = new Set(
    [...(store.selectedShapeIds ?? []), store.selectedShapeId].filter(Boolean) as string[],
  );
  const picked = onPlan.filter((s) => selected.has(s.id));
  if (picked.length === 1) return picked[0];
  if (onPlan.length === 1) return onPlan[0];
  // Several drawings, none selected: the one you measured on is the one meant.
  const under = at ? onPlan.filter((s) => contains(s, at)) : [];
  if (under.length === 1) return under[0];
  return 'ambiguous';
}

export class CalibrateTool extends BaseTool {
  readonly id = 'calibrate';

  private start: Point | null = null;
  private startHit: FloorMapShape | null = null;
  private startCorner = false;

  /**
   * Refuse up front rather than mid-gesture.
   *
   * The rule lives here, not in the toolbar, so the keyboard shortcut and the
   * button behave identically — a tool that activates with nothing to rescale
   * would just eat two clicks and do nothing.
   */
  activate(): void {
    const target = resolveCalibrationTarget();
    const store = useFloorMapStore.getState();
    // A plan drawn by hand in the wrong scale is rescaled the same way: no picture needed.
    if (!target && planHasDrawing(store.shapes, store.currentPlanId)) {
      toast.info(
        i18n.t(
          'calibrateDrawn.hint',
          'Klicka i två hörn du vet måttet mellan och skriv det riktiga måttet. Allt du ritat skalas om så det stämmer.'
        )
      );
      return;
    }
    // A traced or imported plan can be rescaled from one measurement even
    // when there is no picture under it (or several).
    // Several drawings: measuring on one of them says which (Cowork F105).
    if (target || planHasImportGroup()) {
      toast.info(
        i18n.t(
          'floormap.calibrate.hint',
          'Klicka längs något du vet måttet på — en vägg, en dörr — och skriv in måttet'
        )
      );
      return;
    }
    toast.info(
      target === 'ambiguous'
        ? i18n.t('floormap.calibrate.pickLayer', 'Markera vilken ritning du vill kalibrera först')
        : i18n.t(
            'floormap.calibrate.noLayer',
            'Lägg in en ritning som lager först — sedan kan du sätta dess skala'
          )
    );
    // Bounce back on the next tick: we are inside the controller's own
    // activate(), and re-entering it synchronously would fight it.
    setTimeout(() => useFloorMapStore.getState().setActiveTool('select'), 0);
  }

  deactivate(): void {
    this.cancel();
    useEditorUiStore.getState().setCalibration(null);
  }

  private ui() {
    return useEditorUiStore.getState();
  }

  /**
   * Where the click counts. On a picture: exactly where it is (see the file's
   * header). On a drawn room's corner: the corner itself, so a span between
   * two corners is the room's inside measure and the typed length can be hit.
   */
  private resolvePoint(e: ToolPointerEvent): { at: Point; corner: boolean } {
    const store = useFloorMapStore.getState();
    const tolerance = CORNER_HIT_PX / (store.viewState.zoom || 1);
    const corner = nearestRoomCorner(store.shapes, store.currentPlanId, e.world, tolerance);
    if (corner) return { at: corner, corner: true };
    // A wall's end (its round handle) catches the click too, as the measure tool's does.
    let end: Point | null = null;
    let best = tolerance;
    for (const s of store.shapes) {
      if (s.type !== 'wall' || (store.currentPlanId && s.planId && s.planId !== store.currentPlanId)) continue;
      const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
      for (const q of [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }]) {
        const d = Math.hypot(q.x - e.world.x, q.y - e.world.y);
        if (d <= best) {
          best = d;
          end = q;
        }
      }
    }
    if (end) return { at: end, corner: false };
    if (this.start && e.shiftKey) return { at: orthogonal(this.start, e.world), corner: false };
    return { at: e.world, corner: false };
  }

  /** A ring on the corner the click would catch. */
  private showCorner(r: { at: Point; corner: boolean }): void {
    this.ui().setSnapFeedback(r.corner ? [{ kind: 'endpoint', at: r.at }] : [], []);
  }

  onPointerMove(e: ToolPointerEvent): void {
    const r = this.resolvePoint(e);
    this.showCorner(r);
    if (!this.start) return;
    // On a picture no length while dragging: its scale is the very thing being replaced, so
    // "2 400 mm" would be a lie. On what is drawn the length is true, and it says which corners
    // were caught (blind review 22 okt: "I never knew which corners I had").
    const store = useFloorMapStore.getState();
    const onDrawing = this.startCorner || (!!this.startHit && this.startHit.type !== 'image') || !resolveCalibrationTarget();
    const mm = Math.round(worldToMm(Math.hypot(r.at.x - this.start.x, r.at.y - this.start.y)));
    const label = onDrawing && planHasDrawing(store.shapes, store.currentPlanId) ? `${mm.toLocaleString('sv-SE')} mm` : null;
    this.ui().setDraft([this.start], r.at, label);
  }

  onPointerDown(e: ToolPointerEvent): void {
    if (e.button !== 0) return;

    // An open prompt owns the gesture — let the person answer it first.
    if (this.ui().calibration) return;

    const r = this.resolvePoint(e);

    if (!this.start) {
      this.start = { ...r.at };
      this.startHit = e.hitShape;
      this.startCorner = r.corner;
      this.ui().setDraft([this.start], r.at, null);
      return;
    }

    this.finish(r.at, e.hitShape, r.corner);
  }

  /** Dragging along the measure works as well as two clicks. */
  onPointerUp(e: ToolPointerEvent): void {
    if (!this.start || this.ui().calibration) return;
    const r = this.resolvePoint(e);
    if (Math.hypot(r.at.x - this.start.x, r.at.y - this.start.y) < CALIBRATE_MIN_SPAN) return;
    this.finish(r.at, e.hitShape, r.corner);
  }

  private finish(to: Point, hit: FloorMapShape | null, toCorner = false): void {
    if (!this.start) return;
    if (Math.hypot(to.x - this.start.x, to.y - this.start.y) < CALIBRATE_MIN_SPAN) {
      // Too short to derive a factor from — keep the first point and let them
      // try the second click again rather than resetting the whole gesture.
      return;
    }

    // Clicks on a traced/imported plan rescale THAT plan, picture included.
    const tolerance = GROUP_HIT_PX / (useFloorMapStore.getState().viewState.zoom || 1);
    const group =
      groupOf(this.startHit) ??
      groupOf(hit) ??
      groupAt(this.start, tolerance) ??
      groupAt(to, tolerance);
    if (group) {
      const groupIds = collectGroup(group);
      if (groupIds.length > 0) {
        this.ui().setCalibration({ shapeId: groupIds[0], from: this.start, to: { ...to }, groupIds, corners: this.startCorner && toCorner });
        this.start = null;
        this.startHit = null;
        this.startCorner = false;
        this.ui().setSnapFeedback([], []);
        return;
      }
    }

    // What is drawn can be rescaled instead of the picture (or, with no picture, alone).
    const store = useFloorMapStore.getState();
    const drawn = planHasDrawing(store.shapes, store.currentPlanId) ? drawnIds(store.shapes, store.currentPlanId) : [];
    const corners = this.startCorner && toCorner;
    const onDrawing = this.startCorner || (!!this.startHit && this.startHit.type !== 'image');
    const target = resolveCalibrationTarget(this.start);
    const image = target && target !== 'ambiguous' ? target : null;
    if (!image && !drawn.length) {
      toast.info(i18n.t('floormap.calibrate.pickLayer', 'Markera vilken ritning du vill kalibrera först'));
      this.cancel();
      return;
    }

    this.ui().setCalibration({
      shapeId: image?.id ?? drawn[0],
      from: this.start,
      to: { ...to },
      ...(drawn.length ? { drawnIds: drawn, measuredOnDrawing: !image || onDrawing, corners } : {}),
    });
    this.start = null;
    this.startHit = null;
    this.startCorner = false;
    this.ui().setSnapFeedback([], []);
  }

  onKeyDown(e: KeyboardEvent): boolean {
    if (e.key !== 'Escape') return false;
    // First Escape drops the in-progress segment or the open prompt; with
    // nothing pending, upstream switches back to select.
    if (this.ui().calibration) {
      this.ui().setCalibration(null);
      this.ui().setDraft([], null, null);
      return true;
    }
    if (this.start) {
      this.cancel();
      return true;
    }
    return false;
  }

  private cancel(): void {
    this.start = null;
    this.startHit = null;
    this.startCorner = false;
    this.ui().setDraft([], null, null);
    this.ui().setSnapFeedback([], []);
  }
}
