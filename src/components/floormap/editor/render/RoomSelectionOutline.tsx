/**
 * The selected room's edge, drawn above the walls. A room ends at its walls'
 * inner faces, so the wall drawn over it hid the very line that says which room
 * is selected (Carl 2026-10-19). A hairline, solid (a dash already means an
 * open side), never listening: walls under it are taken and moved as before.
 */
import React from 'react';
import { Line } from 'react-konva';
import type { FloorMapShape, PolygonCoordinates } from '../../types';

const SELECT_COLOR = '#2563eb';

interface Props {
  shapes: FloorMapShape[];
  planId: string | null;
  selectedIds: string[];
  zoom: number;
}

export const RoomSelectionOutline: React.FC<Props> = ({ shapes, planId, selectedIds, zoom }) => {
  const selected = new Set(selectedIds);
  const rooms = shapes.filter((s) => s.type === 'room' && selected.has(s.id) && !s.hidden && (!planId || !s.planId || s.planId === planId));
  return (
    <>
      {rooms.map((room) => (
        <Line
          key={room.id}
          points={((room.coordinates as PolygonCoordinates)?.points ?? []).flatMap((p) => [p.x, p.y])}
          closed
          stroke={SELECT_COLOR}
          strokeWidth={1.5 / zoom}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
    </>
  );
};
