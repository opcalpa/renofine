/**
 * Rooms that lie on top of each other (BACKLOG import-overlapping-rooms-and-area-2026-10-22).
 * A room that leaks out of its walls (an imported pocket the plan reader could not
 * close, a room shaped by hand past its neighbour) covers floor another room already
 * has. The floor is laid once, so the plan's floor area counts it once, and Se över
 * ritningen lists each pair so it can be put right.
 *
 * Pure apart from polygon-clipping: runs in the editor and in the unit tests.
 */

import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import type { FloorMapShape } from '../types';
import { worldToMm } from '../editor/core/units';

type Pt = { x: number; y: number };

/** Two rooms sharing less than this are a drawing tolerance, not an overlap. */
export const OVERLAP_MIN_M2 = 0.2;

export interface RoomOverlap {
  a: FloorMapShape;
  b: FloorMapShape;
  m2: number;
}

const pointsOf = (room: FloorMapShape): Pt[] => (room.coordinates as { points?: Pt[] })?.points ?? [];
const asPolygon = (pts: Pt[]): Polygon => [pts.map((p) => [p.x, p.y] as [number, number])];

const ringArea = (ring: [number, number][]) => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [px, py] = ring[i];
    const [qx, qy] = ring[(i + 1) % ring.length];
    a += px * qy - qx * py;
  }
  return Math.abs(a) / 2;
};

const toM2 = (worldArea: number) => {
  const mmPerWorld = worldToMm(1);
  return (worldArea * mmPerWorld * mmPerWorld) / 1e6;
};

const multiAreaM2 = (mp: MultiPolygon) =>
  toM2(mp.reduce((sum, poly) => sum + ringArea(poly[0]) - poly.slice(1).reduce((h, hole) => h + ringArea(hole), 0), 0));

const box = (pts: Pt[]) => ({
  minX: Math.min(...pts.map((p) => p.x)),
  maxX: Math.max(...pts.map((p) => p.x)),
  minY: Math.min(...pts.map((p) => p.y)),
  maxY: Math.max(...pts.map((p) => p.y)),
});

/** Rooms with an outline to measure. */
const outlined = (rooms: FloorMapShape[]) => rooms.filter((r) => r.type === 'room' && pointsOf(r).length >= 3);

/** Every pair of rooms whose floors overlap by more than the tolerance, largest overlap first. */
export function roomOverlaps(rooms: FloorMapShape[]): RoomOverlap[] {
  const list = outlined(rooms).map((r) => ({ room: r, pts: pointsOf(r), box: box(pointsOf(r)) }));
  const out: RoomOverlap[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const p = list[i], q = list[j];
      if (p.box.maxX <= q.box.minX || q.box.maxX <= p.box.minX || p.box.maxY <= q.box.minY || q.box.maxY <= p.box.minY) continue;
      let m2 = 0;
      try {
        m2 = multiAreaM2(polygonClipping.intersection(asPolygon(p.pts), asPolygon(q.pts)));
      } catch {
        continue;
      }
      if (m2 > OVERLAP_MIN_M2) out.push({ a: p.room, b: q.room, m2 });
    }
  }
  return out.sort((x, y) => y.m2 - x.m2);
}

/**
 * Floor counted more than once when the rooms' areas are summed: the sum of the
 * overlapping rooms' outlines minus the floor they cover together. Zero when no
 * pair overlaps by more than the tolerance.
 */
export function overlapExcessM2(rooms: FloorMapShape[]): number {
  const pairs = roomOverlaps(rooms);
  if (pairs.length === 0) return 0;
  const involved = [...new Map(pairs.flatMap((p) => [p.a, p.b]).map((r) => [r.id, r])).values()];
  try {
    const polys = involved.map((r) => asPolygon(pointsOf(r)));
    const union = polygonClipping.union(polys[0], ...polys.slice(1));
    const sum = polys.reduce((s, poly) => s + multiAreaM2([poly]), 0);
    return Math.max(0, sum - multiAreaM2(union));
  } catch {
    return pairs.reduce((s, p) => s + p.m2, 0);
  }
}

/**
 * The room with the floor it shares with `others` cut away: the largest piece that is
 * left, in world units, with its m². What "Klipp bort delen över Kök" makes of a room
 * that leaked; null when nothing would be left or the cut fails.
 */
export function cutAway(room: FloorMapShape, others: FloorMapShape[]): { points: Pt[]; m2: number } | null {
  const pts = pointsOf(room);
  const cutters = outlined(others).map((r) => asPolygon(pointsOf(r)));
  if (pts.length < 3 || cutters.length === 0) return null;
  try {
    const left = polygonClipping.difference(asPolygon(pts), ...cutters);
    let best: { ring: [number, number][]; m2: number } | null = null;
    for (const poly of left) {
      const m2 = multiAreaM2([[poly[0]]]);
      if (!best || m2 > best.m2) best = { ring: poly[0], m2 };
    }
    if (!best || best.m2 <= OVERLAP_MIN_M2) return null;
    // polygon-clipping closes its rings: the last point repeats the first.
    return { points: best.ring.slice(0, -1).map(([x, y]) => ({ x, y })), m2: best.m2 };
  } catch {
    return null;
  }
}
