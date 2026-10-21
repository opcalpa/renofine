/**
 * The corner grips of a selected room. A room with a shape of its own ("egen
 * form") has full grips; a room that follows its walls has quieter ones, and a
 * drag on one lets the room go to a shape of its own (BACKLOG
 * planner-polish-after-import punkt 6). Drawn after the walls, so a corner that
 * sits on a wall line is a grip you can see and take (blind review 16 okt).
 */
import React from 'react';
import { Circle } from 'react-konva';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { isWallFreeRoom } from '../geometry/roomGaps';

const SELECT_COLOR = '#2563eb';

/** A point on a rounded corner's arc (it turns less than 20°): a room that follows its walls shows no grip there. */
function onBend(points: { x: number; y: number }[], i: number): boolean {
  const n = points.length;
  const a = points[(i - 1 + n) % n], p = points[i], b = points[(i + 1) % n];
  const t1 = Math.atan2(p.y - a.y, p.x - a.x), t2 = Math.atan2(b.y - p.y, b.x - p.x);
  let turn = Math.abs(t2 - t1);
  if (turn > Math.PI) turn = 2 * Math.PI - turn;
  return turn < (20 * Math.PI) / 180;
}

interface Props {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
}

export const RoomVertexGrips: React.FC<Props> = ({ shapes, planId, selectedIds, zoom }) => {
  const selected = new Set(selectedIds);
  const rooms = shapes.filter(
    (s) => s.type === 'room' && selected.has(s.id) && !s.hidden && !s.locked && (!planId || !s.planId || s.planId === planId)
  );
  // A room among several selected keeps its grips only when it is its own shape (a marquee over a plan is no dot field).
  const one = rooms.length === 1;
  return (
    <>
      {rooms.flatMap((room) => {
        const free = isWallFreeRoom(room, shapes, planId);
        if (!free && !one) return [];
        const points = (room.coordinates as PolygonCoordinates)?.points ?? [];
        return points.map((p, i) => (!free && onBend(points, i) ? null : (
          <Circle
            key={`${room.id}:v${i}`}
            name={`roomvertex:${room.id}:${i}`}
            x={p.x}
            y={p.y}
            radius={(free ? 5 : 3.5) / zoom}
            fill="#ffffff"
            stroke={SELECT_COLOR}
            strokeWidth={(free ? 1.5 : 1) / zoom}
            opacity={free ? 1 : 0.8}
            hitStrokeWidth={8 / zoom}
            perfectDrawEnabled={false}
          />
        )));
      })}
    </>
  );
};
