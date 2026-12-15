/**
 * Derived-coordinate sync for wall-hosted openings.
 *
 * v2 openings carry no world geometry of their own (parentWallId +
 * positionOnWall + widthMM). The executor runs this after every edit that
 * touches walls or openings, writing the derived centerline segment into
 * `coordinates` — that is what the elevation view (and the legacy editor)
 * read, so both keep working without knowing about wall-hosting.
 */

import { FloorMapShape, LineCoordinates } from '../../types';
import { Patch, makeUpdatePatch } from '../core/patches';
import { goesToCeiling, openingCeilingMM, openingHeights, openingPlacement } from './openingGeometry';

const EPSILON = 0.01; // world units

/** Where an opening's line lies on its wall now, or null when it has no wall. */
export function openingLine(opening: FloorMapShape, shapes: FloorMapShape[]): LineCoordinates | null {
  const wall = shapes.find((s) => s.type === 'wall' && s.id === opening.parentWallId);
  const at = wall ? openingPlacement(opening, wall) : null;
  return at ? { x1: at.edgeStart.x, y1: at.edgeStart.y, x2: at.edgeEnd.x, y2: at.edgeEnd.y } : null;
}

export function buildOpeningSyncPatches(shapes: FloorMapShape[]): Patch[] {
  const wallById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  const patches: Patch[] = [];
  for (const shape of shapes) {
    if (shape.type !== 'opening' || !shape.parentWallId) continue;
    const wall = wallById.get(shape.parentWallId);
    if (!wall) continue;
    const placement = openingPlacement(shape, wall);
    if (!placement) continue;
    const { edgeStart, edgeEnd } = placement;
    // "Till taket" follows the wall: a higher, lower or sloping top takes the opening's top along. A wall lowered
    // to under 200 above the sill takes the sill down with it, so the window never stands up over the wall.
    const heightPatch = goesToCeiling(shape) ? ceilingFit(shape, openingCeilingMM(shape, wall)) : null;
    const c = shape.coordinates as LineCoordinates;
    if (
      c &&
      Math.abs(c.x1 - edgeStart.x) < EPSILON &&
      Math.abs(c.y1 - edgeStart.y) < EPSILON &&
      Math.abs(c.x2 - edgeEnd.x) < EPSILON &&
      Math.abs(c.y2 - edgeEnd.y) < EPSILON &&
      !heightPatch
    ) {
      continue;
    }
    patches.push(
      makeUpdatePatch(shape, {
        coordinates: { x1: edgeStart.x, y1: edgeStart.y, x2: edgeEnd.x, y2: edgeEnd.y },
        ...(heightPatch ?? {}),
      })
    );
  }
  return patches;
}

/** The metadata that makes a "Till taket" opening reach the ceiling, or null when it already does. */
function ceilingFit(shape: FloorMapShape, ceilingMM: number): { metadata: FloorMapShape['metadata'] } | null {
  const { sillMM } = openingHeights(shape);
  const sill = ceilingMM - sillMM >= 200 ? sillMM : Math.max(0, ceilingMM - 200);
  const heightMM = Math.round(ceilingMM - sill);
  const sillChanged = sill !== sillMM;
  if (heightMM === shape.metadata?.heightMM && !sillChanged) return null;
  return { metadata: { ...shape.metadata, heightMM, ...(sillChanged ? { sillHeightMM: Math.round(sill) } : {}) } };
}

const KIND_TO_LEGACY: Partial<Record<string, FloorMapShape['type']>> = {
  door: 'door_line',
  window: 'window_line',
  sliding: 'sliding_door_line',
  // A balcony door and a passage are holes to the floor like a door; the wall view names them by openingKind.
  balcony_door: 'door_line',
  passage: 'door_line',
  // A niche sits on a sill like a window; the wall view tells it apart by openingKind.
  niche: 'window_line',
};

/**
 * Present v2 openings as legacy line-typed shapes for consumers that predate
 * wall-hosting (the elevation view's door_line/window_line/sliding_door_line
 * filters). Passages are included: a wall view without them showed a whole wall where one walks through
 * (Gotlandsgatan's kitchen, Carl 14 dec).
 */
export function v2OpeningsAsLegacy(shapes: FloorMapShape[]): FloorMapShape[] {
  const wallById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  return shapes
    .filter((s) => s.type === 'opening' && s.openingKind && KIND_TO_LEGACY[s.openingKind])
    .map((s) => {
      // The line is read from where the opening sits on its wall, not from stored coordinates: an opening that was
      // never moved can have none (the demo's doors were missing from every wall view, provlistan 8 dec).
      const wall = s.parentWallId ? wallById.get(s.parentWallId) : undefined;
      const placement = wall ? openingPlacement(s, wall) : null;
      const coordinates = placement
        ? { x1: placement.edgeStart.x, y1: placement.edgeStart.y, x2: placement.edgeEnd.x, y2: placement.edgeEnd.y }
        : s.coordinates;
      return { ...s, coordinates, type: KIND_TO_LEGACY[s.openingKind!]! };
    });
}
