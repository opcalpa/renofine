/**
 * ToolController — one pointer/keyboard pipeline for the v2 editor.
 *
 * Normalizes stage events into ToolPointerEvents (world coords, modifiers,
 * hit shape) and forwards them to the active tool. Space temporarily swaps in
 * the pan tool, mirroring Figma.
 */

import { hideSelection } from '../layers';
import Konva from 'konva';
import { KonvaEventObject } from 'konva/lib/Node';
import { FloorMapShape, Tool } from '../../types';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { BaseTool, ToolPointerEvent } from './BaseTool';
import { SelectTool } from './SelectTool';
import { WallTool } from './WallTool';
import { PanTool } from './PanTool';
import { OpeningTool } from './OpeningTool';
import { MeasureTool } from './MeasureTool';
import { CalibrateTool } from './CalibrateTool';
import { ObjectPlaceTool } from './ObjectPlaceTool';
import { RoomRectTool } from './RoomRectTool';
import { TextTool } from './TextTool';
import { ShapeDrawTool } from './ShapeDrawTool';
import { FloorZoneTool } from './FloorZoneTool';
import { undo, redo } from '../core/executor';
import { execute } from '../core/commands';
import { mmToWorld } from '../core/units';
import { standingUnderFlat } from '../objects/flatHit';
import { copySelection, cutSelection, pasteClipboard } from '../core/clipboard';
import { RoomSplitTool } from './RoomSplitTool';
import { calculateFitToContent } from '../../canvas/utils/fitToContent';
import { askBeforeDeletingAll, selectAllIds } from '../clearPlan';
import { showWholeHome, viewShapes } from '../roomFocus';
import { modalOpen } from '../core/modalOpen';

/** True if the Konva node (or an ancestor) is a resize Transformer / its anchor. */
export function isTransformerNode(node: Konva.Node | null | undefined): boolean {
  let n: Konva.Node | null | undefined = node;
  while (n) {
    if (n.getClassName?.() === 'Transformer') return true;
    n = n.getParent?.();
  }
  return false;
}

/** The wall whose drawn body (its thickness, minus a 1 px edge) contains the point. */
function wallBodyAt(p: { x: number; y: number }, shapes: FloorMapShape[], zoom: number): FloorMapShape | null {
  const planId = useFloorMapStore.getState().currentPlanId;
  for (const w of shapes) {
    if (w.type !== 'wall' || (planId && w.planId && w.planId !== planId)) continue;
    const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    if (typeof c?.x1 !== 'number') continue;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (L === 0) continue;
    const ux = (c.x2 - c.x1) / L;
    const uy = (c.y2 - c.y1) / L;
    const along = (p.x - c.x1) * ux + (p.y - c.y1) * uy;
    const perp = Math.abs((p.x - c.x1) * -uy + (p.y - c.y1) * ux);
    const half = mmToWorld(w.thicknessMM ?? 100) / 2 - 1 / (zoom || 1);
    if (along >= 0 && along <= L && perp <= half) return w;
  }
  return null;
}

/** One + or − press zooms this much, about the middle of the canvas. */
const KEY_ZOOM_STEP = 1.25;
/** The wheel's limits (EditorCanvas). */
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;

function zoomByKey(key: string): void {
  const store = useFloorMapStore.getState();
  const canvas = document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]');
  if (!canvas) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const { zoom, panX, panY } = store.viewState;
  if (key === '0') {
    const onPlan = store.shapes.filter((s) => !s.hidden && (s.planId === store.currentPlanId || !s.planId));
    const fitted = calculateFitToContent(onPlan, w, h);
    if (fitted) store.setViewState(fitted);
    return;
  }
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, key === '-' ? zoom / KEY_ZOOM_STEP : zoom * KEY_ZOOM_STEP));
  const cx = w / 2, cy = h / 2;
  store.setViewState({ zoom: next, panX: cx - ((cx - panX) / zoom) * next, panY: cy - ((cy - panY) / zoom) * next });
}

/** The browser's double-click window. */
const DOUBLE_CLICK_WINDOW_MS = 400;

export class ToolController {
  private tools: Map<string, BaseTool> = new Map();
  private active: BaseTool;
  private spacePan: { previous: BaseTool } | null = null;
  /** The middle button held: pans in any tool, as in every CAD program. */
  private middlePan: { last: { x: number; y: number } } | null = null;
  /** While a resize-handle drag is in flight, the tool layer stays out of it. */
  private transformerGesture = false;
  private pressed = false;
  /** The pointer-up a double-click was last delivered for. */
  private doubleClickedUp: { tool: BaseTool; at: number } | null = null;
  /** Which tool handled the last pointer-up, and when. */
  private lastUp: { tool: BaseTool; at: number } | null = null;

