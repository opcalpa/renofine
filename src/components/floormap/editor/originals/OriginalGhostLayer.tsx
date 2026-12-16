/**
 * The original of a selected wall or opening in a copy, drawn where it would stand in the copy: a dashed hairline, no
 * fill, with its measure ("I originalet 900 × 2 100 mm"). Shown only while the part is selected and differs from its
 * original, so the sheet stays clean. Non-interactive.
 */
import { Group, Label, Line, Tag, Text } from 'react-konva';
import { useTranslation } from 'react-i18next';
import type { Point } from '../geometry/openingGeometry';
import { useOriginalGhosts } from './useOriginals';
import { useEarlierPreview } from '../earlier/earlierPreview';
import { originalLabel } from './originalLabel';

const INK = '#4b5563';

const flat = (pts: Point[]) => pts.flatMap((p) => [p.x, p.y]);
const centre = (pts: Point[]): Point => ({
  x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
  y: pts.reduce((a, p) => a + p.y, 0) / pts.length,
});

export function OriginalGhostLayer({ zoom }: { zoom: number }) {
  const { t } = useTranslation();
  const originals = useOriginalGhosts();
  const earlier = useEarlierPreview((s) => s.ghosts);
  const ghosts = earlier.length ? earlier : originals;
  if (!ghosts.length) return null;
  const px = (n: number) => n / zoom;
  return (
    <Group listening={false} name="original-ghosts">
      {ghosts.map((g) => {
        const at = centre(g.outline);
        return (
          <Group key={g.id} name="original-ghost">
            <Line points={flat(g.outline)} closed stroke={INK} strokeWidth={px(1.2)} dash={[px(6), px(4)]} perfectDrawEnabled={false} />
            {g.openings.map((o, i) => (
              <Line key={i} points={flat(o.outline)} closed stroke={INK} strokeWidth={px(1)} dash={[px(2), px(3)]} perfectDrawEnabled={false} />
            ))}
            <Label x={at.x} y={at.y - px(18)}>
              <Tag fill="#ffffff" opacity={0.92} pointerDirection="down" pointerWidth={px(6)} pointerHeight={px(4)} cornerRadius={px(2)} />
              <Text text={originalLabel(t, g)} fontSize={px(11)} padding={px(3)} fill={INK} perfectDrawEnabled={false} />
            </Label>
          </Group>
        );
      })}
    </Group>
  );
}
