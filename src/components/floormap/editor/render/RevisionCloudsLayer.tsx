/**
 * Revision clouds on the plan (BACKLOG plan-versions-and-revision-clouds): a hairline scalloped
 * line around what changed since the chosen version, no fill, with the revision letter in a small
 * triangle at its corner, the way Jossi's sheets mark "rev A". What is gone is drawn dashed where
 * it stood. Only parts the current sheet shows get a cloud. Non-interactive.
 */

import { useMemo } from 'react';
import { Group, Line, Shape, Text } from 'react-konva';
import { useFloorMapStore } from '../../store';
import { mmToWorld } from '../core/units';
import { isHiddenOnPlan } from '../planLayers';
import { cloudScallops, goneOutlines, revisionClouds } from '../versions/revisionClouds';
import { useShownChanges } from '../versions/versionsStore';

const INK = '#111827';
const GONE = '#4b5563';

export function RevisionCloudsLayer({ zoom }: { zoom: number }) {
  const shown = useShownChanges();
  const hidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);

  const drawn = useMemo(() => {
    if (!shown) return null;
    const onSheet = shown.changes.filter((c) => {
      const s = c.after ?? c.before!;
      return !s.hidden && !isHiddenOnPlan(s, hidden ?? []);
    });
    const pad = Math.max(mmToWorld(150), 10 / zoom);
    return {
      clouds: revisionClouds(onSheet, shown.before, shown.after, pad),
      gone: goneOutlines(onSheet, shown.before),
    };
  }, [shown, hidden, zoom]);

  if (!shown || !drawn) return null;
  const px = (n: number) => n / zoom;
  const arc = px(12);
  const side = px(18);

  return (
    <Group listening={false} name="revision-clouds">
      {drawn.gone.map((pts, i) => (
        <Line
          key={`gone-${i}`}
          points={pts.flatMap((p) => [p.x, p.y])}
          closed={pts.length > 2}
          stroke={GONE}
          strokeWidth={px(1.2)}
          dash={[px(5), px(3)]}
          perfectDrawEnabled={false}
        />
      ))}
      {drawn.clouds.map((cloud) => {
        const scallops = cloudScallops(cloud.bounds, arc);
        // The triangle sits on the cloud's top right corner, half outside it.
        const tx = cloud.bounds.maxX;
        const ty = cloud.bounds.minY;
        const h = (side * Math.sqrt(3)) / 2;
        return (
          <Group key={cloud.ids.join(',')} name="revision-cloud">
            <Shape
              sceneFunc={(ctx, shape) => {
                ctx.beginPath();
                const [first] = scallops;
                if (!first) return;
                ctx.moveTo(first[0].x, first[0].y);
                for (const [, c, to] of scallops) ctx.quadraticCurveTo(c.x, c.y, to.x, to.y);
                ctx.closePath();
                ctx.strokeShape(shape);
              }}
              stroke={INK}
              strokeWidth={px(1.4)}
              perfectDrawEnabled={false}
            />
            <Line
              points={[tx - side / 2, ty + h / 3, tx + side / 2, ty + h / 3, tx, ty - (2 * h) / 3]}
              closed
              fill="#ffffff"
              stroke={INK}
              strokeWidth={px(1)}
              perfectDrawEnabled={false}
            />
            <Text
              x={tx - side / 2}
              y={ty - px(4)}
              width={side}
              align="center"
              text={shown.rev}
              fontSize={px(10)}
              fontStyle="bold"
              fill={INK}
              perfectDrawEnabled={false}
            />
          </Group>
        );
      })}
    </Group>
  );
}
