/**
 * The corner grips of a selected room with a shape of its own ("egen form").
 * Drawn after the walls, so a corner that sits on a wall line is a grip you can
 * see and take, not a dot hidden under the wall (blind review 16 okt, punkt 6).
 */
import React from 'react';
import { Circle } from 'react-konva';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { isWallFreeRoom } from '../geometry/roomGaps';

const SELECT_COLOR = '#2563eb';

interface Props {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
}

export const RoomVertexGrips: React.FC<Props> = ({ shapes, planId, selectedIds, zoom }) => {
  const selected = new Set(selectedIds);
  const rooms = shapes.filter(
    (s) => s.type === 'room' && selected.has(s.id) && !s.hidden && (!planId || !s.planId || s.planId === planId) && isWallFreeRoom(s, shapes, planId)
  );
  return (
    <>
      {rooms.flatMap((room) =>
        ((room.coordinates as PolygonCoordinates)?.points ?? []).map((p, i) => (
          <Circle
            key={`${room.id}:v${i}`}
            name={`roomvertex:${room.id}:${i}`}
            x={p.x}
            y={p.y}
            radius={5 / zoom}
            fill="#ffffff"
            stroke={SELECT_COLOR}
            strokeWidth={1.5 / zoom}
            hitStrokeWidth={8 / zoom}
            perfectDrawEnabled={false}
          />
        ))
      )}
    </>
  );
};
