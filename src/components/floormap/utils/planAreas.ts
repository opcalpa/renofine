/**
 * The two areas a home is quoted in, from the plan as drawn:
 *
 * - Golvyta: the rooms, each measured to its walls' inner faces. What the
 *   floor layer buys.
 * - Boarea (BOA, estimated per SS 21054): inside the outer walls, interior
 *   walls INCLUDED. What the estate agent and the tax return use. Always the
 *   larger; the difference is the interior walls' footprint.
 *
 * An interior wall is one with a room on both sides. It counts between the
 * faces of the walls it meets, so a corner is not counted twice. Headroom
 * below 1.90 m is secondary area under the standard; the plan does not know
 * ceiling heights per spot, hence "estimated".
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { getWallGraph } from '../editor/geometry/wallGraph';
import { roomsBesideWall } from '../editor/geometry/wallSides';
import { worldToMm } from '../editor/core/units';
import { isOutdoorRoom } from './outdoorRoom';

export interface PlanAreas {
  floorM2: number;
  boaM2: number;
  interiorWallsM2: number;
  rooms: number;
  /** Balconies and terraces: measured, never part of the two above. */
  outdoorM2: number;
  outdoorRooms: number;
}

export function planAreas(shapes: FloorMapShape[], planId: string | null): PlanAreas {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const drawn = shapes.filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && (s.area ?? 0) > 0);
  const outdoor = drawn.filter(isOutdoorRoom);
  const rooms = drawn.filter((r) => !outdoor.includes(r));
  const sumArea = (list: FloorMapShape[]) => list.reduce((sum, r) => sum + (r.area ?? 0), 0);
  const floorM2 = sumArea(rooms);

  const graph = getWallGraph(shapes, planId);
  const halfOf = new Map(
    shapes.filter((s) => s.type === 'wall').map((w) => [w.id, (w.thicknessMM ?? 100) / 2])
  );
  let interiorMm2 = 0;
  for (const wall of shapes) {
    if (wall.type !== 'wall' || !onPlan(wall)) continue;
    const beside = roomsBesideWall(wall, rooms, planId);
    if (!beside.front || !beside.back || beside.front.id === beside.back.id) continue;
    const c = wall.coordinates as LineCoordinates;
    const lengthMm = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
    // The part inside the walls it meets is already theirs.
    const overlapAt = (end: 'start' | 'end') =>
      Math.max(
        0,
        ...(graph.junctionByWallEnd.get(`${wall.id}:${end}`)?.ends ?? [])
          .filter((e) => e.wallId !== wall.id)
          .map((e) => halfOf.get(e.wallId) ?? 0)
      );
    const clear = Math.max(0, lengthMm - overlapAt('start') - overlapAt('end'));
    interiorMm2 += clear * (wall.thicknessMM ?? 100);
  }
  const interiorWallsM2 = interiorMm2 / 1e6;
  return { floorM2, boaM2: floorM2 + interiorWallsM2, interiorWallsM2, rooms: rooms.length, outdoorM2: sumArea(outdoor), outdoorRooms: outdoor.length };
}
