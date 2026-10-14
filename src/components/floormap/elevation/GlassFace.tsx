/**
 * A glass wall seen head-on in the wall view: a pale pane with the
 * architect's glass mark (two short parallel diagonals) in its upper left and
 * lower right. Hairlines, no fill colour of its own beyond the tint.
 */

import { Group, Line, Rect } from 'react-konva';
import { OBJECT_STYLE } from '../objectLibrary/grammar/objectStyle';
import { GLASS_TINT } from '../utils/wallGlass';

export function GlassFace({ x, y, width, height, zoom }: { x: number; y: number; width: number; height: number; zoom: number }) {
  const mark = Math.min(width, height) * 0.12;
  const gap = mark * 0.35;
  const diagonals = (cx: number, cy: number) =>
    [-gap / 2, gap / 2].map((d) => [cx - mark / 2 + d, cy + mark / 2, cx + mark / 2 + d, cy - mark / 2]);
  const marks = [...diagonals(x + width * 0.25, y + height * 0.25), ...diagonals(x + width * 0.75, y + height * 0.72)];
  return (
    <Group listening={false} name="elevation-glass">
      <Rect x={x} y={y} width={width} height={height} fill={GLASS_TINT} />
      {marks.map((points, i) => (
        <Line key={i} points={points} stroke={OBJECT_STYLE.ink} strokeWidth={OBJECT_STYLE.linePx.hair / zoom} perfectDrawEnabled={false} />
      ))}
    </Group>
  );
}
