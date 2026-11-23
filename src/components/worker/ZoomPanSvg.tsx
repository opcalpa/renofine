/**
 * ZoomPanSvg — wraps an SVG with pinch / drag / wheel / button zoom + pan (W2).
 * Uses a CSS transform on a wrapping div (not the SVG viewBox) so markers inside
 * stay clickable and hit-testing keeps working. A gesture that pans/pinches
 * suppresses the trailing marker click (so panning never selects an object).
 *
 * touch-action is relaxed to pan-y when not zoomed, so a one-finger drag still
 * scrolls the page until the worker explicitly zooms in.
 */
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Minus, Maximize2 } from "lucide-react";

const MIN_SCALE = 1;
const MAX_SCALE = 6;

type View = { scale: number; x: number; y: number };

/** Zoom by `factor`, keeping the point (cx,cy) (container-relative px) stationary. */
function zoomedAround(prev: View, factor: number, cx: number, cy: number): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev.scale * factor));
  if (scale === MIN_SCALE) return { scale: 1, x: 0, y: 0 };
  const f = scale / prev.scale;
  return { scale, x: cx - (cx - prev.x) * f, y: cy - (cy - prev.y) * f };
}

interface ZoomPanSvgProps {
  viewBox: string;
  className?: string;
  maxHeight?: number;
  /** The + − buttons; off where a full-screen plan is one tap away (beslut 18 nov § 5). */
  controls?: boolean;
  children: ReactNode;
}

export function ZoomPanSvg({ viewBox, className, maxHeight = 220, controls = true, children }: ZoomPanSvgProps) {
  const { t } = useTranslation();
  const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDist = useRef<number | null>(null);
  const didGesture = useRef(false);
  const moved = useRef(0);

  const rel = (clientX: number, clientY: number) => {
    const r = containerRef.current?.getBoundingClientRect();
    return { x: clientX - (r?.left ?? 0), y: clientY - (r?.top ?? 0) };
  };

  const zoomAround = (factor: number, cx: number, cy: number) => {
    setTransform((prev) => zoomedAround(prev, factor, cx, cy));
  };

  // The pointer is held only once a pan or pinch has begun: held from the first touch, every tap landed on the
  // box and never reached a number on the drawing.
  const hold = (pointerId: number) => {
    try {
      if (!containerRef.current?.hasPointerCapture?.(pointerId)) containerRef.current?.setPointerCapture?.(pointerId);
    } catch {
      // ignore (e.g. synthetic events with no real pointer id)
    }
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    pointers.current.set(e.pointerId, rel(e.clientX, e.clientY));
    moved.current = 0;
    didGesture.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId)!;
    const cur = rel(e.clientX, e.clientY);
    pointers.current.set(e.pointerId, cur);

    if (pointers.current.size === 2 && pinchDist.current != null) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist.current > 0) {
        zoomAround(dist / pinchDist.current, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      pinchDist.current = dist;
      didGesture.current = true;
      for (const id of pointers.current.keys()) hold(id);
      return;
    }

    if (pointers.current.size === 1 && transform.scale > 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) {
        didGesture.current = true;
        hold(e.pointerId);
      }
      setTransform((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchDist.current = null;
  };

  // Wheel like a map: a pinch (trackpad sends ctrlKey) or Ctrl+wheel zooms, a plain
  // swipe pans once zoomed in, and at full view the page scrolls as usual. React
  // attaches wheel as passive, so preventDefault needs a native listener.
  const scaleRef = useRef(1);
  scaleRef.current = transform.scale;
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        // Trackpad pinch sends small deltas; a mouse notch (~100) is capped at one step.
        const factor = Math.min(1.15, Math.max(1 / 1.15, Math.exp(-e.deltaY * 0.01)));
        setTransform((p) => zoomedAround(p, factor, e.clientX - r.left, e.clientY - r.top));
        return;
      }
      if (scaleRef.current <= MIN_SCALE) return;
      e.preventDefault();
      setTransform((p) => ({ ...p, x: p.x - e.deltaX, y: p.y - e.deltaY }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Capture phase: swallow the click that ends a pan/pinch so it never selects a marker.
  const onClickCapture = (e: ReactMouseEvent) => {
    if (didGesture.current) {
      e.stopPropagation();
      didGesture.current = false;
    }
  };

  const zoomButton = (factor: number) => {
    const el = containerRef.current;
    zoomAround(factor, (el?.clientWidth ?? 0) / 2, (el?.clientHeight ?? 0) / 2);
  };

  const interactive = transform.scale > 1;

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="overflow-hidden rounded"
        style={{ maxHeight, touchAction: interactive ? "none" : "pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={(e) => {
          if (!containerRef.current?.hasPointerCapture?.(e.pointerId)) onPointerUp(e);
        }}
        onClickCapture={onClickCapture}
      >
        <div
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: "0 0",
            cursor: interactive ? "grab" : "default",
          }}
        >
          <svg
            viewBox={viewBox}
            className={className}
            style={{ width: "100%", display: "block", maxHeight }}
            preserveAspectRatio="xMidYMid meet"
          >
            {children}
          </svg>
        </div>
      </div>

      {controls && (
      <div className="absolute right-1 top-1 flex flex-col gap-1">
        <button
          type="button"
          aria-label={t("roomItems.zoomIn", "Zoom in")}
          onClick={() => zoomButton(1.4)}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/90 text-foreground shadow-sm backdrop-blur-sm hover:bg-muted"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label={t("roomItems.zoomOut", "Zoom out")}
          onClick={() => zoomButton(1 / 1.4)}
          disabled={!interactive}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/90 text-foreground shadow-sm backdrop-blur-sm hover:bg-muted disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        {interactive && (
          <button
            type="button"
            aria-label={t("roomItems.resetZoom", "Reset view")}
            onClick={() => setTransform({ scale: 1, x: 0, y: 0 })}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background/90 text-foreground shadow-sm backdrop-blur-sm hover:bg-muted"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      )}
    </div>
  );
}
