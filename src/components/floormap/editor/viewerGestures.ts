/**
 * Looking at a drawing without editing it (a phone, a read-only share): one
 * finger or a mouse drag pans, two fingers pinch-zoom around their midpoint,
 * and a tap selects what is under it so its panel opens in read mode.
 * Nothing here can change a shape.
 */
import { useMemo, useRef } from 'react';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from './state/uiStore';
import { isSizedObject } from './objects/objectSize';

type Point = { x: number; y: number };
export type View = { zoom: number; panX: number; panY: number };

/** Movement under this many screen pixels is still a tap. */
export const TAP_SLOP = 8;
const TAP_MS = 500;

/**
 * Zoom by the ratio of finger spread and keep the world point that sat under
 * the starting midpoint under the current midpoint (so a pinch also pans).
 */
export function pinchView(start: View, startMid: Point, startDist: number, mid: Point, dist: number, minZoom: number, maxZoom: number): View {
  const ratio = startDist > 0 ? dist / startDist : 1;
  const zoom = Math.min(maxZoom, Math.max(minZoom, start.zoom * ratio));
  const worldX = (startMid.x - start.panX) / start.zoom;
  const worldY = (startMid.y - start.panY) / start.zoom;
  return { zoom, panX: mid.x - worldX * zoom, panY: mid.y - worldY * zoom };
}

/**
 * Konva nodes carry the shape id in `name`, bare or behind a role prefix
 * (`roomlabel:<id>`, `dim:<id>`, `roomvertex:<id>:2`). A tap on a room's name
 * is a tap on the room.
 */
export function shapeIdOfNode(name: string | undefined, isShape: (id: string) => boolean): string | null {
  if (!name) return null;
  return [name, ...name.split(':')].find(isShape) ?? null;
}

/** A tap opens what a double-click opens in the editor: the panel for that kind of thing, in read mode. */
function openPanelFor(shape: FloorMapShape) {
  const ui = useEditorUiStore.getState();
  if (shape.type === 'room') ui.setRoomPanelId(shape.id, null);
  else if (shape.type === 'wall') ui.setWallDetailsId(shape.id);
  else if (shape.type === 'opening') ui.setOpeningDetailsId(shape.id);
  else if (isSizedObject(shape)) ui.setObjectDetailsId(shape.id);
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

interface Gesture {
  pointers: Map<number, Point>;
  down: { at: Point; time: number } | null;
  moved: boolean;
  last: Point | null;
  pinch: { view: View; mid: Point; dist: number } | null;
}

export function useViewerGestures(stageRef: React.RefObject<Konva.Stage>, minZoom: number, maxZoom: number) {
  const gesture = useRef<Gesture>({ pointers: new Map(), down: null, moved: false, last: null, pinch: null });

  return useMemo(() => {
    const local = (stage: Konva.Stage, evt: PointerEvent): Point => {
      const rect = stage.container().getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    };

    const startPinch = () => {
      const g = gesture.current;
      const [a, b] = [...g.pointers.values()];
      g.pinch = { view: { ...useFloorMapStore.getState().viewState }, mid: midpoint(a, b), dist: distance(a, b) };
      g.moved = true;
    };

    const selectAt = (stage: Konva.Stage, at: Point) => {
      const store = useFloorMapStore.getState();
      const hit = shapeIdOfNode(stage.getIntersection(at)?.name(), (id) => store.shapes.some((s) => s.id === id));
      store.setSelectedShapeIds(hit ? [hit] : []);
      const shape = hit ? store.shapes.find((s) => s.id === hit) : undefined;
      if (shape) openPanelFor(shape);
    };

    return {
      onPointerDown: (e: KonvaEventObject<PointerEvent>) => {
        const stage = stageRef.current;
        if (!stage) return;
        const g = gesture.current;
        const at = local(stage, e.evt);
        g.pointers.set(e.evt.pointerId, at);
        if (g.pointers.size === 1) {
          g.down = { at, time: performance.now() };
          g.moved = false;
          g.last = at;
          g.pinch = null;
        } else if (g.pointers.size === 2) {
          startPinch();
        }
      },
      onPointerMove: (e: KonvaEventObject<PointerEvent>) => {
        const stage = stageRef.current;
        const g = gesture.current;
        if (!stage) return;
        // A mouse moving with no button down hovers: what is under it is marked and the hover row names it.
        if (!g.pointers.has(e.evt.pointerId)) {
          if (e.evt.pointerType === 'mouse' && g.pointers.size === 0) {
            const store = useFloorMapStore.getState();
            const hit = shapeIdOfNode(stage.getIntersection(local(stage, e.evt))?.name(), (id) => store.shapes.some((s) => s.id === id));
            useEditorUiStore.getState().setHoverShapeId(hit);
          }
          return;
        }
        const at = local(stage, e.evt);
        g.pointers.set(e.evt.pointerId, at);
        const store = useFloorMapStore.getState();
        if (g.pinch && g.pointers.size >= 2) {
          const [a, b] = [...g.pointers.values()];
          store.setViewState(pinchView(g.pinch.view, g.pinch.mid, g.pinch.dist, midpoint(a, b), distance(a, b), minZoom, maxZoom));
          return;
        }
        if (!g.last) return;
        if (!g.moved && g.down && distance(at, g.down.at) < TAP_SLOP) return;
        g.moved = true;
        const { panX, panY } = store.viewState;
        store.setViewState({ panX: panX + at.x - g.last.x, panY: panY + at.y - g.last.y });
        g.last = at;
      },
      onPointerUp: (e: KonvaEventObject<PointerEvent>) => {
        const stage = stageRef.current;
        const g = gesture.current;
        if (!stage || !g.pointers.has(e.evt.pointerId)) return;
        const tap = !g.moved && g.down && performance.now() - g.down.time < TAP_MS ? g.down.at : null;
        g.pointers.delete(e.evt.pointerId);
        if (g.pointers.size === 1) {
          // Lifting one finger of a pinch: the other continues as a pan from where it is.
          g.pinch = null;
          g.last = [...g.pointers.values()][0];
          return;
        }
        if (g.pointers.size === 0) {
          g.down = null;
          g.last = null;
          g.pinch = null;
          if (tap) selectAt(stage, tap);
        }
      },
    };
  }, [stageRef, minZoom, maxZoom]);
}
