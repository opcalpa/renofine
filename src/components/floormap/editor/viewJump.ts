/**
 * The view is an angle, not a tool (beslut-fable-2026-11-30 § 4): the rail is the same in plan, wall view and 3D.
 * A tool that only works from above (Vägg, Rum, Mät …) takes you to the plan with the tool in hand, opened where
 * you were looking, and a line says so with the way back. Esc does not change the view.
 */
import { create } from 'zustand';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, Tool } from '../types';
import { mmToWorld } from './core/units';
import { pointInPolygon } from './geometry/pointInPolygon';
import { boxOf, frameBesideDock } from './review/dockCamera';
import { useEditorUiStore } from './state/uiStore';

/** What the jump was for: decides the line's words. */
export type JumpReason = 'wall' | 'room' | 'opening' | 'measure' | 'text' | 'shapes' | 'import';

export type PlanReturn =
  | { view: '3d'; reason: JumpReason; roomId: string | null }
  | { view: 'elevation'; reason: JumpReason; roomId: string; wallId?: string };

interface ViewJumpState {
  back: PlanReturn | null;
  /** Bumped to open "Lägg in" on the plan once the plan's rail is there. */
  importRequest: number;
  /**
   * Lägg in asked for before the plan was open (Översikt's band): '' opens it, a link also fetches that link.
   * Null when nothing waits.
   */
  pendingLink: string | null;
  setBack: (b: PlanReturn | null) => void;
}

export const useViewJump = create<ViewJumpState>((set) => ({
  back: null,
  importRequest: 0,
  pendingLink: null,
  setBack: (back) => set({ back }),
}));

// Leaving the plan some other way (the top bar's switch) ends the trip: no stale way back next time.
useFloorMapStore.subscribe((state, prev) => {
  if (state.viewMode !== prev.viewMode && state.viewMode !== 'floor' && useViewJump.getState().back) useViewJump.getState().setBack(null);
});

/** Lägg in, opened on the plan when it is there; with a listing's link it fetches that link at once. */
export function requestImport(link?: string): void {
  useViewJump.setState((s) => ({ importRequest: s.importRequest + 1, pendingLink: link ?? '' }));
}

/** Where the 3D camera looks on the floor (mm), registered by the 3D scene while it is open. */
let lookAt: (() => { x: number; y: number }) | null = null;
export function registerLookAt(fn: (() => { x: number; y: number }) | null): void {
  lookAt = fn;
}

const roomPoints = (s: FloorMapShape) => (s.coordinates as unknown as { points?: { x: number; y: number }[] })?.points;

/** The room on the current plan that holds a world point. */
function roomAt(world: { x: number; y: number }): FloorMapShape | null {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return (
    shapes.find((s) => {
      const pts = roomPoints(s);
      return s.type === 'room' && (!currentPlanId || !s.planId || s.planId === currentPlanId) && !!pts && pts.length >= 3 && pointInPolygon(world, pts);
    }) ?? null
  );
}

/** The room the 3D camera looks at now, if any. */
export function roomInView3d(): string | null {
  const at = lookAt?.();
  return at ? roomAt({ x: mmToWorld(at.x), y: mmToWorld(at.y) })?.id ?? null : null;
}

/** Frame the room (or the point) on the plan once its canvas is there. */
function frameWhenReady(roomId: string | null, point: { x: number; y: number } | null, tries = 20): void {
  if (!document.querySelector('[data-testid="editor-v2-canvas"]')) {
    if (tries > 0) requestAnimationFrame(() => frameWhenReady(roomId, point, tries - 1));
    return;
  }
  const r = mmToWorld(2000);
  const box = roomId ? boxOf([roomId]) : point ? { minX: point.x - r, minY: point.y - r, maxX: point.x + r, maxY: point.y + r } : null;
  frameBesideDock(box);
}

/** Take a plan-only tool to the plan: the view changes, the tool is in hand, the plan opens where you looked. */
export function toPlanWith(tool: Tool | null, from: PlanReturn): void {
  const at = from.view === '3d' ? lookAt?.() : null;
  const point = at ? { x: mmToWorld(at.x), y: mmToWorld(at.y) } : null;
  useViewJump.getState().setBack(from);
  const store = useFloorMapStore.getState();
  store.setViewMode('floor');
  if (tool) store.setActiveTool(tool);
  if (from.reason === 'import') useViewJump.setState((s) => ({ importRequest: s.importRequest + 1 }));
  frameWhenReady(from.roomId, point);
}

/** "Tillbaka till 3D" / "Tillbaka till väggvyn": the view you came from, at the room you were in. */
export function goBack(): void {
  const back = useViewJump.getState().back;
  useViewJump.getState().setBack(null);
  if (!back) return;
  const store = useFloorMapStore.getState();
  store.setActiveTool('select');
  if (back.view === 'elevation') {
    useEditorUiStore.getState().setElevationRequest({ roomShapeId: back.roomId, wallId: back.wallId });
    return;
  }
  if (back.roomId) useEditorUiStore.getState().setFocusRoomId(back.roomId);
  store.setViewMode('3d');
}
