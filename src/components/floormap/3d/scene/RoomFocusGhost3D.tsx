/**
 * Visa bara rummet in 3D: the walls of the rest of the home as faint lines where their feet stand, as the möbel
 * view draws the walls round a möbel. They take no clicks.
 */
import { useMemo } from 'react';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { useStageShapes } from '../../editor/phaseState';
import { hiddenWalls } from '../../editor/roomFocus';
import { convertShapeToMm } from '../hooks/useSceneSync';
import { WallFootLine } from './WallFootLine';

const GHOST_INK = '#B9B4AA';

export function RoomFocusGhost3D({ planId }: { planId: string | null }) {
  const focus = useEditorUiStore((s) => s.roomFocus);
  const ppm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm || 0.1);
  const shapes = useStageShapes(useFloorMapStore((s) => s.shapes));
  const walls = useMemo(
    () => hiddenWalls(shapes, focus, planId).map((w) => convertShapeToMm(w, ppm)),
    [shapes, focus, planId, ppm],
  );
  return (
    <>
      {walls.map((wall) => (
        <WallFootLine key={wall.id} wall={wall} color={GHOST_INK} />
      ))}
    </>
  );
}
