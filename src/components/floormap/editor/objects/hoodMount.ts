/**
 * Where an extractor sits (Carl 14 dec: "köksfläkt är antingen en separat del på väggen, eller oftast dold i övre
 * köksskåp, måste kunna hantera båda"): one thing, two ways to sit, a row on the hood and not a second card.
 *
 * - On the wall: its own canopy, at the library's size.
 * - In the wall cabinet: a wall cabinet in line with its neighbours (same height, depth and underside as the row of
 *   wall cabinets beside it), with a thin fan strip under the doors. With no wall cabinet on the wall, a wall
 *   cabinet's own size.
 *
 * Sizes are read through objectSize; the choice lives in `metadata.hoodMount`.
 */
import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import type { HoodMount } from '../../objectLibrary/grammar/types';
import { getObjectDef } from './objectModel';
import { objectSize } from './objectSize';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;

/** An upper unit on the wall: where it starts and ends along it, and its height, depth and underside. */
export interface UpperUnit {
  wallId: string;
  /** Which face of the wall it hangs on (true: the + side). */
  plusSide: boolean;
  from: number;
  to: number;
  height: number;
  depth: number;
  bottom: number;
}

/** From this underside a unit hangs above the worktop. */
const UPPER_FROM_MM = 1000;
/** Up to this height it is a wall cabinet, not a tall unit's top. */
const UPPER_MAX_MM = 1200;

export const hoodMountOf = (shape: FloorMapShape): HoodMount => (shape.metadata?.hoodMount === 'cabinet' ? 'cabinet' : 'wall');

export const plusSideOf = (r: WallRel) => (r.perpendicularOffset ?? 0) >= 0;

/** The wall cabinets hanging on walls in `shapes` (not hoods, not tall units). */
export function wallCabinetsOf(shapes: FloorMapShape[], exceptId?: string): UpperUnit[] {
  const out: UpperUnit[] = [];
  for (const s of shapes) {
    const r = s.wallRelative;
    if (!r || s.id === exceptId || getObjectDef(s)?.grammar?.kind !== 'cabinet') continue;
    const size = objectSize(s);
    const bottom = size?.bottom ?? 0;
    const height = size?.height ?? 0;
    if (!size || bottom < UPPER_FROM_MM || height <= 0 || height > UPPER_MAX_MM) continue;
    out.push({ wallId: r.wallId, plusSide: plusSideOf(r), from: r.distanceFromWallStart, to: r.distanceFromWallStart + size.width, height, depth: size.depth ?? 0, bottom });
  }
  return out;
}

/** The row's wall cabinet nearest a span on the wall, or null when the wall has none on that face. */
export function nearestWallCabinet(wallId: string, plusSide: boolean, span: [number, number], uppers: UpperUnit[]): UpperUnit | null {
  const gap = (u: UpperUnit) => Math.max(0, u.from - span[1], span[0] - u.to);
  const mine = uppers.filter((u) => u.wallId === wallId && u.plusSide === plusSide);
  return mine.length ? mine.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : null;
}

/** Whether a wall cabinet hangs right beside the span (edge to edge, within `reachMM`): the row an extractor joins. */
export function hasWallCabinetBeside(wallId: string, plusSide: boolean, span: [number, number], uppers: UpperUnit[], reachMM = 50): boolean {
  const near = nearestWallCabinet(wallId, plusSide, span, uppers);
  return !!near && Math.max(0, near.from - span[1], span[0] - near.to) <= reachMM;
}

/** Height, depth and underside an extractor takes when it sits this way, beside the wall cabinets it would join. */
export function hoodSizeFor(mount: HoodMount, wallId: string, plusSide: boolean, span: [number, number], uppers: UpperUnit[]): { height: number; depth: number; bottom: number } {
  if (mount === 'wall') {
    const hood = getUnifiedObjectById('range_hood')!;
    return { height: hood.dimensions.height, depth: hood.dimensions.depth, bottom: hood.wallBehavior.defaultElevationMM };
  }
  const near = nearestWallCabinet(wallId, plusSide, span, uppers);
  if (near) return { height: near.height, depth: near.depth, bottom: near.bottom };
  const cab = getUnifiedObjectById('wall_cabinet')!;
  return { height: cab.dimensions.height, depth: cab.dimensions.depth, bottom: cab.wallBehavior.defaultElevationMM };
}

/** The extractor's size and metadata to sit `mount` way, from the plan as it is now; null when it is not on a wall. */
export function hoodMountUpdate(shape: FloorMapShape, mount: HoodMount, shapes: FloorMapShape[]): { size: { height: number; depth: number; bottom: number }; metadata: Record<string, unknown> } | null {
  const r = shape.wallRelative;
  const size = objectSize(shape);
  if (!r || !size) return null;
  const span: [number, number] = [r.distanceFromWallStart, r.distanceFromWallStart + size.width];
  return {
    size: hoodSizeFor(mount, r.wallId, plusSideOf(r), span, wallCabinetsOf(shapes, shape.id)),
    metadata: { ...shape.metadata, hoodMount: mount },
  };
}
