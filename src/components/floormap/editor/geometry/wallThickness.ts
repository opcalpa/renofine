/**
 * A wall that changes thickness keeps its room's side still (BACKLOG
 * planner-polish-after-import-2026-10-19 punkt 8, beslut 19 okt): with a room
 * on one side only (an outer wall, a wall against undrawn space) the centre
 * line moves away from the room by half the change, so the step shows on the
 * outside as the architect draws it. A room on both sides, or none: the centre
 * line stays.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { pointInPolygon } from './pointInPolygon';

/** How far past the wall's face the probe looks for a room, mm. */
const PROBE_MM = 60;

export function thicknessShift(wall: FloorMapShape, shapes: FloorMapShape[], thicknessMM: number): { dx: number; dy: number } | null {
  const c = wall.coordinates as LineCoordinates;
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  const before = wall.thicknessMM ?? 100;
  if (!L || thicknessMM === before) return null;
  const n = { x: -(c.y2 - c.y1) / L, y: (c.x2 - c.x1) / L };
  const rooms = shapes.filter((s) => s.type === 'room' && (!wall.planId || !s.planId || s.planId === wall.planId));
  const reach = mmToWorld(before / 2 + PROBE_MM);
  // Probe at a quarter, the middle and three quarters: a room may cover only part of a long wall.
  const roomOn = (side: 1 | -1) =>
    [0.25, 0.5, 0.75].some((t) => {
      const p = { x: c.x1 + (c.x2 - c.x1) * t + n.x * reach * side, y: c.y1 + (c.y2 - c.y1) * t + n.y * reach * side };
      return rooms.some((r) => pointInPolygon(p, (r.coordinates as { points?: { x: number; y: number }[] }).points ?? []));
    });
  const plus = roomOn(1), minus = roomOn(-1);
  if (plus === minus) return null;
  const away = plus ? -1 : 1;
  const d = mmToWorld((thicknessMM - before) / 2) * away;
  return { dx: n.x * d, dy: n.y * d };
}
