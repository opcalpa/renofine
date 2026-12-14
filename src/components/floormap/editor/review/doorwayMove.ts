/**
 * Where a thing standing in a doorway goes instead (dom 14 dec § 10.3 E, kort doorway-row-offers-the-next-wall):
 * the nearest spot against a wall of the same room where it fits whole, clear of every door and passage and of the
 * things already on that wall. Gotlandsgatan's wc: beside its door there was 389 mm for a 449 mm bowl; the right
 * answer was the next wall, just inside the door. Only proposed: the row's first choice moves it, with Ångra.
 */
import type { FloorMapShape, LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { objectSize } from '../objects/objectSize';
import { worldFromWallRelative } from '../objects/objectModel';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { wallsAroundRoom } from '../sync/roomDrawnMetrics';

type Pt = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;
/** Footprint corners are tested this far inside, so a thing flush on a wall's face counts as in the room. */
const INSET_MM = 30;
/** A window blocks only what stands taller than a sill: a toilet or a radiator may stand under it. */
const UNDER_WINDOW_MM = 900;
/** The walk through a door: this far into the room in front of it is no place for a thing either. */
const DOORWAY_CLEAR_MM = 400;
/** Spots tried along each wall, this far apart. */
const STEP_MM = 50;
const THROUGH = new Set(['door', 'passage', 'sliding', 'balcony_door']);

/** Two convex outlines overlap unless one of their edges' normals separates them. */
function overlap(a: Pt[], b: Pt[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const ax = -(q.y - p.y), ay = q.x - p.x;
      const pa = a.map((v) => v.x * ax + v.y * ay), pb = b.map((v) => v.x * ax + v.y * ay);
      if (Math.max(...pa) <= Math.min(...pb) + 1e-6 || Math.max(...pb) <= Math.min(...pa) + 1e-6) return false;
    }
  }
  return true;
}

/** The strip in front of each door and passage of the room, on the room's side. */
function doorways(roomWalls: FloorMapShape[], shapes: FloorMapShape[], poly: Pt[]): Pt[][] {
  const out: Pt[][] = [];
  for (const wall of roomWalls) {
    const c = wall.coordinates as LineCoordinates;
    const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (!len) continue;
    const u = { x: (c.x2 - c.x1) / len, y: (c.y2 - c.y1) / len };
    const n = { x: -u.y, y: u.x };
    const t = mmToWorld(Number(wall.thicknessMM ?? 100) / 2);
    for (const d of shapes) {
      if (d.type !== 'opening' || d.parentWallId !== wall.id || !THROUGH.has(d.openingKind ?? 'door')) continue;
      const half = mmToWorld(Number((d.metadata as { widthMM?: number } | undefined)?.widthMM ?? 900) / 2);
      const m = { x: c.x1 + u.x * len * (d.positionOnWall ?? 0.5), y: c.y1 + u.y * len * (d.positionOnWall ?? 0.5) };
      for (const side of [1, -1]) {
        const probe = { x: m.x + n.x * (t + mmToWorld(50)) * side, y: m.y + n.y * (t + mmToWorld(50)) * side };
        if (!pointInPolygon(probe, poly)) continue;
        const deep = t + mmToWorld(DOORWAY_CLEAR_MM);
        out.push([[-1, 0], [1, 0], [1, deep], [-1, deep]].map(([a, b]) => ({ x: m.x + u.x * half * a + n.x * b * side, y: m.y + u.y * half * a + n.y * b * side })));
      }
    }
  }
  return out;
}

export interface DoorwayMove {
  wallId: string;
  center: Pt;
  rotation: number;
  wallRelative: WallRel;
}

const centerOf = (s: FloorMapShape): Pt | null => {
  const m = s.metadata as { placementX?: number; placementY?: number } | undefined;
  if (typeof m?.placementX === 'number' && typeof m?.placementY === 'number') return { x: m.placementX, y: m.placementY };
  return (s.coordinates as { points?: Pt[] }).points?.[0] ?? null;
};

