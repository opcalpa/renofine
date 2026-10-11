/**
 * The room seen from above, in the corner of the wall view: which wall you are
 * looking at, from where, and a click away from any other — and a double-click
 * away from the next room.
 *
 * The current wall is amber with a view cone from where you stand; the other
 * walls of the room are clickable lines; the rest of the home is drawn around
 * it. Drag to look further, scroll to zoom, double-click the room itself to
 * come back. Double-clicking another room walks into it (the wall view keeps
 * facing the same way). Plain SVG in world units.
 */
import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { insideNear, type Pt } from './edgeRuns';

export interface MiniPlanPage {
  start: Pt;
  end: Pt;
  label: string;
  hasWall: boolean;
}

export interface MiniPlanNeighbour {
  id: string;
  name: string | null;
  points: Pt[];
}

interface RoomMiniPlanProps {
  room: Pt[];
  neighbours: MiniPlanNeighbour[];
  pages: MiniPlanPage[];
  current: number;
  onSelect: (index: number) => void;
  /** Walk into another room; `at` is the double-clicked point (world units). */
  onRoom?: (roomId: string, at: Pt) => void;
  className?: string;
}

const W = 176;
const H = 136;
/** Pointer travel (px) after which a press is a pan, not a click. */
const DRAG_PX = 3;

/** The quad `half` either side of a wall line. */
function band(p: { start: Pt; end: Pt }, half: number): Pt[] {
  const L = Math.hypot(p.end.x - p.start.x, p.end.y - p.start.y) || 1;
  const nx = (-(p.end.y - p.start.y) / L) * half, ny = ((p.end.x - p.start.x) / L) * half;
  return [
    { x: p.start.x + nx, y: p.start.y + ny },
    { x: p.end.x + nx, y: p.end.y + ny },
    { x: p.end.x - nx, y: p.end.y - ny },
    { x: p.start.x - nx, y: p.start.y - ny },
  ];
}

export const RoomMiniPlan: React.FC<RoomMiniPlanProps> = ({ room, neighbours, pages, current, onSelect, onRoom, className }) => {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  const [hoverRoom, setHoverRoom] = useState<MiniPlanNeighbour | null>(null);
  // Pan (world units) and zoom (>1 = closer) on top of the room-fitted frame.
  const [view, setView] = useState({ dx: 0, dy: 0, zoom: 1 });
  const press = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const frame = useMemo(() => {
    const xs = room.map((p) => p.x), ys = room.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const size = Math.max(x1 - x0, y1 - y0) || 1;
    const pad = size * 0.18;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2, size };
  }, [room]);

  if (room.length < 3 || pages.length === 0) return null;
  const poly = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');
  const page = pages[current];
  // Where you stand: in from the middle of the wall, a third of the room deep.
  const eye = page ? insideNear(page, room, frame.size * 0.3) : null;
  const shown = hover ?? current;

  const vw = frame.w / view.zoom;
  const vh = frame.h / view.zoom;
  const vx = frame.x + (frame.w - vw) / 2 + view.dx;
  const vy = frame.y + (frame.h - vh) / 2 + view.dy;
  // World units per screen px (the SVG keeps its aspect, so take the larger).
  const perPx = Math.max(vw / W, vh / H);
  const moved = view.dx !== 0 || view.dy !== 0 || view.zoom !== 1;

  const toWorld = (clientX: number, clientY: number): Pt | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    press.current = { x: e.clientX, y: e.clientY, dx: view.dx, dy: view.dy, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const mx = e.clientX - p.x, my = e.clientY - p.y;
    if (!p.moved && Math.hypot(mx, my) < DRAG_PX) return;
    if (!p.moved) {
      p.moved = true;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    }
    setView((v) => ({ ...v, dx: p.dx - mx * perPx, dy: p.dy - my * perPx }));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
    // Leave `press` until the click that follows has read `moved`.
    window.setTimeout(() => (press.current = null), 0);
  };
  const wasDrag = () => !!press.current?.moved;

  const onWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const factor = e.deltaY > 0 ? 1 / 1.2 : 1.2;
    setView((v) => ({ ...v, zoom: Math.min(4, Math.max(0.35, v.zoom * factor)) }));
  };

  const hint = hoverRoom
    ? t('elevation.miniPlanGoTo', 'Dubbelklicka: gå till {{room}}', { room: hoverRoom.name || t('floorDetails.unnamed', 'Rum utan namn') })
    : moved
      ? t('elevation.miniPlanReset', 'Dubbelklicka rummet: tillbaka')
      : t('elevation.miniPlanHint', 'Klicka på en vägg');

  return (
    <div
      className={`rounded-xl border bg-white/95 p-2 shadow-lg backdrop-blur ${className ?? ''}`}
      data-testid="elevation-mini-plan"
      // The wall view swipes between walls on drag; the map keeps its own drags.
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="mb-1 flex items-baseline justify-between gap-2 px-0.5 text-[11px] leading-tight">
        <span className="font-medium text-gray-700">{pages[shown]?.label}</span>
        <span className="truncate text-gray-400" data-testid="mini-plan-hint">{hint}</span>
      </div>
      <svg
        ref={svgRef}
        width={W}
        height={H}
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={t('elevation.miniPlanLabel', 'Rummet sett ovanifrån')}
        className={press.current?.moved ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onWheel={onWheel}
        data-testid="mini-plan-svg"
      >
        {neighbours.map((n) => (
          <polygon
            key={n.id}
            points={poly(n.points)}
            fill={hoverRoom?.id === n.id ? '#e0e7ff' : '#f3f4f6'}
            stroke={hoverRoom?.id === n.id ? '#6366f1' : '#d1d5db'}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            style={{ cursor: onRoom ? 'pointer' : undefined }}
            onMouseEnter={() => setHoverRoom(n)}
            onMouseLeave={() => setHoverRoom(null)}
            onDoubleClick={(e) => {
              const at = toWorld(e.clientX, e.clientY);
              if (onRoom && at) onRoom(n.id, at);
            }}
            data-testid={`mini-plan-room-${n.id}`}
          >
            <title>{n.name ?? ''}</title>
          </polygon>
        ))}
        <polygon
          points={poly(room)}
          fill="#ffffff"
          stroke="#9ca3af"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          onDoubleClick={() => setView({ dx: 0, dy: 0, zoom: 1 })}
        />
        {eye && page && (
          <>
            <polygon points={poly([eye, page.start, page.end])} fill="#f59e0b" fillOpacity={0.18} stroke="none" pointerEvents="none" />
            <circle cx={eye.x} cy={eye.y} r={frame.size * 0.035} fill="#f59e0b" pointerEvents="none" />
          </>
        )}
        {pages.map((p, i) => {
          const active = i === current;
          return (
            <g
              key={i}
              onClick={() => !wasDrag() && onSelect(i)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: 'pointer' }}
              data-testid={`mini-plan-wall-${i}`}
            >
              {/* A band around the wall: easy to hit with a finger, and a real box (a bare line has none). */}
              <polygon points={poly(band(p, frame.size * 0.05))} fill="transparent" />
              <line
                x1={p.start.x}
                y1={p.start.y}
                x2={p.end.x}
                y2={p.end.y}
                stroke={active ? '#f59e0b' : hover === i ? '#475569' : p.hasWall ? '#94a3b8' : '#cbd5e1'}
                strokeWidth={active ? 5 : hover === i ? 4 : 3}
                strokeDasharray={p.hasWall ? undefined : '4 3'}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
