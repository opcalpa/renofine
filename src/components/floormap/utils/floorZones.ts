/**
 * Golvzoner: a floor that differs from the room's own (the kitchen end of a
 * living room, a tiled strip by the door). A zone carries the same floor facts
 * as a room — material, laying pattern, state, heating.
 *
 * A zone may run on from the room it was drawn in into the next one (Carl
 * 2026-10-13: the kitchen's new floor continues into the living room without a
 * line). It is stored on the room it was drawn in, drawn over every room it
 * covers, and measured per room: the floor layer sees one surface, the
 * homeowner the m² in each room.
 */

import type { FloorMapShape, FloorZone } from '../types';
import { floorLook, type FloorLook } from './floorLegend';
import { pointInPolygon } from '../editor/geometry/pointInPolygon';
import { worldToMm } from '../editor/core/units';
import polygonClipping, { type Polygon } from 'polygon-clipping';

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

const ringArea = (ring: [number, number][]) => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [px, py] = ring[i];
    const [qx, qy] = ring[(i + 1) % ring.length];
    a += px * qy - qx * py;
  }
  return Math.abs(a) / 2;
};

const worldAreaToM2 = (a: number) => {
  const mmPerWorld = worldToMm(1);
  return (a * mmPerWorld * mmPerWorld) / 1e6;
};

/** Area in m² of a polygon given in world units. */
export function polygonAreaM2(points: Pt[]): number {
  return worldAreaToM2(ringArea(points.map((p) => [p.x, p.y])));
}

const asPolygon = (points: Pt[]): Polygon => [points.map((p) => [p.x, p.y] as [number, number])];

const roomPoints = (room: FloorMapShape): Pt[] => (room.coordinates as { points?: Pt[] })?.points ?? [];

export interface ZoneRoomArea {
  roomId: string;
  name: string;
  m2: number;
}

/**
 * How much of the zone lies in each room, m² (zone ∩ room): the room it was
 * drawn in first, the rest largest first. Rooms it only grazes (under
 * 0.05 m², a drawing tolerance) are left out.
 */
export function zoneRoomAreas(zone: FloorZone, rooms: FloorMapShape[]): ZoneRoomArea[] {
  if (zone.points.length < 3) return [];
  const out: ZoneRoomArea[] = [];
  for (const room of rooms) {
    const pts = roomPoints(room);
    if (pts.length < 3) continue;
    let m2 = 0;
    try {
      const hit = polygonClipping.intersection(asPolygon(zone.points), asPolygon(pts));
      for (const poly of hit) m2 += worldAreaToM2(ringArea(poly[0]) - poly.slice(1).reduce((s, hole) => s + ringArea(hole), 0));
    } catch {
      continue;
    }
    if (m2 >= 0.05) out.push({ roomId: room.id, name: room.name ?? '', m2 });
  }
  const home = rooms.find((r) => r.floorZones?.some((z) => z.id === zone.id))?.id;
  return out.sort((a, b) => Number(b.roomId === home) - Number(a.roomId === home) || b.m2 - a.m2);
}

/**
 * Where the zone's name goes: the middle of its largest piece inside a room,
 * so a zone across two rooms is not labelled on the wall between them.
 */
export function zoneLabelPoint(zone: FloorZone, rooms: FloorMapShape[]): Pt {
  let best: { a: number; ring: [number, number][] } | null = null;
  for (const room of rooms) {
    const pts = roomPoints(room);
    if (pts.length < 3) continue;
    try {
      for (const poly of polygonClipping.intersection(asPolygon(zone.points), asPolygon(pts))) {
        const a = ringArea(poly[0]);
        if (!best || a > best.a) best = { a, ring: poly[0] };
      }
    } catch {
      continue;
    }
  }
  if (!best) return polygonCentroid(zone.points);
  // polygon-clipping closes its rings: the last point repeats the first.
  return polygonCentroid(best.ring.slice(0, -1).map(([x, y]) => ({ x, y })));
}

/** Rooms on the current plan. */
export const planRooms = (shapes: FloorMapShape[], planId: string | null) =>
  shapes.filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId));

/** The topmost zone of `room` under a world point (zones drawn later sit on top). */
export function zoneAt(room: FloorMapShape, p: Pt): FloorZone | null {
  const zones = room.floorZones ?? [];
  for (let i = zones.length - 1; i >= 0; i--) {
    if (pointInPolygon(p, zones[i].points)) return zones[i];
  }
  return null;
}

/**
 * The topmost zone under a world point on the whole plan, with the room that
 * holds it — a zone drawn in the kitchen is found from the living room too.
 */
export function planZoneAt(rooms: FloorMapShape[], p: Pt): { room: FloorMapShape; zone: FloorZone } | null {
  for (let r = rooms.length - 1; r >= 0; r--) {
    const zone = zoneAt(rooms[r], p);
    if (zone) return { room: rooms[r], zone };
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
