/**
 * The room seen from above, in the corner of the wall view: which wall you are
 * looking at, from where, and a click away from any other.
 *
 * The current wall is amber with a view cone from where you stand; the other
 * walls of the room are clickable lines; neighbouring rooms are faint so the
 * room reads in its place in the home. Plain SVG in world units — it never
 * pans or zooms, it is a map.
 */
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { insideNear, type Pt } from './edgeRuns';

export interface MiniPlanPage {
  start: Pt;
  end: Pt;
  label: string;
  hasWall: boolean;
}

interface RoomMiniPlanProps {
  room: Pt[];
  neighbours: Pt[][];
  pages: MiniPlanPage[];
  current: number;
  onSelect: (index: number) => void;
  className?: string;
}

const W = 176;
const H = 136;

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

export const RoomMiniPlan: React.FC<RoomMiniPlanProps> = ({ room, neighbours, pages, current, onSelect, className }) => {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);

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

  return (
    <div
      className={`rounded-xl border bg-white/95 p-2 shadow-lg backdrop-blur ${className ?? ''}`}
      data-testid="elevation-mini-plan"
    >
      <div className="mb-1 flex items-baseline justify-between gap-2 px-0.5 text-[11px] leading-tight">
        <span className="font-medium text-gray-700">{pages[shown]?.label}</span>
        <span className="text-gray-400">{t('elevation.miniPlanHint', 'Klicka på en vägg')}</span>
      </div>
      <svg
        width={W}
        height={H}
        viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={t('elevation.miniPlanLabel', 'Rummet sett ovanifrån')}
      >
        {neighbours.map((n, i) => (
          <polygon key={i} points={poly(n)} fill="#f3f4f6" stroke="#d1d5db" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        <polygon points={poly(room)} fill="#ffffff" stroke="#9ca3af" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {eye && page && (
          <>
            <polygon
              points={poly([eye, page.start, page.end])}
              fill="#f59e0b"
              fillOpacity={0.18}
              stroke="none"
            />
            <circle cx={eye.x} cy={eye.y} r={frame.size * 0.035} fill="#f59e0b" />
          </>
        )}
        {pages.map((p, i) => {
          const active = i === current;
          return (
            <g
              key={i}
              onClick={() => onSelect(i)}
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
