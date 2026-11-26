/**
 * One straight view of the furniture: its boards in the architect's lines, the
 * room around it grey and out of reach, the measures, and a board you drag that
 * fastens to the others' edges with the gap written as a number.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  boundsOf,
  floorY,
  gapsAround,
  hiddenIds,
  moveBox,
  project,
  snapMove,
  type Box,
  type FocusView,
  type Projected,
  type Snap,
} from './furnitureGeometry';

const INK = '#1A140A';
const MUTED = '#6B6357';
const GREEN = '#2F5D4E';
const OAK = '#F4EFE4';
const ROOM_FILL = '#EFEAE0';
const ROOM_LINE = '#C9C2B6';

const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

interface Props {
  view: FocusView;
  boxes: Box[];
  room: { things: Box[]; walls: Box[] };
  /** A grey thing's name (Säng), written in it so the room reads. */
  roomName: (id: string) => string;
  selId: string | null;
  readOnly: boolean;
  onSelect: (id: string) => void;
  onPlace: (id: string, next: Box) => void;
}

interface Drag {
  id: string;
  x: number;
  y: number;
  box: Box;
  proj: Projected;
  moved: boolean;
}

export function FurnitureView({ view, boxes, room, roomName, selId, readOnly, onSelect, onPlace }: Props) {
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ id: string; box: Box; snap: Snap } | null>(null);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setPreview(null), [view]);

  // The window is set by the boards as they stand, not as dragged, so the paper holds still under the hand.
  const win = useMemo(() => {
    const ps = boxes.map((b) => project(b, view));
    const x0 = Math.min(...ps.map((p) => p.x0)), x1 = Math.max(...ps.map((p) => p.x1));
    const y0 = Math.min(...ps.map((p) => p.y0)), y1 = Math.max(...ps.map((p) => p.y1));
    const pad = Math.max(300, 0.7 * Math.max(x1 - x0, y1 - y0));
    const fy = floorY(view);
    return { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad * 0.6, y1: (fy !== null ? Math.max(y1, fy) : y1) + pad * 0.7 };
  }, [boxes, view]);

  const k = Math.min(size.w / (win.x1 - win.x0), size.h / (win.y1 - win.y0));
  const ox = (size.w - (win.x1 - win.x0) * k) / 2 - win.x0 * k;
  const oy = (size.h - (win.y1 - win.y0) * k) / 2 - win.y0 * k;
  const X = (v: number) => ox + v * k;
  const Y = (v: number) => oy + v * k;

  const shown = boxes.map((b) => (preview && preview.id === b.id ? preview.box : b));
  const proj = shown.map((b) => project(b, view)).sort((p, q) => p.near - q.near);
  const hidden = hiddenIds(proj);
  const sel = proj.find((p) => p.id === selId) ?? null;
  const gaps = sel ? gapsAround(sel, proj.filter((p) => p.id !== sel.id), view) : [];
  const fy = floorY(view);
  const clip = { x: X(win.x0), y: Y(win.y0), w: (win.x1 - win.x0) * k, h: (win.y1 - win.y0) * k };

  const onDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    const box = boxes.find((b) => b.id === id);
    if (!box) return;
    onSelect(id);
    if (readOnly) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { id, x: e.clientX, y: e.clientY, box, proj: project(box, view), moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    d.moved = true;
    const others = boxes.filter((b) => b.id !== d.id).map((b) => project(b, view));
    // Alt lets go of the edges, for a board set by eye.
    const snap = e.altKey ? { dx, dy, guides: [] } : snapMove(d.proj, others, view, dx, dy, 10 / k);
    if (fy !== null && !e.altKey) snap.dy = Math.min(snap.dy, fy - d.proj.y1);
    setPreview({ id: d.id, box: moveBox(d.box, view, snap.dx, snap.dy), snap });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && preview && preview.id === d.id) onPlace(d.id, preview.box);
    setPreview(null);
  };

  const bb = boundsOf(shown);
  const all = bb ? project({ id: '', ...bb }, view) : null;
  // The height measure goes on the side the room leaves free (the bed to the left: on the right).
  const crowded = (lo: number, hi: number) =>
    !!all && [...room.things, ...room.walls].some((b) => {
      const p = project(b, view);
      return p.x1 > lo && p.x0 < hi && p.y1 > all.y0 && p.y0 < all.y1;
    });
  const heightLeft = !all || !crowded(all.x0 - 60 / k, all.x0) || crowded(all.x1, all.x1 + 60 / k);
  const hx = all ? (heightLeft ? X(all.x0) - 22 : X(all.x1) + 22) : 0;
  const dimText = (x: number, y: number, text: string, anchor: 'middle' | 'end' | 'start' = 'middle', color = MUTED) => (
    <text x={x} y={y} textAnchor={anchor} fontSize={11} fill={color} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {text}
    </text>
  );

  return (
    <div ref={hostRef} className="relative h-full w-full select-none" data-testid="furniture-view">
      <svg width={size.w} height={size.h} className="block" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <defs>
          <clipPath id="furniture-room-clip">
            <rect x={clip.x} y={clip.y} width={clip.w} height={clip.h} />
          </clipPath>
        </defs>

        {/* The room: grey, beneath everything, never in the hand. */}
        <g clipPath="url(#furniture-room-clip)" pointerEvents="none">
          {[...room.walls.map((b) => ({ b, wall: true })), ...room.things.map((b) => ({ b, wall: false }))].map(({ b, wall }) => {
            const p = project(b, view);
            return (
              <g key={`room-${b.id}`}>
              <rect
                x={X(p.x0)}
                y={Y(p.y0)}
                width={(p.x1 - p.x0) * k}
                height={(p.y1 - p.y0) * k}
                fill={wall ? '#E4DED3' : ROOM_FILL}
                stroke={ROOM_LINE}
                strokeWidth={0.8}
              />
              {Math.min(X(p.x1), clip.x + clip.w) - Math.max(X(p.x0), clip.x) > 40 && (
                <text x={Math.max(X(p.x0), clip.x) + 6} y={Math.max(Y(p.y0), clip.y) + 14} fontSize={11} fill="#8A8276">
                  {wall ? t('furniture.wall', 'Vägg') : roomName(b.id)}
                </text>
              )}
              </g>
            );
          })}
          {fy !== null && <line x1={clip.x} x2={clip.x + clip.w} y1={Y(fy)} y2={Y(fy)} stroke={MUTED} strokeWidth={1} />}
        </g>

        {/* The boards, far to near: a nearer board covers what is behind it. */}
        {proj.map((p) => {
          const on = p.id === selId;
          return (
            <rect
              key={p.id}
              data-testid={`furniture-board-${p.id}`}
              x={X(p.x0)}
              y={Y(p.y0)}
              width={Math.max(1, (p.x1 - p.x0) * k)}
              height={Math.max(1, (p.y1 - p.y0) * k)}
              fill={on ? 'rgba(47,93,78,0.14)' : OAK}
              stroke={on ? GREEN : INK}
              strokeWidth={on ? 1.6 : 1}
              style={{ cursor: readOnly ? 'pointer' : 'move' }}
              onPointerDown={(e) => onDown(e, p.id)}
            />
          );
        })}
        {/* What is behind a nearer board, dashed: the shelf's ends behind the sides, seen from the side. */}
        {proj
          .filter((p) => hidden.has(p.id))
          .map((p) => (
            <rect
              key={`h-${p.id}`}
              x={X(p.x0)}
              y={Y(p.y0)}
              width={(p.x1 - p.x0) * k}
              height={(p.y1 - p.y0) * k}
              fill="none"
              stroke={p.id === selId ? GREEN : MUTED}
              strokeWidth={p.id === selId ? 1.4 : 0.8}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          ))}

        {/* Where the dragged board fastened. */}
        {preview?.snap.guides.map((g, i) =>
          g.axis === 'x' ? (
            <line key={i} x1={X(g.at)} x2={X(g.at)} y1={clip.y} y2={clip.y + clip.h} stroke={GREEN} strokeWidth={0.8} strokeDasharray="2 3" pointerEvents="none" />
          ) : (
            <line key={i} y1={Y(g.at)} y2={Y(g.at)} x1={clip.x} x2={clip.x + clip.w} stroke={GREEN} strokeWidth={0.8} strokeDasharray="2 3" pointerEvents="none" />
          )
        )}

        {/* The outer measure: width under the furniture, height (or depth from above) to its left. */}
        {all && (
          <g pointerEvents="none">
            <line x1={X(all.x0)} x2={X(all.x1)} y1={Y(all.y1) + 22} y2={Y(all.y1) + 22} stroke={MUTED} strokeWidth={0.8} />
            <line x1={X(all.x0)} x2={X(all.x0)} y1={Y(all.y1) + 16} y2={Y(all.y1) + 28} stroke={MUTED} strokeWidth={0.8} />
            <line x1={X(all.x1)} x2={X(all.x1)} y1={Y(all.y1) + 16} y2={Y(all.y1) + 28} stroke={MUTED} strokeWidth={0.8} />
            {dimText((X(all.x0) + X(all.x1)) / 2, Y(all.y1) + 40, mm(all.x1 - all.x0), 'middle', INK)}
            <line x1={hx} x2={hx} y1={Y(all.y0)} y2={Y(all.y1)} stroke={MUTED} strokeWidth={0.8} />
            <line x1={hx - 6} x2={hx + 6} y1={Y(all.y0)} y2={Y(all.y0)} stroke={MUTED} strokeWidth={0.8} />
            <line x1={hx - 6} x2={hx + 6} y1={Y(all.y1)} y2={Y(all.y1)} stroke={MUTED} strokeWidth={0.8} />
            {dimText(hx + (heightLeft ? -8 : 8), (Y(all.y0) + Y(all.y1)) / 2 + 4, mm(all.y1 - all.y0), heightLeft ? 'end' : 'start', INK)}
          </g>
        )}

        {/* The gaps around the chosen board, as numbers: 0 is fastened, the rest is air. */}
        {gaps.map((g, i) =>
          g.axis === 'x' ? (
            <g key={`g${i}`} pointerEvents="none" data-testid="furniture-gap">
              <line x1={X(g.from)} x2={X(g.to)} y1={Y(g.at)} y2={Y(g.at)} stroke={GREEN} strokeWidth={0.8} />
              {dimText((X(g.from) + X(g.to)) / 2, Y(g.at) - 5, mm(g.mm), 'middle', GREEN)}
            </g>
          ) : (
            <g key={`g${i}`} pointerEvents="none" data-testid="furniture-gap">
              <line y1={Y(g.from)} y2={Y(g.to)} x1={X(g.at)} x2={X(g.at)} stroke={GREEN} strokeWidth={0.8} />
              {dimText(X(g.at) + 5, (Y(g.from) + Y(g.to)) / 2 + 4, mm(g.mm), 'start', GREEN)}
            </g>
          )
        )}
      </svg>
      {!readOnly && (
        <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-[#8A8276]">
          {t('furniture.dragHint', 'Dra en skiva: den fäster mot de andras kanter. Håll Alt för att släppa fritt. Piltangenter flyttar 1 mm (Shift 10).')}
        </p>
      )}
    </div>
  );
}
