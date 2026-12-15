/**
 * What the drawing knows about a room beyond its polygon: the height of the
 * walls around it and the area of the doors and windows in them. Written to
 * the rooms row so the estimate stops guessing a 2 400 ceiling and stops
 * painting over the windows (BACKLOG takeoff-from-the-drawing, step 0).
 *
 * Pure: shapes in, numbers out. The sync decides what to write.
 */

import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { faceLengthInRoomMm, roomsBesideWall } from '../geometry/wallSides';
import { openingCeilingMM, openingHeights, openingPlacement, transomOf, wallFrame } from '../geometry/openingGeometry';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { mmToWorld, worldToMm } from '../core/units';
import { roomTypeOf } from '../../utils/roomType';
import { roomRules } from '../../utils/roomRules';

export interface RoomDrawnMetrics {
  /** The height most of the room's wall length has (mm), or null when no wall faces the room. */
  ceilingHeightMm: number | null;
  /** Doors, windows and passages in the room's walls (m²), counted once per room they open into. */
  openingsAreaSqm: number;
}

/** Height of the walls facing `room`, weighted by length; ties go to the lower one. */
/**
 * The walls the room's outline runs along, on either face: the ones its ceiling height is read from and
 * written to. A long wall shared with the next room counts for both (the kitchen's back wall that
 * continues along the living room), which roomsBesideWall alone would give to one room per face.
 */
export function wallsAroundRoom(room: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  return shapes.filter((wall) => {
    if (wall.type !== 'wall' || (room.planId && wall.planId && wall.planId !== room.planId)) return false;
    const beside = roomsBesideWall(wall, shapes, room.planId ?? null);
    if (beside.front?.id === room.id || beside.back?.id === room.id) return true;
    return Math.max(faceLengthInRoomMm(wall, 'front', room) ?? 0, faceLengthInRoomMm(wall, 'back', room) ?? 0) >= 100;
  });
}

function wallHeightOfRoom(room: FloorMapShape, shapes: FloorMapShape[], defaultHeightMm: number): number | null {
  const byHeight = new Map<number, number>();
  for (const wall of wallsAroundRoom(room, shapes)) {
    const frame = wallFrame(wall);
    if (!frame) continue;
    const h = wall.heightMM ?? defaultHeightMm;
    byHeight.set(h, (byHeight.get(h) ?? 0) + frame.length);
  }
  let best: number | null = null;
  let bestLength = -1;
  for (const [h, length] of byHeight) {
    if (length > bestLength || (length === bestLength && best !== null && h < best)) {
      best = h;
      bestLength = length;
    }
  }
  return best;
}

/** An opening belongs to the room if a point just beside it, on either side of its wall, lies in the room. */
function openingOpensInto(opening: FloorMapShape, wall: FloorMapShape, points: { x: number; y: number }[]): boolean {
  const placement = openingPlacement(opening, wall);
  const frame = wallFrame(wall);
  if (!placement || !frame) return false;
  const reach = frame.halfThickness + mmToWorld(100);
  return [1, -1].some((sign) =>
    pointInPolygon(
      { x: placement.center.x + frame.n.x * reach * sign, y: placement.center.y + frame.n.y * reach * sign },
      points
    )
  );
}

export function roomDrawnMetrics(
  room: FloorMapShape,
  shapes: FloorMapShape[],
  defaultHeightMm: number
): RoomDrawnMetrics {
  const points = (room.coordinates as PolygonCoordinates)?.points ?? [];
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  let openingsMm2 = 0;
  if (points.length >= 3) {
    for (const opening of shapes) {
      if (opening.type !== 'opening' || !opening.parentWallId || opening.openingKind === 'niche') continue;
      const wall = walls.get(opening.parentWallId);
      if (!wall || !openingOpensInto(opening, wall, points)) continue;
      const widthMm = (opening.metadata?.widthMM as number | undefined) ?? 900;
      openingsMm2 += widthMm * openingHeights(opening).heightMM;
      // An överljus is glass too, not wall to paint.
      const transom = transomOf(opening, openingCeilingMM(opening, wall));
      if (transom) openingsMm2 += widthMm * (transom.top - transom.bottom);
    }
  }
  return {
    // Outdoors has no ceiling: a balcony's walls are its railing, 1 100 mm, never a ceiling height in the room list.
    ceilingHeightMm: roomRules(roomTypeOf(room, shapes).type).area === 'outdoor' ? null : wallHeightOfRoom(room, shapes, defaultHeightMm),
    openingsAreaSqm: parseFloat((openingsMm2 / 1_000_000).toFixed(2)),
  };
}

/** Area of a room polygon in m² and its perimeter in mm. */
export function roomPolygonMetrics(points: { x: number; y: number }[]): { areaSqM: number; perimeterMm: number } {
  let area = 0;
  let perimeterWorld = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y - points[j].x * points[i].y;
    perimeterWorld += Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y);
  }
  const mmPerWorld = worldToMm(1);
  return {
    areaSqM: parseFloat(((Math.abs(area) / 2) * mmPerWorld * mmPerWorld / 1_000_000).toFixed(2)),
    perimeterMm: Math.round(perimeterWorld * mmPerWorld),
  };
}
