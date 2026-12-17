/**
 * Drawing on a tablet: one finger or the pencil draws, two fingers move the
 * view (pinch zooms around the fingers, both moving together pans), as in
 * every drawing app on an iPad.
 *
 * A first finger is held back for a moment before the tool sees it: if a
 * second finger lands in that moment it was the start of a pinch, and the
 * tool never hears of it. If the finger moves, lifts, or the moment passes, the
 * tool gets the press exactly where it began. A mouse and a pencil go straight
 * through.
 */
import { pinchView, TAP_SLOP, type View } from './viewerGestures';

type Point = { x: number; y: number };

/** How long a lone finger waits for a second one before it draws. */
export const SECOND_FINGER_MS = 120;

export interface PointerLike {
  evt: { pointerId: number; pointerType: string };
}

export interface TouchNavDeps<E extends PointerLike> {
  /** The tool layer, as before. */
  down(e: E): void;
  move(e: E): void;
  up(e: E): void;
  /** Point the stage's pointer at where this event happened (a held-back press is delivered later). */
  pointAt(e: E): void;
  /** Screen position of the event, relative to the drawing. */
  local(e: E): Point;
  /** A press the tool must see at once (a resize handle, a dimension label). */
  immediate(e: E): boolean;
  getView(): View;
  setView(view: Partial<View>): void;
  minZoom: number;
  maxZoom: number;
  schedule(fn: () => void, ms: number): unknown;
  unschedule(handle: unknown): void;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function createTouchNavigation<E extends PointerLike>(deps: TouchNavDeps<E>) {
  const touches = new Map<number, Point>();
  /** The first finger, not yet given to the tool. */
  let held: { e: E; id: number; at: Point; timer: unknown } | null = null;
  /** The finger the tool is following. */
  let drawing: number | null = null;
  /** Fingers moving the view: a pinch with two or more, a pan with one left. */
  let nav: { pinch: { view: View; mid: Point; dist: number } | null; last: Point | null } | null = null;

  const isTouch = (e: E) => e.evt.pointerType === 'touch';

  const release = () => {
    if (!held) return;
    const h = held;
    held = null;
    deps.unschedule(h.timer);
    drawing = h.id;
    deps.pointAt(h.e);
    deps.down(h.e);
  };

  const rebase = () => {
    if (!nav) return;
    const points = [...touches.values()];
    if (points.length >= 2) {
      const [a, b] = points;
      nav.pinch = { view: { ...deps.getView() }, mid: midpoint(a, b), dist: distance(a, b) };
      nav.last = null;
    } else {
      nav.pinch = null;
      nav.last = points[0] ?? null;
    }
  };

  const lift = (e: E) => {
    const id = e.evt.pointerId;
    if (!touches.has(id)) return;
    touches.delete(id);
    if (held?.id === id) {
      release();
      deps.pointAt(e);
    }
    if (drawing === id) {
      drawing = null;
      deps.up(e);
      return;
    }
    if (nav) {
      if (touches.size === 0) nav = null;
      else rebase();
    }
  };

  return {
    onPointerDown(e: E) {
      if (!isTouch(e)) return deps.down(e);
      const id = e.evt.pointerId;
      touches.set(id, deps.local(e));
      if (nav) return rebase();
      // A second finger while the first already draws is a resting hand: ignored.
      if (drawing !== null) return;
      if (held) {
        deps.unschedule(held.timer);
        held = null;
        nav = { pinch: null, last: null };
        return rebase();
      }
      if (deps.immediate(e)) {
        drawing = id;
        return deps.down(e);
      }
      held = { e, id, at: deps.local(e), timer: deps.schedule(release, SECOND_FINGER_MS) };
    },

    onPointerMove(e: E) {
      if (!isTouch(e)) return deps.move(e);
      const id = e.evt.pointerId;
      if (!touches.has(id)) return;
      const at = deps.local(e);
      touches.set(id, at);
      if (nav) {
        if (nav.pinch && touches.size >= 2) {
          const [a, b] = [...touches.values()];
          deps.setView(pinchView(nav.pinch.view, nav.pinch.mid, nav.pinch.dist, midpoint(a, b), distance(a, b), deps.minZoom, deps.maxZoom));
        } else if (nav.last) {
          const { panX, panY } = deps.getView();
          deps.setView({ panX: panX + at.x - nav.last.x, panY: panY + at.y - nav.last.y });
          nav.last = at;
        }
        return;
      }
      if (held?.id === id) {
        if (distance(at, held.at) < TAP_SLOP) return;
        release();
        deps.pointAt(e);
      }
      if (drawing === id) deps.move(e);
    },

    onPointerUp(e: E) {
      if (!isTouch(e)) return deps.up(e);
      lift(e);
    },

    /** The browser took the touch (a system gesture): nothing is held back for it. */
    onPointerCancel(e: E) {
      if (!isTouch(e)) return deps.up(e);
      lift(e);
    },

    /** The editor is going away. */
    dispose() {
      if (held) deps.unschedule(held.timer);
      held = null;
    },
  };
}
