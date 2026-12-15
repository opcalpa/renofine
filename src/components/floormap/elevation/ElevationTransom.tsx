/**
 * Överljuset over a door in the wall view (Carl 15 dec): the door's frame goes on up to the ceiling, and a pane of
 * glass fills it, with the glass mark the wall view uses for glass. The door's own top is the post between door and
 * glass. Hairlines, as a window.
 */

import { Group, Rect } from 'react-konva';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { GlassFace } from './GlassFace';

/** The frame round the glass, mm: the door frame's width. */
const FRAME_MM = 50;

export function ElevationTransom({ x, top, bottom, width, scale, zoom }: { x: number; top: number; bottom: number; width: number; scale: number; zoom: number }) {
  const height = bottom - top;
  if (height <= 0 || width <= 0) return null;
  const f = Math.min(FRAME_MM * scale, height / 3, width / 6);
  return (
    <Group listening={false} name="elevation-transom">
      <Rect x={x} y={top} width={width} height={height} fill={OBJECT_STYLE.paper} stroke={OBJECT_STYLE.ink} strokeWidth={1.15 / zoom} />
      <Rect x={x + f} y={top + f} width={width - 2 * f} height={height - 2 * f} stroke={OBJECT_STYLE.ink} strokeWidth={OBJECT_STYLE.linePx.hair / zoom} />
      <GlassFace x={x + f} y={top + f} width={width - 2 * f} height={height - 2 * f} zoom={zoom} />
    </Group>
  );
}
