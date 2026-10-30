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
 *
 * Which room counts where is the room type's rule (`roomRules`): a balcony is
 * outdoor area, a storeroom sharing no wall with the home's rooms is biarea, and a garage,
 * boiler room or attic is biarea by its name (`isSecondaryAreaName`).
 *
 * Rooms lying on top of each other (`roomOverlaps`) are floor laid once: the
 * part they share is counted once, and `overlapM2` says how much that was.
 */

import type { FloorMapShape, LineCoordinates } from '../types';
import { getWallGraph } from '../editor/geometry/wallGraph';
import { roomsBesideWall } from '../editor/geometry/wallSides';
import { worldToMm } from '../editor/core/units';
import { isSecondaryAreaName, roomTypeOf } from './roomType';
import { roomRules, type AreaKind } from './roomRules';
import { overlapExcessM2 } from './roomOverlaps';

export interface PlanAreas {
  floorM2: number;
  boaM2: number;
  interiorWallsM2: number;
  rooms: number;
  /** Balconies and terraces: measured, never part of the two above. */
  outdoorM2: number;
  outdoorRooms: number;
  /** Storerooms outside the home (SS 21054 biarea): in the floor area, not in the boarea. */
  biaM2: number;
  biaRooms: number;
  /** Floor two rooms both cover: taken off the floor area once, so it is not counted twice. */
  overlapM2: number;
  /**
   * The floor per drawing it came from, when the plan's rooms come from more than one (an import laid
   * beside rooms already drawn): the legend says each, so the import's own area can be checked. Empty otherwise.
   */
  floorBySource: FloorSource[];
}

export interface FloorSource {
  /** The import's id; null for the rooms drawn by hand. */
  importId: string | null;
  /** The file's name, when the import kept it. */
  name: string | null;
  floorM2: number;
}

/** The indoor rooms' floor grouped by the import they came from; [] when they all share one source. */
function floorSources(rooms: FloorMapShape[]): FloorSource[] {
  const bySource = new Map<string | null, FloorSource>();
  for (const r of rooms) {
    const id = typeof r.metadata?.importId === 'string' ? r.metadata.importId : null;
    const src = bySource.get(id) ?? { importId: id, name: null, floorM2: 0 };
    if (!src.name && typeof r.metadata?.importName === 'string') src.name = r.metadata.importName;
    src.floorM2 += r.area ?? 0;
    bySource.set(id, src);
  }
  if (bySource.size < 2) return [];
  // Hand-drawn first, then the imports in the order they came.
  return [...bySource.values()].sort((a, b) => (a.importId === null ? -1 : b.importId === null ? 1 : a.importId.localeCompare(b.importId)));
}

export function planAreas(shapes: FloorMapShape[], planId: string | null): PlanAreas {
  const onPlan = (s: FloorMapShape) => !planId || !s.planId || s.planId === planId;
  const drawn = shapes.filter((s) => s.type === 'room' && onPlan(s) && !s.metadata?.detached && (s.area ?? 0) > 0);
  const kindOf = areaKinds(drawn, shapes, planId, onPlan);
  const outdoor = drawn.filter((r) => kindOf.get(r.id) === 'outdoor');
  const rooms = drawn.filter((r) => kindOf.get(r.id) !== 'outdoor');
  const bia = rooms.filter((r) => kindOf.get(r.id) === 'bia');
  const boaRooms = rooms.filter((r) => kindOf.get(r.id) === 'boa');
  const sumArea = (list: FloorMapShape[]) => list.reduce((sum, r) => sum + (r.area ?? 0), 0);
  const overlapM2 = overlapExcessM2(rooms);
  const floorM2 = Math.max(0, sumArea(rooms) - overlapM2);

  const graph = getWallGraph(shapes, planId);
  const halfOf = new Map(
    shapes.filter((s) => s.type === 'wall').map((w) => [w.id, (w.thicknessMM ?? 100) / 2])
  );
  let interiorMm2 = 0;
  for (const wall of shapes) {
    if (wall.type !== 'wall' || !onPlan(wall)) continue;
    const beside = roomsBesideWall(wall, boaRooms, planId);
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
  const biaM2 = sumArea(bia);
  return {
    floorM2,
    boaM2: floorM2 - biaM2 + interiorWallsM2,
    interiorWallsM2,
    rooms: rooms.length,
    outdoorM2: sumArea(outdoor),
    outdoorRooms: outdoor.length,
    biaM2,
    biaRooms: bia.length,
    overlapM2,
    floorBySource: floorSources(rooms),
  };
}

/** Each room's area kind from its type; a storeroom with no wall shared with an indoor room is outside the home. */
function areaKinds(
  drawn: FloorMapShape[],
  shapes: FloorMapShape[],
  planId: string | null,
  onPlan: (s: FloorMapShape) => boolean
): Map<string, AreaKind> {
  const rules = new Map(drawn.map((r) => [r.id, roomRules(roomTypeOf(r, shapes).type)]));
  const kinds = new Map(drawn.map((r) => [r.id, rules.get(r.id)!.area]));
  for (const r of drawn) if (kinds.get(r.id) === 'boa' && isSecondaryAreaName(r.name)) kinds.set(r.id, 'bia');
  const maybeBia = drawn.filter((r) => rules.get(r.id)!.biaWhenDetached && kinds.get(r.id) !== 'bia');
  if (maybeBia.length === 0) return kinds;
  const indoor = drawn.filter((r) => kinds.get(r.id) !== 'outdoor');
  const attached = new Set<string>();
  for (const wall of shapes) {
    if (wall.type !== 'wall' || !onPlan(wall)) continue;
    const { front, back } = roomsBesideWall(wall, indoor, planId);
    if (!front || !back || front.id === back.id) continue;
    attached.add(front.id);
    attached.add(back.id);
  }
  for (const r of maybeBia) if (!attached.has(r.id)) kinds.set(r.id, 'bia');
  return kinds;
}
