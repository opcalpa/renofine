/**
 * Täcksidor in 3D: the 19 mm board beside the free end of a run, the unit's
 * height and depth, in the fronts' tone with the architect's ink on its edges.
 * Which ends get one is the same answer the wall view draws (endPanels.ts).
 */

import { useMemo } from 'react';
import { Edges } from '@react-three/drei';
import { useFloorMapStore } from '../../store';
import type { SceneObject } from '../utils/sceneObjects';
import { OBJECT_STYLE } from '../../objectLibrary/grammar/objectStyle';
import { END_PANEL_MM, unitAxes } from '../../elevation/endPanels';
import { planEndPanels } from '../../elevation/endPanelsOfPlan';

export function EndPanelMeshes({ objects, planId }: { objects: SceneObject[]; planId: string | null }) {
  const shapes = useFloorMapStore((s) => s.shapes);
  const panels = useMemo(
    () => planEndPanels(shapes.filter((s) => !planId || !s.planId || s.planId === planId)),
    [shapes, planId],
  );
  return (
    <>
      {panels.map((p) => {
        const o = objects.find((x) => x.id === p.id);
        if (!o) return null;
        const { u } = unitAxes(o.rotationDeg);
        const off = (p.side === 'right' ? 1 : -1) * (o.width / 2 + END_PANEL_MM / 2);
        return (
          <mesh
            key={`${p.id}:${p.side}`}
            position={[o.centerX + u.x * off, o.bottom + o.height / 2, o.centerY + u.y * off]}
            rotation={[0, (-o.rotationDeg * Math.PI) / 180, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[END_PANEL_MM, o.height, o.depth]} />
            <meshStandardMaterial color={o.color ?? OBJECT_STYLE.tone} roughness={0.7} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
            <Edges threshold={20} color={OBJECT_STYLE.ink} />
          </mesh>
        );
      })}
    </>
  );
}