export function spotOutOfDoorway(o: FloorMapShape, shapes: FloorMapShape[]): DoorwayMove | null {
  const size = objectSize(o);
  const at = centerOf(o);
  if (!size || !at || !size.depth) return null;
  const room = shapes.find((s) => s.type === 'room' && (!o.planId || s.planId === o.planId) && pointInPolygon(at, (s.coordinates as { points?: Pt[] }).points ?? []));
  if (!room) return null;
  const poly = (room.coordinates as { points: Pt[] }).points;
  const width = size.width, depth = size.depth;
  let best: { move: DoorwayMove; d: number } | null = null;
  const roomWalls = wallsAroundRoom(room, shapes);
  const clear = doorways(roomWalls, shapes, poly);

  for (const wall of roomWalls) {
    const c = wall.coordinates as LineCoordinates;
    const lenW = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (!lenW) continue;
    const L = lenW / mmToWorld(1);
    const u = { x: (c.x2 - c.x1) / lenW, y: (c.y2 - c.y1) / lenW };
    const n = { x: -u.y, y: u.x };
    const t = Number(wall.thicknessMM ?? 100);
    const mid = { x: (c.x1 + c.x2) / 2, y: (c.y1 + c.y2) / 2 };
    const probe = mmToWorld(t / 2 + 50);
    const plus = pointInPolygon({ x: mid.x + n.x * probe, y: mid.y + n.y * probe }, poly);
    const minus = pointInPolygon({ x: mid.x - n.x * probe, y: mid.y - n.y * probe }, poly);
    if (plus === minus) continue;
    const side = plus ? 1 : -1;

    // What stands along this wall on the room's side, as spans in mm from its start.
    const blocked: [number, number][] = [];
    for (const s of shapes) {
      if (s.type === 'opening' && s.parentWallId === wall.id) {
        if (s.openingKind === 'window' && size.height <= UNDER_WINDOW_MM) continue;
        const half = Number((s.metadata as { widthMM?: number } | undefined)?.widthMM ?? 900) / 2;
        const mid = (s.positionOnWall ?? 0.5) * L;
        blocked.push([mid - half, mid + half]);
      } else if (s.id !== o.id && s.wallRelative?.wallId === wall.id) {
        const r = s.wallRelative;
        const other = objectSize(s);
        if ((r.perpendicularOffset + (r.depth ?? 0) / 2) * side < 0) continue;
        if (other && other.bottom >= size.height) continue;
        blocked.push([r.distanceFromWallStart, r.distanceFromWallStart + r.width]);
      }
    }
    const want = ((at.x - c.x1) * u.x + (at.y - c.y1) * u.y) / mmToWorld(1) - width / 2;
    const starts = [want, ...Array.from({ length: Math.max(0, Math.floor((L - width) / STEP_MM)) + 1 }, (_, i) => i * STEP_MM), L - width];
    for (const raw of starts) {
      const from = Math.max(0, Math.min(L - width, raw));
      if (blocked.some(([a, b]) => Math.min(from + width, b) - Math.max(from, a) > 1)) continue;
      const rel: WallRel = { ...(o.wallRelative ?? {}), wallId: wall.id, distanceFromWallStart: from, width, depth, perpendicularOffset: side > 0 ? t / 2 : -t / 2 - depth } as WallRel;
      const placed = worldFromWallRelative(rel, wall);
      if (!placed) continue;
      const hw = mmToWorld(width / 2 - INSET_MM), hd = mmToWorld(depth / 2 - INSET_MM);
      const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: placed.center.x + u.x * hw * a + n.x * hd * b, y: placed.center.y + u.y * hw * a + n.y * hd * b }));
      if (!corners.every((p) => pointInPolygon(p, poly))) continue;
      if (clear.some((zone) => overlap(corners, zone))) continue;
      const d = Math.hypot(placed.center.x - at.x, placed.center.y - at.y);
      if (d < mmToWorld(1)) continue;
      if (!best || d < best.d) best = { move: { wallId: wall.id, center: placed.center, rotation: placed.rotation, wallRelative: rel }, d };
    }
  }
  return best?.move ?? null;
}

/** The same update object.moveTo makes, as one shape.update a review row's fix can carry. */
export function moveUpdates(o: FloorMapShape, m: DoorwayMove): Partial<FloorMapShape> {
  return {
    rotation: m.rotation,
    wallRelative: m.wallRelative,
    coordinates: { points: [{ x: m.center.x, y: m.center.y }, { x: m.center.x + 1, y: m.center.y + 1 }] },
    metadata: { ...o.metadata, placementX: m.center.x, placementY: m.center.y, rotation: m.rotation },
  };
}
