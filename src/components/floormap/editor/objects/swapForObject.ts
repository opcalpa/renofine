/**
 * "Byt mot…" (BACKLOG planner-polish-after-import-2026-10-19 punkt 3): an
 * import guessed a window where the wall has a mirror, so the opening becomes
 * the library object in the same place, as wide as the opening was, on the
 * room's side of the wall. One undo step.
 */

import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { useFloorMapStore } from '../../store';
import { execute } from '../core/commands';
import { transaction } from '../core/executor';
import { mmToWorld } from '../core/units';
import { openingPlacement } from '../geometry/openingGeometry';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { trySnapObjectToWall } from './objectModel';
import { objectSizeUpdates } from './objectSize';

/** What an opening may become besides another kind of opening: things that hang where a window was. */
export const OPENING_SWAP_OBJECTS = ['plumbing_mirror', 'plumbing_mirror_lit'];

export function swapOpeningForObject(openingId: string, definitionId: string): FloorMapShape | null {
  const store = useFloorMapStore.getState();
  const opening = store.shapes.find((s) => s.id === openingId);
  const wall = opening?.parentWallId ? store.shapes.find((s) => s.id === opening.parentWallId) : undefined;
  const def = getUnifiedObjectById(definitionId);
  const placement = opening && wall ? openingPlacement(opening, wall) : null;
  if (!opening || !wall || !def || !placement) return null;
  const { center, frame } = placement;
  const widthMM = (opening.metadata?.widthMM as number) ?? def.dimensions.width;
  // The room's side of the wall; a wall with rooms on both sides takes the side the door opened into.
  const reach = frame.halfThickness + mmToWorld(def.dimensions.depth / 2);
  const rooms = store.shapes.filter((s) => s.type === 'room' && (s.planId === store.currentPlanId || !s.planId));
  const inRoom = (side: 1 | -1) => {
    const p = { x: center.x + frame.n.x * reach * side, y: center.y + frame.n.y * reach * side };
    return rooms.some((r) => pointInPolygon(p, (r.coordinates as { points?: { x: number; y: number }[] }).points ?? []));
  };
  const side: 1 | -1 = inRoom(1) && !inRoom(-1) ? 1 : inRoom(-1) && !inRoom(1) ? -1 : opening.metadata?.swingSide === 'right' ? -1 : 1;
  const probe = { x: center.x + frame.n.x * reach * side, y: center.y + frame.n.y * reach * side };
  const snapped = trySnapObjectToWall(def, probe, store.shapes, store.currentPlanId, reach * 2);
  if (!snapped || snapped.wallRelative.wallId !== wall.id) return null;
  return transaction('Byt mot objekt', () => {
    execute('shape.delete', { ids: [opening.id] });
    const placed = execute('object.place', { definitionId, center: snapped.center, rotation: snapped.rotation, wallRelative: snapped.wallRelative });
    if (!placed) return null;
    // As wide as the opening was, around the same middle.
    const updates = objectSizeUpdates(placed, { width: widthMM }, useFloorMapStore.getState().shapes, { along: 'middle' });
    if (updates) execute('shape.update', { id: placed.id, updates });
    return placed;
  });
}
