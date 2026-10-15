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

export type WallKind = 'wall' | 'glass' | 'railing';

export const RAILING_THICKNESS_MM = 40;
export const RAILING_HEIGHT_MM = 1100;
/** The bend where two railings meet, as Jossi draws the balconies. */
export const RAILING_CORNER_RADIUS_MM = 150;

type WallLike = Pick<FloorMapShape, 'material' | 'metadata'> | null | undefined;

export function wallKindOf(wall: WallLike): WallKind {
  const kind = wall?.metadata?.wallKind;
  if (kind === 'wall' || kind === 'glass' || kind === 'railing') return kind;
  return isGlassWall(wall) ? 'glass' : 'wall';
}

export const isRailing = (wall: WallLike): boolean => wallKindOf(wall) === 'railing';

/**
 * Switching sort. A railing takes its own size and remembers the wall's, so
 * switching back gives the wall its thickness and height again.
 */
export function wallKindUpdates(wall: FloorMapShape, kind: WallKind): Partial<FloorMapShape> {
  const from = wall.metadata?.railingFrom as { thicknessMM?: number; heightMM?: number } | undefined;
  const wasRailing = wallKindOf(wall) === 'railing';
  const restore = wasRailing && from ? { thicknessMM: from.thicknessMM, heightMM: from.heightMM } : {};
  const material = isGlassWall({ material: wall.material }) ? undefined : wall.material;
  if (kind === 'railing') {
    return {
      material,
      thicknessMM: RAILING_THICKNESS_MM,
      heightMM: RAILING_HEIGHT_MM,
      metadata: {
        ...wall.metadata,
        wallKind: 'railing',
        railingFrom: wasRailing ? from : { thicknessMM: wall.thicknessMM, heightMM: wall.heightMM },
      },
    };
  }
  return {
    ...restore,
    material: kind === 'glass' ? GLASS_MATERIAL : material,
    metadata: { ...wall.metadata, wallKind: kind === 'glass' ? 'glass' : undefined, railingFrom: undefined },
  };
}