  constructor() {
    for (const tool of [
      new SelectTool(),
      new WallTool(),
      new PanTool(),
      new MeasureTool(),
      new CalibrateTool(),
      new ObjectPlaceTool(),
      new RoomRectTool(),
      new TextTool(),
      new FloorZoneTool(),
      new RoomSplitTool(),
      // Free-form sketch primitives (DIY): line / rectangle / circle.
      new ShapeDrawTool('line'),
      new ShapeDrawTool('rectangle'),
      new ShapeDrawTool('circle'),
      // Legacy toolbar tool ids map straight onto the v2 opening tool.
      new OpeningTool('door_line', 'door'),
      new OpeningTool('window_line', 'window'),
      new OpeningTool('sliding_door_line', 'sliding'),
      new OpeningTool('opening_line', 'passage'),
      new OpeningTool('niche_line', 'niche'),
    ]) {
      this.tools.set(tool.id, tool);
    }
    this.active = this.tools.get('select')!;
    this.active.activate();
  }

  /** Map store tools to v2 tools; unknown tools fall back to select. */
  setActiveTool(storeTool: Tool): void {
    const next = this.tools.get(storeTool) ?? this.tools.get('select')!;
    if (next === this.active) return;
    this.active.deactivate();
    this.active = next;
    this.active.activate();
  }

  dispose(): void {
    this.active.deactivate();
  }

  private toEvent(e: KonvaEventObject<MouseEvent | PointerEvent>, stage: Konva.Stage): ToolPointerEvent | null {
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    const { viewState, shapes } = useFloorMapStore.getState();
    const world = {
      x: (pointer.x - viewState.panX) / viewState.zoom,
      y: (pointer.y - viewState.panY) / viewState.zoom,
    };

    // Hit shape via Konva node name convention: nodes carry shape id in `name`.
    let hitShape: FloorMapShape | null = null;
    let hitName = e.target?.name() || null;
    if (hitName) {
      hitShape = shapes.find((s) => s.id === hitName) ?? null;
    }
    // Inside a wall's thickness the wall wins over an object standing against
    // it (a tub drawn into the wall line covers the whole short wall otherwise),
    // so a click or double-click on the wall body reaches the wall.
    // An outlet's symbol over a cabinet takes the click only on the outlet itself.
    if (hitShape) {
      const standing = standingUnderFlat(world, hitShape, shapes, viewState.zoom, useFloorMapStore.getState().currentPlanId);
      if (standing) {
        hitShape = standing;
        hitName = standing.id;
      }
    }
    if (hitShape && hitShape.type !== 'wall' && hitShape.type !== 'opening') {
      const wall = wallBodyAt(world, shapes, viewState.zoom);
      if (wall) {
        hitShape = wall;
        hitName = wall.id;
      }
    }

    return {
      world,
      screen: pointer,
      shiftKey: e.evt.shiftKey,
      metaOrCtrl: e.evt.metaKey || e.evt.ctrlKey,
      altKey: e.evt.altKey,
      hitShape,
      hitName,
      button: e.evt.button ?? 0,
    };
  }

  onPointerDown(e: KonvaEventObject<MouseEvent | PointerEvent>, stage: Konva.Stage): void {
    // A resize handle owns its whole drag — the tool layer must not select,
    // move or clear anything while Konva's Transformer is resizing.
    if (isTransformerNode(e.target)) {
      this.transformerGesture = true;
      return;
    }
    const event = this.toEvent(e, stage);
    if (!event) return;
    // Clicking a dimension label opens an autofocused inline editor. Cancel
    // the pointerdown so the compat mousedown's default action (moving focus
    // to the page body) doesn't immediately blur-close that editor.
    if (event.hitName?.startsWith('dim:')) e.evt.preventDefault();
    if (event.button === 1) {
      e.evt.preventDefault(); // no autoscroll
      this.middlePan = { last: event.screen };
      return;
    }
    this.pressed = true;
    this.active.onPointerDown(event);
  }

  /**
   * Mid-gesture: a button held on the canvas, or a chain/rectangle being
   * drawn. Keys then belong to the drawing — a Tab or Enter the tool does not
   * use must not reach the page and open its menu (C-F02).
   */
  private busy(): boolean {
    const ui = useEditorUiStore.getState();
    return this.pressed || ui.draftPoints.length > 0 || ui.dimensionInput.length > 0;
  }

  /** Where the pointer last was on the drawing: a paste of something cut out goes there (dom 11 dec). */
  private pointerWorld: { x: number; y: number } | null = null;

  onPointerMove(e: KonvaEventObject<MouseEvent | PointerEvent>, stage: Konva.Stage): void {
    if (this.transformerGesture) return;
    const event = this.toEvent(e, stage);
    if (!event) return;
    this.pointerWorld = event.world;
    if (this.middlePan) {
      const store = useFloorMapStore.getState();
      store.setViewState({
        panX: store.viewState.panX + (event.screen.x - this.middlePan.last.x),
        panY: store.viewState.panY + (event.screen.y - this.middlePan.last.y),
      });
      this.middlePan.last = event.screen;
      return;
    }
    this.active.onPointerMove(event);
  }

  /** Off the drawing: a paste made from outside goes where a paste without a pointer goes, not to the canvas edge. */
  onPointerLeave(): void {
    this.pointerWorld = null;
  }

