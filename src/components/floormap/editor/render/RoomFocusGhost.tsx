/**
 * Visa bara rummet: the rest of the home as a hairline round each hidden wall, and round the stretch of a shown wall
 * past the room's ends, so one sees where the room lies without anything else in the way. Decorative: it takes no
 * clicks.
 */
import { useMemo, type ReactNode } from 'react';
import { Group, Line } from 'react-konva';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../state/uiStore';
import { useStageShapes } from '../phaseState';
import { focusClipPolygons, hiddenWalls } from '../roomFocus';
import { wallFrame } from '../geometry/openingGeometry';

const GHOST_INK = '#B9B4AA';

export function RoomFocusGhost({ zoom }: { zoom: number }) {
  const focus = useEditorUiStore((s) => s.roomFocus);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const shapes = useStageShapes(useFloorMapStore((s) => s.shapes));
  if (!focus) return null;
  return (
    <>
      {hiddenWalls(shapes, focus, planId).map((wall) => {
        const f = wallFrame(wall);
        if (!f) return null;
        const h = f.halfThickness;
        const points = [
          f.a.x + f.n.x * h, f.a.y + f.n.y * h,
          f.b.x + f.n.x * h, f.b.y + f.n.y * h,
          f.b.x - f.n.x * h, f.b.y - f.n.y * h,
          f.a.x - f.n.x * h, f.a.y - f.n.y * h,
        ];
        return <Line key={wall.id} points={points} closed stroke={GHOST_INK} strokeWidth={1 / zoom} listening={false} perfectDrawEnabled={false} />;
      })}
    </>
  );
}

/** The plan's walls and openings, drawn only to the room's ends while a room is shown alone. */
export function RoomFocusClip({ children }: { children: ReactNode }) {
  const focus = useEditorUiStore((s) => s.roomFocus);
  const shapes = useStageShapes(useFloorMapStore((s) => s.shapes));
  const polys = useMemo(() => focusClipPolygons(shapes, focus), [shapes, focus]);
  if (!polys) return <>{children}</>;
  return (
    <Group
      clipFunc={(ctx) => {
        ctx.beginPath();
        for (const poly of polys) {
          poly.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
        }
      }}
    >
      {children}
    </Group>
  );
}
