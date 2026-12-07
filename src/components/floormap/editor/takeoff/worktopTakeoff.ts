/**
 * Mängder for the kitchen (user test C-F19): the worktop in running metres
 * and pieces, the splashback in metres and the plinth under the cabinets —
 * what a builder orders, read off the same worktops the plan, the wall view
 * and Bänkskivedetaljer draw (`sceneWorktops`), so the numbers never differ.
 *
 * Pure: the room and the plan in, millimetres out.
 */

import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { resolveSceneObject } from '../../3d/utils/sceneObjects';
import { sceneWorktops, worktopCutList, type SceneWorktop } from '../../3d/utils/sceneWorktops';
import { hasPlinthChoice } from '../../elevation/plinthRow';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { objectPlacement } from '../objects/objectModel';
import { objectSize } from '../objects/objectSize';
import { hasUnderLight } from '../objects/underLight';
import { mmToWorld } from '../core/units';

export interface WorktopTakeoff {
  /** Running metres of top, mm: what worktops are priced in. */
  worktopMm: number;
  /** Pieces to cut: one per straight run, two for an L, one slab for an island. */
  pieces: number;
  /** Splashback along the pieces that stand against a wall, mm (0 when none is chosen). */
  splashbackMm: number;
  splashbackHeightMm: number;
  /** Plinth along the fronts of the cabinets standing on one, mm. */
  plinthMm: number;
  /** Light under the wall cabinets that have it, along their width, mm. */
  underLightMm: number;
}

/** The room's worktops, splashback and plinth; null when no base unit stands in it. */
export function worktopTakeoff(room: FloorMapShape, shapes: FloorMapShape[]): WorktopTakeoff | null {
  const points = (room.coordinates as PolygonCoordinates)?.points ?? [];
  if (points.length < 3) return null;
  const onPlan = (s: FloorMapShape) => !room.planId || !s.planId || s.planId === room.planId;
  const inRoom = shapes.filter((s) => onPlan(s) && !!s.metadata?.isUnifiedObject && pointInPolygon(objectPlacement(s).center, points));
  if (!inRoom.length) return null;
  const ppm = mmToWorld(1);
  const resolved = inRoom.map((o) => resolveSceneObject(o, ppm, shapes)).filter((o): o is NonNullable<typeof o> => !!o);
  const worktops = sceneWorktops(resolved);

  // One cut list per worktop (the pieces of an L share their splashback height).
  const groups = new Map<string, SceneWorktop[]>();
  for (const w of worktops) {
    const key = [...w.groupIds].sort().join('|');
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  let worktopMm = 0;
  let pieces = 0;
  let splashbackMm = 0;
  let splashbackHeightMm = 0;
  for (const list of groups.values()) {
    const cut = worktopCutList(list);
    worktopMm += cut.totalLengthMM;
    pieces += cut.pieces.length;
    for (const b of cut.splashbacks) {
      splashbackMm += b.lengthMM;
      splashbackHeightMm = Math.max(splashbackHeightMm, b.heightMM);
    }
  }

  // Along the fronts: a unit on the floor whose plinth can be chosen (a base unit, a tall unit).
  const plinthMm = inRoom.reduce((n, s) => {
    const size = objectSize(s);
    return size && (size.bottom ?? 0) < 1 && hasPlinthChoice(s) ? n + size.width : n;
  }, 0);

  const underLightMm = inRoom.reduce((n, s) => (hasUnderLight(s) ? n + (objectSize(s)?.width ?? 0) : n), 0);

  if (worktopMm <= 0 && plinthMm <= 0 && underLightMm <= 0) return null;
  return {
    worktopMm: Math.round(worktopMm),
    pieces,
    splashbackMm: Math.round(splashbackMm),
    splashbackHeightMm,
    plinthMm: Math.round(plinthMm),
    underLightMm: Math.round(underLightMm),
  };
}