  onPointerUp(e: KonvaEventObject<MouseEvent | PointerEvent>, stage: Konva.Stage): void {
    if (this.middlePan) {
      this.middlePan = null;
      return;
    }
    this.pressed = false;
    if (this.transformerGesture) {
      this.transformerGesture = false;
      return;
    }
    const event = this.toEvent(e, stage);
    if (event) this.active.onPointerUp(event);
    this.lastUp = { tool: this.active, at: performance.now() };
  }

  onDoubleClick(e: KonvaEventObject<MouseEvent | PointerEvent>, stage: Konva.Stage): void {
    // Konva emits both 'dblclick' and 'pointerdblclick' for one pointer-up:
    // a tool sees the double-click once.
    // Nor may a double-click whose first click finished the previous tool's
    // job reach the tool that took over.
    const now = performance.now();
    const firstClickElsewhere = !!this.lastUp && this.lastUp.tool !== this.active && now - this.lastUp.at < DOUBLE_CLICK_WINDOW_MS;
    if (this.lastUp === this.doubleClickedUp || firstClickElsewhere) return;
    this.doubleClickedUp = this.lastUp;
    const event = this.toEvent(e, stage);
    if (event) this.active.onDoubleClick(event);
  }

  /** Returns true if the event was consumed. */
  onKeyDown(e: KeyboardEvent): boolean {
    // Don't steal keys from form fields.
    const target = e.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return false;
    if (target?.isContentEditable) return false;
    // Nothing happens behind a modal: it takes the keys it wants, Esc closes it.
    if (modalOpen()) return false;
    // Esc inside a dialog closes the dialog (panels with focus keep Cmd+D and the rest).
    if (e.key === 'Escape' && (useEditorUiStore.getState().shortcutsOpen || target?.closest?.('[role="dialog"], [role="alertdialog"]'))) return false;

    const store = useFloorMapStore.getState();
    const mod = e.metaKey || e.ctrlKey;

    // History
    if (mod && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) redo();
      else undo();
      return true;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      redo();
      return true;
    }

    // Clipboard + duplicate + select all
    if (mod && e.key.toLowerCase() === 'c') {
      return copySelection() > 0;
    }
    if (mod && e.key.toLowerCase() === 'x') {
      return cutSelection() > 0;
    }
    if (mod && e.key.toLowerCase() === 'v') {
      return pasteClipboard(this.pointerWorld).length > 0;
    }
    if (mod && e.key.toLowerCase() === 'd') {
      if (store.selectedShapeIds.length === 0) return false;
      execute('selection.duplicate', { ids: store.selectedShapeIds });
      return true;
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'h') {
      return hideSelection();
    }
    if (mod && e.key.toLowerCase() === 'a') {
      store.setSelectedShapeIds(selectAllIds(viewShapes(store.shapes), store.currentPlanId));
      return true;
    }

    // Space → transient pan
    if (e.key === ' ' && !this.spacePan) {
      this.spacePan = { previous: this.active };
      this.active.deactivate();
      this.active = this.tools.get('pan')!;
      this.active.activate();
      return true;
    }

    // Delete when it would leave hidden things, locked things or the drawing under the plan behind: ask first.
    if ((e.key === 'Delete' || e.key === 'Backspace') && !mod && this.active === this.tools.get('select') && askBeforeDeletingAll()) {
      return true;
    }

    // Active tool gets first go at everything else.
    if (this.active.onKeyDown(e)) return true;
    if ((e.key === 'Tab' || e.key === 'Enter') && this.busy()) return true;

    // The keys, and the view: + − zoom about the middle, 0 shows the whole plan.
    if (!mod && !e.altKey) {
      if (e.key === '?') {
        useEditorUiStore.getState().setShortcutsOpen(true);
        return true;
      }
      if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '0') {
        zoomByKey(e.key);
        return true;
      }
    }

    // One-key tool shortcuts
    if (!mod && !e.altKey) {
      // As in SketchUp and AutoCAD (Carl 21 okt): M moves (the select tool, which drags), T is the tape measure.
      const toolByKey: Record<string, Tool> = {
        v: 'select',
        m: 'select',
        w: 'wall',
        h: 'pan',
        d: 'door_line',
        t: 'measure',
        k: 'calibrate',
        r: 'room',
      };
      if (e.key.toLowerCase() === 'o') {
        useEditorUiStore.getState().requestPalette();
        return true;
      }
      const tool = toolByKey[e.key.toLowerCase()];
      if (tool) {
        store.setActiveTool(tool);
        return true;
      }
      if (e.key === 'Escape') {
        // Esc lets go of one thing at a time: the tool, then the selection (the tool's own Esc), last the room shown
        // alone, so one can work long in a room without falling out of it.
        if (this.active === this.tools.get('select') && useEditorUiStore.getState().roomFocus) {
          showWholeHome();
          return true;
        }
        store.setActiveTool('select');
        return true;
      }
    }
    return false;
  }

  onKeyUp(e: KeyboardEvent): void {
    if (e.key === ' ' && this.spacePan) {
      this.active.deactivate();
      this.active = this.spacePan.previous;
      this.active.activate();
      this.spacePan = null;
    }
  }
}
