/**
 * What a wall is: a wall, a glass wall or a railing (BACKLOG
 * balcony-railing-and-rounded-corners). One explicit field, `metadata.wallKind`,
 * written when Väggdetaljer picks it; a wall without one is glass when its
 * material says so (the older way), else a wall.
 *
 * A railing stands exactly where a wall would, so a balcony keeps a closed
 * edge and the room reconciler still finds its corners. But it is no wall:
 * 1 100 high, 40 thick, two hairlines on the plan, no surfaces, no openings,
 * counted in running metres instead of wall area. Where two railings meet the
 * corner is drawn round.
 */

import type { FloorMapShape } from '../types';
import { GLASS_MATERIAL, isGlassWall } from './wallGlass';

export type WallKind = 'wall' | 'glass' | 'railing' | 'boundary' | 'partition';

export const RAILING_THICKNESS_MM = 40;
export const RAILING_HEIGHT_MM = 1100;
/** The bend where two railings meet, as Jossi draws the balconies. */
export const RAILING_CORNER_RADIUS_MM = 150;

/**
 * A room boundary (room-boundaries-and-free-rooms): where two rooms meet with
 * no wall between them (the kitchen end of a living room, a passage without a
 * frame). It closes the loop so both rooms follow the walls, and is nothing
 * else: no thickness to speak of, no height, no surface, nothing in 3D.
 */
export const BOUNDARY_THICKNESS_MM = 1;

type WallLike = Pick<FloorMapShape, 'material' | 'metadata'> | null | undefined;

export function wallKindOf(wall: WallLike): WallKind {
  const kind = wall?.metadata?.wallKind;
  if (kind === 'wall' || kind === 'glass' || kind === 'railing' || kind === 'boundary' || kind === 'partition') return kind;
  return isGlassWall(wall) ? 'glass' : 'wall';
}

export const isRailing = (wall: WallLike): boolean => wallKindOf(wall) === 'railing';
export const isBoundary = (wall: WallLike): boolean => wallKindOf(wall) === 'boundary';
/**
 * A shower wall or a half wall (room-boundaries-and-free-rooms beslut 2c): a wall in every way, height, 3D,
 * surfaces, but it closes no room. The room it stands in stays one.
 */
export const isPartition = (wall: WallLike): boolean => wallKindOf(wall) === 'partition';
/** Railings and boundaries: no wall to take a door or a window. */
export const takesNoOpenings = (wall: WallLike): boolean => isRailing(wall) || isBoundary(wall);

/** Sorts with a size of their own; switching back gives the wall its own size again. */
const OWN_SIZE: Partial<Record<WallKind, { thicknessMM: number; heightMM?: number }>> = {
  railing: { thicknessMM: RAILING_THICKNESS_MM, heightMM: RAILING_HEIGHT_MM },
  boundary: { thicknessMM: BOUNDARY_THICKNESS_MM },
};

/**
 * Switching sort. A railing or a boundary takes its own size and remembers
 * the wall's (`railingFrom`), so switching back gives the wall its thickness
 * and height again.
 */
export function wallKindUpdates(wall: FloorMapShape, kind: WallKind): Partial<FloorMapShape> {
  const from = wall.metadata?.railingFrom as { thicknessMM?: number; heightMM?: number; wallTop?: FloorMapShape['wallTop'] } | undefined;
  const sized = !!OWN_SIZE[wallKindOf(wall)];
  const restore = sized && from ? { thicknessMM: from.thicknessMM, heightMM: from.heightMM, wallTop: from.wallTop } : {};
  const material = isGlassWall({ material: wall.material }) ? undefined : wall.material;
  const own = OWN_SIZE[kind];
  if (own) {
    return {
      material,
      thicknessMM: own.thicknessMM,
      // A railing has its own height, straight: the wall's sloping top waits in railingFrom until it is a wall again.
      ...(own.heightMM ? { heightMM: own.heightMM, wallTop: undefined } : sized && from?.heightMM ? { heightMM: from.heightMM, wallTop: from.wallTop } : {}),
      metadata: {
        ...wall.metadata,
        wallKind: kind,
        railingFrom: sized ? from : { thicknessMM: wall.thicknessMM, heightMM: wall.heightMM, wallTop: wall.wallTop },
      },
    };
  }
  return {
    ...restore,
    material: kind === 'glass' ? GLASS_MATERIAL : material,
    metadata: { ...wall.metadata, wallKind: kind === 'glass' || kind === 'partition' ? kind : undefined, railingFrom: undefined },
  };
}
