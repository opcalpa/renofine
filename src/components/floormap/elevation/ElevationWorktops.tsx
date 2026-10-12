/**
 * Draws the worktop over each run of base units on the wall in view. Purely
 * drawn — the cabinets under it stay the things you select and drag.
 */

import { useMemo } from 'react';
import type { FloorMapShape } from '../types';
import { wallRelativeToElevation } from '../canvas/utils/wallCoordinates';
import { getUnifiedObjectById } from '../objectLibrary';
import { GrammarShape } from '../objectLibrary/grammar';
import { worktopPrims, type WallUnit } from './worktops';

interface Props {
  objects: FloorMapShape[];
  wall: FloorMapShape;
  wallX: number;
  wallY: number;
  wallLengthMM: number;
  wallHeightMM: number;
  /** px per mm on the wall view. */
  scale: number;
  zoom: number;
}

export function ElevationWorktops({ objects, wall, wallX, wallY, wallLengthMM, wallHeightMM, scale, zoom }: Props) {
  const prims = useMemo(() => {
    const units: WallUnit[] = [];
    for (const o of objects) {
      const id = o.metadata?.isUnifiedObject ? (o.metadata.unifiedObjectId as string | undefined) : undefined;
      if (!o.wallRelative || !id) continue;
      const pos = wallRelativeToElevation(o.wallRelative, wall, wallHeightMM, 0, scale, wallX, wallY);
      if (!pos) continue;
      units.push({
        leftMM: (pos.x - wallX) / scale,
        widthMM: pos.width / scale,
        bottomMM: o.wallRelative.elevationBottom ?? 0,
        heightMM: pos.height / scale,
        spec: getUnifiedObjectById(id)?.grammar,
      });
    }
    return worktopPrims(units, wallHeightMM);
  }, [objects, wall, wallX, wallY, wallHeightMM, scale]);

  if (!prims.length) return null;
  return (
    <GrammarShape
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
