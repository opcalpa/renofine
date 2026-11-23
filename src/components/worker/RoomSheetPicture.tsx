/**
 * An instruction's room picture drawn as the room sheet draws it (Andrej-kortet punkt 2, beslut 19 nov): the
 * room's walls, its doors with their swing, its windows and what stands in it, in the planner's own thin lines,
 * so the worker recognises the room. Every instruction in the room is a number on it, in the order he leafs
 * through them, the open one filled; a tap on a number opens that instruction. Loaded lazily: the sheet builder
 * brings the object catalog with it.
 */
import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { rowToShape, type ShapeRow } from '@/components/floormap/utils/shapeRow';
import { migrateShapes } from '@/components/floormap/editor/migration/migrateShapes';
import { buildPlanView } from '@/components/floormap/editor/export/planView';
import { SheetItems } from '@/components/floormap/editor/export/SheetSvg';
import { scaleBy, transformItems } from '@/components/floormap/editor/export/drawing';
import type { FloorMapShape, PolygonCoordinates } from '@/components/floormap/types';
import { ZoomPanSvg } from './ZoomPanSvg';
import { alongRoom, type Line } from './wallAlongRoom';

/** An instruction's number on the picture, at a spot on the plan (world units, as the link sends them). */
export interface SheetMark {
  key: string;
  n: number;
  x: number;
  y: number;
}

/** The plan's shapes, converted once per set of rows the link sent. */
const shapesOf = new WeakMap<ShapeRow[], FloorMapShape[]>();
function planShapes(rows: ShapeRow[]): FloorMapShape[] {
  let shapes = shapesOf.get(rows);
  if (!shapes) {
    shapes = migrateShapes(rows.map(rowToShape));
    shapesOf.set(rows, shapes);
  }
  return shapes;
}

/** Selection blue, as on the mini map and the planner. */
const FOCUS = '#2563eb';
/** World units per mm: the worker's plan rows are in world units, 10 mm each. */
const PPM = 0.1;
/** The room drawn this many paper mm across: the sheet's pens then read as hairlines on a phone. */
const ROOM_PAPER_MM = 60;

export interface RoomSheetPictureProps {
  rows: ShapeRow[];
  /** rooms.id of the room the picture is of. */
  roomId: string;
  marks: SheetMark[];
  focusKey?: string | null;
  focusWall?: Line;
  onPick?: (key: string) => void;
  maxHeight?: number;
  zoomControls?: boolean;
}

export default function RoomSheetPicture({ rows, roomId, marks, focusKey, focusWall, onPick, maxHeight = 200, zoomControls = false }: RoomSheetPictureProps) {
  const { t } = useTranslation();
  const prefix = useId().replace(/:/g, '');
  const view = useMemo(() => {
    const shapes = planShapes(rows);
    const room = shapes.find((s) => s.type === 'room' && s.roomId === roomId);
    const pts = (room?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
    if (!room || pts.length < 3) return null;
    const xs = pts.map((p) => p.x / PPM), ys = pts.map((p) => p.y / PPM);
    const scale = Math.max(10, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / ROOM_PAPER_MM);
    const plan = buildPlanView({ shapes, planId: room.planId ?? null, pxPerMm: PPM, scale, mode: 'all', roomId: room.id, t });
    // The builder's coordinates are model mm, its pens and letters paper mm: drawn on paper, as the sheet is.
    const b = plan.bounds;
    const items = transformItems(plan.items, scaleBy(1 / scale));
    return {
      // The room's name on top of what stands in it, never under a chair.
      items: [...items.filter((i) => i.k !== 'text'), ...items.filter((i) => i.k === 'text')],
      box: { x: b.x / scale, y: b.y / scale, w: b.w / scale, h: b.h / scale },
      // World units to paper mm.
      k: 1 / (PPM * scale),
      room: pts,
    };
  }, [rows, roomId, t]);

  if (!view) return null;
  const { items, box, k } = view;
  const lit = focusWall ? alongRoom(focusWall, view.room) : undefined;
  const pad = 3;
  const r = 2.4;

  return (
    <ZoomPanSvg viewBox={`${box.x - pad} ${box.y - pad} ${box.w + pad * 2} ${box.h + pad * 2}`} maxHeight={maxHeight} controls={zoomControls}>
      <g data-testid="worker-room-sheet" pointerEvents="none">
        <path d={`M${view.room.map((p) => `${p.x * k},${p.y * k}`).join('L')}Z`} fill="rgba(34, 197, 94, 0.08)" />
        <SheetItems items={items} prefix={prefix} />
      </g>
      {lit && (
        <line
          x1={lit.x1 * k}
          y1={lit.y1 * k}
          x2={lit.x2 * k}
          y2={lit.y2 * k}
          stroke={FOCUS}
          strokeWidth={1.4}
          strokeLinecap="round"
          opacity={0.85}
          pointerEvents="none"
          data-testid="worker-lap-focus-wall"
        />
      )}
      {marks.map((m) => {
        const on = m.key === focusKey;
        const x = m.x * k, y = m.y * k;
        return (
          <g
            key={m.key}
            style={{ cursor: onPick ? 'pointer' : 'default' }}
            onClick={() => onPick?.(m.key)}
            data-testid={on ? 'worker-room-sheet-number-open' : 'worker-room-sheet-number'}
          >
            <circle cx={x} cy={y} r={r * 1.8} fill="transparent" />
            <circle cx={x} cy={y} r={r} fill={on ? FOCUS : '#ffffff'} stroke={on ? FOCUS : '#1f2328'} strokeWidth={0.3} />
            <text
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={r * 1.15}
              fontWeight={600}
              fontFamily="Helvetica, Arial, sans-serif"
              fill={on ? '#ffffff' : '#1f2328'}
            >
              {m.n}
            </text>
          </g>
        );
      })}
    </ZoomPanSvg>
  );
}
