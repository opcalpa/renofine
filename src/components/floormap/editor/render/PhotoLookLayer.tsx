/**
 * While photos' rows are confirmed: the room's wall finish as a band along the inside of its walls, edged by a hairline
 * so a white shows on a pale floor, so a ticked wall row shows in the plan as a floor row does (Carl 27 nov). Only in
 * that moment; the plan's own drawing of a room shows it in the wall view and 3D. The ceiling is not drawn: a plan does
 * not show a ceiling, and its row's swatch says its colour.
 */
import React from 'react';
import { Group, Line } from 'react-konva';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { usePhotoLook } from '../../photos/photoSession';

export const PhotoLookLayer: React.FC<{ shapes: FloorMapShape[]; zoom: number }> = ({ shapes, zoom }) => {
  const look = usePhotoLook((s) => s.look);
  const room = look ? shapes.find((s) => s.id === look.roomId) : undefined;
  const points = (room?.coordinates as PolygonCoordinates | undefined)?.points;
  if (!look || !points || points.length < 3) return null;
  const flat = points.flatMap((p) => [p.x, p.y]);
  const px = (n: number) => n / zoom;
  return (
    <Group listening={false}>
      {look.walls && (
        <Group
          clipFunc={(ctx) => {
            ctx.beginPath();
            points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.closePath();
          }}
        >
          <Line points={flat} closed stroke="#6b6b6b" strokeWidth={px(22)} perfectDrawEnabled={false} />
          <Line points={flat} closed stroke={look.walls} strokeWidth={px(20)} perfectDrawEnabled={false} />
        </Group>
      )}
    </Group>
  );
};
