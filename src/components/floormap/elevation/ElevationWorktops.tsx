/**
 * Draws what a run of base units shares on the wall in view: the worktop over
 * it, and one plinth under it. Purely drawn — the cabinets stay the things you
 * select and drag. The plinth is drawn after the cabinets, over the seams of
 * their own plinth pieces.
 */

import { useMemo } from 'react';
import type { FloorMapShape } from '../types';
import { wallRelativeToElevation } from '../canvas/utils/wallCoordinates';
import { getUnifiedObjectById } from '../objectLibrary';
import { GrammarShape } from '../objectLibrary/grammar';
import type { Prim } from '../objectLibrary/grammar/types';
import { plinthPrims, worktopPrims, type WallUnit } from './worktops';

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

function useWallUnits({ objects, wall, wallX, wallY, wallHeightMM, scale }: Props): WallUnit[] {
  return useMemo(() => {
    const units: WallUnit[] = [];
    for (const o of objects) {
      const id = o.metadata?.isUnifiedObject ? (o.metadata.unifiedObjectId as string | undefined) : undefined;
      if (!o.wallRelative || !id) continue;
      const pos = wallRelativeToElevation(o.wallRelative, wall, wallHeightMM, 0, scale, wallX, wallY);
      if (!pos) continue;
      const plinth = o.metadata?.plinthMM;
      units.push({
        leftMM: (pos.x - wallX) / scale,
        widthMM: pos.width / scale,
        bottomMM: o.wallRelative.elevationBottom ?? 0,
        heightMM: pos.height / scale,
        spec: getUnifiedObjectById(id)?.grammar,
        plinthMM: typeof plinth === 'number' && plinth >= 0 ? plinth : undefined,
      });
    }
    return units;
  }, [objects, wall, wallX, wallY, wallHeightMM, scale]);
}

function WallPrims({ prims, wallX, wallY, wallLengthMM, wallHeightMM, scale, zoom, name }: Omit<Props, 'objects' | 'wall'> & { prims: Prim[]; name: string }) {
  if (!prims.length) return null;
  return (
    <GrammarShape
      name={name}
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

export function ElevationWorktops(props: Props) {
  const units = useWallUnits(props);
  const prims = useMemo(() => worktopPrims(units, props.wallHeightMM), [units, props.wallHeightMM]);
  return <WallPrims {...props} prims={prims} name="elevation-worktops" />;
}

export function ElevationPlinths(props: Props) {
  const units = useWallUnits(props);
  const prims = useMemo(() => plinthPrims(units, props.wallHeightMM), [units, props.wallHeightMM]);
  return <WallPrims {...props} prims={prims} name="elevation-plinths" />;
}
