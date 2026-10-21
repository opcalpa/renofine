/**
 * Täcksidor in the wall view: a 19 mm board standing beside the free end of
 * a run, floor to the unit's top (under the worktop), drawn like the fronts.
 * Which ends get one is endPanels.ts's answer for the whole plan.
 */

import { useMemo } from 'react';
import type { FloorMapShape } from '../types';
import { wallRelativeToElevation } from '../canvas/utils/wallCoordinates';
import { objectPlacement } from '../editor/objects/objectModel';
import { GrammarShape } from '../objectLibrary/grammar';
import type { Prim } from '../objectLibrary/grammar/types';
import { END_PANEL_MM, unitAxes } from './endPanels';
import { planEndPanels } from './endPanelsOfPlan';

interface Props {
  /** The objects on this wall. */
  objects: FloorMapShape[];
  /** The whole plan: a neighbour on the next wall still closes an end. */
  shapes: FloorMapShape[];
  wall: FloorMapShape;
  wallX: number;
  wallY: number;
  wallLengthMM: number;
  wallHeightMM: number;
  scale: number;
  zoom: number;
}

export function ElevationEndPanels({ objects, shapes, wall, wallX, wallY, wallLengthMM, wallHeightMM, scale, zoom }: Props) {
  const prims = useMemo(() => {
    const panels = planEndPanels(shapes.filter((s) => !s.planId || !wall.planId || s.planId === wall.planId));
    if (!panels.length) return [];
    const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const along = { x: c.x2 - c.x1, y: c.y2 - c.y1 };
    const out: Prim[] = [];
    for (const p of panels) {
      const obj = objects.find((o) => o.id === p.id);
      if (!obj?.wallRelative) continue;
      const pos = wallRelativeToElevation(obj.wallRelative, wall, wallHeightMM, 0, scale, wallX, wallY);
      if (!pos) continue;
      // The unit's own right runs with the view's x when it faces the same way along the wall.
      const { u } = unitAxes(objectPlacement(obj).rotation);
      const sameWay = u.x * along.x + u.y * along.y >= 0;
      const onViewRight = (p.side === 'right') === sameWay;
      const left = (pos.x - wallX) / scale;
      const width = pos.width / scale;
      const top = (pos.y - wallY) / scale;
      const h = pos.height / scale;
      out.push({ t: 'rect', x: onViewRight ? left + width : left - END_PANEL_MM, y: top, w: END_PANEL_MM, h, line: 'outline', fill: 'tone' });
    }
    return out;
  }, [objects, shapes, wall, wallX, wallY, wallHeightMM, scale]);
  if (!prims.length) return null;
  return (
    <GrammarShape
      name="elevation-end-panels"
      prims={prims}
      x={wallX}
      y={wallY}
      unitsPerMm={scale}
      screenPxPerMm={scale * zoom}
      w={wallLengthMM}
      h={wallHeightMM}
    />
  );
}
