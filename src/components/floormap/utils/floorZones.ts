/**
 * Golvzoner: parts of a room whose floor differs from the rest (the kitchen
 * end of a living room, a tiled strip by the door). A zone carries the same
 * floor facts as a room — material, laying pattern, state, heating — and is
 * drawn on top of the room, clipped to it.
 */

import type { FloorMapShape, FloorZone } from '../types';
import { floorLook, type FloorLook } from './floorLegend';
import { pointInPolygon } from './roomItemLink';
import { worldToMm } from '../editor/core/units';

type Pt = { x: number; y: number };

/** The room-like view of a zone, so the room helpers (floorLook, legend) apply. */
export const zoneAsFloor = (zone: FloorZone) => ({
  surfaceLabel: zone.material ?? null,
  surfaceTint: zone.tint ?? null,
  surfacePattern: zone.pattern ?? null,
  floorState: zone.state ?? null,
  floorHeating: !!zone.heating,
});

export const zoneLook = (zone: FloorZone): FloorLook => floorLook(zoneAsFloor(zone));

export function polygonCentroid(points: Pt[]): Pt {
  return {
    x: points.reduce((s, p) => s + p.x, 0) / points.length,
    y: points.reduce((s, p) => s + p.y, 0) / points.length,
  };
}

/** Area in m² of a polygon given in world units. */
export function polygonAreaM2(points: Pt[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  const mmPerWorld = worldToMm(1);
  return (Math.abs(a) / 2) * mmPerWorld * mmPerWorld / 1e6;
}

/** The topmost zone of `room` under a world point (zones drawn later sit on top). */
export function zoneAt(room: FloorMapShape, p: Pt): FloorZone | null {
  const zones = room.floorZones ?? [];
  for (let i = zones.length - 1; i >= 0; i--) {
    if (pointInPolygon(p, zones[i].points)) return zones[i];
  }
  return null;
}

/** The room on the current plan whose outline contains a world point. */
export function roomAt(shapes: FloorMapShape[], planId: string | null, p: Pt): FloorMapShape | null {
  for (const s of shapes) {
    if (s.type !== 'room' || (planId && s.planId && s.planId !== planId)) continue;
    const pts = (s.coordinates as { points?: Pt[] })?.points;
    if (pts?.length && pointInPolygon(p, pts)) return s;
  }
  return null;
}
