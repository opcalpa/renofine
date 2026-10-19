/**
 * Room reconciliation — keeps room shapes in sync with the wall graph.
 *
 * After any wall mutation, detected faces (closed wall loops) are matched
 * against existing room shapes: matched rooms get their polygon and area
 * updated in place (id/roomId/name survive → the rooms-table bridge and
 * room_items links stay intact), new faces become new auto-rooms, and
 * auto-rooms whose loop disappeared are flagged detached — never deleted,
 * so no estimation data is silently lost.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape, FloorZone, PolygonCoordinates } from '../../types';
import { useFloorMapStore } from '../../store';
import { Patch, makeUpdatePatch } from '../core/patches';
import { getBridgedFaces, getWallGraph, Face } from './wallGraph';
import { worldToMm } from '../core/units';
import { freeRoomNumbers } from '../../utils/roomName';

interface Point {
  x: number;
  y: number;
}

const MIN_ROOM_M2 = 0.5;

function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonsEqual(a: Point[], b: Point[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((p, i) => Math.abs(p.x - b[i].x) < 0.01 && Math.abs(p.y - b[i].y) < 0.01);
}

/** Measured to the walls' inner faces: a thick wall is not floor. */
function faceAreaM2(face: Face): number {
  const mm2 = worldToMm(1) * worldToMm(1) * face.innerArea;
  return mm2 / 1_000_000;
}

const centroidOf = (points: Point[]): Point => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});

const polygonArea = (points: Point[]): number => {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    a += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return Math.abs(a) / 2;
};

const pointsOf = (room: FloorMapShape): Point[] => (room.coordinates as PolygonCoordinates)?.points ?? [];

/** The floor a room's two halves share after a wall splits it: the same boards on both sides. */
export const inheritedFloor = (room: FloorMapShape): Partial<FloorMapShape> => ({
  surfaceLabel: room.surfaceLabel,
  surfacePattern: room.surfacePattern,
  surfaceTint: room.surfaceTint,
  floorLayout: room.floorLayout,
  floorPaint: room.floorPaint,
  floorState: room.floorState,
  floorHeating: room.floorHeating,
  wallSurfaceColor: room.wallSurfaceColor,
  wallPaint: room.wallPaint,
});

const sameFloor = (a: FloorMapShape, b: FloorMapShape): boolean =>
  (a.surfaceLabel ?? null) === (b.surfaceLabel ?? null) &&
  (a.surfaceTint ?? null) === (b.surfaceTint ?? null) &&
  (a.surfacePattern ?? null) === (b.surfacePattern ?? null) &&
  (a.floorState ?? null) === (b.floorState ?? null) &&
  !!a.floorHeating === !!b.floorHeating;

/** Rooms with a record that a removed wall merged into another; the editor asks what to do with them. */
let mergedWithRecord: { shapeId: string; roomId: string }[] = [];
export function takeMergedRoomsWithRecord(): { shapeId: string; roomId: string }[] {
  const out = mergedWithRecord;
  mergedWithRecord = [];
  return out;
}

/**
 * Compute patches that bring room shapes in line with the current wall
 * faces. Pure with respect to the store — the executor applies the patches.
 *
 * Identity follows the room's label point (its centroid): when a wall splits
 * a room, the part holding the label keeps the name, record and zones; the
 * other part is a new room that inherits the floor. When a removed wall
 * merges two rooms bound to walls, the one with a record (else the larger)
 * survives; a different floor in the other becomes a zone where it lay.
 */
export function buildRoomReconcilePatches(
  shapes: FloorMapShape[],
  { reshapeOnly = false }: { reshapeOnly?: boolean } = {}
): Patch[] {
  const planId = useFloorMapStore.getState().currentPlanId;
  const graph = getWallGraph(shapes, planId);

  const onPlan = shapes.filter(
    (s) => s.type === 'room' && (s.planId === planId || !s.planId) && pointsOf(s).length >= 3
  );
  // A room shaped by hand on purpose is left as drawn, and no loop under it makes a second room:
  // not the one holding its middle, nor one a wall drawn across it cut off (blind review 19 Oct,
  // the floor area counted twice). Two rooms out of it come from Dela rum.
  const manual = onPlan.filter((r) => r.metadata?.manualShape);
  const rooms = onPlan.filter((r) => !r.metadata?.manualShape);
  const faces = graph.faces
    .filter((f) => faceAreaM2(f) >= MIN_ROOM_M2)
    .filter((f) => !manual.some((r) => pointInPolygon(centroidOf(pointsOf(r)), f.points) || pointInPolygon(f.centroid, pointsOf(r))));
  const isBound = (r: FloorMapShape) => !!(r.metadata?.boundToWalls || r.metadata?.autoDetected);

  const roomOfFace = new Map<Face, FloorMapShape>();
  const faceOfRoom = new Map<string, Face>();
  const losers: { room: FloorMapShape; survivor: FloorMapShape }[] = [];
  const claim = (room: FloorMapShape, face: Face) => {
    roomOfFace.set(face, room);
    faceOfRoom.set(room.id, face);
  };

  // A. The face that holds a room's label point is that room's. Bound rooms
  //    first — the one with a record, then the larger — so a merge keeps them.
  const ordered = [...rooms].sort(
    (a, b) =>
      Number(isBound(b)) - Number(isBound(a)) ||
      Number(!!b.roomId) - Number(!!a.roomId) ||
      polygonArea(pointsOf(b)) - polygonArea(pointsOf(a))
  );
  // A loop around several rooms' label points (an import's walls that do not
  // meet) is none of theirs: a room not yet following walls keeps its own
  // shape instead of swallowing its neighbours, and the loop makes no new room.
  const contested = new Set<Face>();
  const labelsIn = (face: Face) => rooms.filter((r) => pointInPolygon(centroidOf(pointsOf(r)), face.points)).length;
  for (const room of ordered) {
    const c = centroidOf(pointsOf(room));
    const face = faces.find((f) => pointInPolygon(c, f.points));
    if (!face) continue;
    if (!isBound(room) && labelsIn(face) > 1) {
      contested.add(face);
      continue;
    }
    const owner = roomOfFace.get(face);
    if (!owner) claim(room, face);
    // Only a room that was bound to walls can be merged away; a free room
    // drawn inside another's loop is left alone.
    else if (!reshapeOnly && isBound(room) && isBound(owner)) losers.push({ room, survivor: owner });
  }

  // B. A room whose label point lies outside every loop (an L whose centre
  //    falls outside it) still matches the face it overlaps best.
  for (const face of faces) {
    if (roomOfFace.has(face) || contested.has(face)) continue;
    let best: { room: FloorMapShape; score: number } | null = null;
    for (const room of rooms) {
      if (faceOfRoom.has(room.id) || losers.some((l) => l.room.id === room.id)) continue;
      const points = pointsOf(room);
      if (!pointInPolygon(face.centroid, points)) continue;
      const roomArea = polygonArea(points);
      const ratio = roomArea > 0 ? Math.min(roomArea, face.area) / Math.max(roomArea, face.area) : 0;
      if (!best || ratio > best.score) best = { room, score: ratio };
    }
    if (best) claim(best.room, face);
  }

  const patches: Patch[] = [];
  const updates = new Map<string, Partial<FloorMapShape>>();
  const update = (room: FloorMapShape, patch: Partial<FloorMapShape>) =>
    updates.set(room.id, { ...updates.get(room.id), ...patch });
  const zonesNow = new Map<string, FloorZone[]>(rooms.map((r) => [r.id, r.floorZones ?? []]));

  for (const [face, room] of roomOfFace) {
    const areaM2 = faceAreaM2(face);
    const areaChanged = Math.abs((room.area ?? 0) - areaM2) > 0.01;
    if (!polygonsEqual(pointsOf(room), face.inner) || areaChanged || room.metadata?.detached || !room.metadata?.boundToWalls || room.metadata?.gapBridged) {
      update(room, {
        coordinates: { points: face.inner },
        area: parseFloat(areaM2.toFixed(2)),
        metadata: { ...room.metadata, detached: undefined, boundToWalls: true, gapBridged: undefined },
      });
    }
  }

  // A room that followed its walls and lost its loop (a wall pulled off the
  // corner) keeps following over the gap, as long as the bridged loop is
  // still that room: its label inside, about its size. Never a new room.
  const freed = new Set<string>();
  const lost = rooms.filter((r) => isBound(r) && !faceOfRoom.has(r.id) && !losers.some((l) => l.room.id === r.id));
  if (lost.length) {
    const taken = new Set(faceOfRoom.values());
    const bridged = getBridgedFaces(shapes, planId).filter(
      (f) => f.bridged && faceAreaM2(f) >= MIN_ROOM_M2 && ![...taken].some((t) => pointInPolygon(f.centroid, t.points))
    );
    for (const room of lost) {
      const points = pointsOf(room);
      const c = centroidOf(points);
      const before = polygonArea(points);
      const face = bridged.find((f) => {
        if (!pointInPolygon(c, f.points)) return false;
        const ratio = before > 0 ? Math.min(before, Math.abs(f.innerArea)) / Math.max(before, Math.abs(f.innerArea)) : 0;
        return ratio >= 0.6;
      });
      if (face) {
        bridged.splice(bridged.indexOf(face), 1);
        faceOfRoom.set(room.id, face);
        if (!polygonsEqual(points, face.inner) || !room.metadata?.gapBridged || room.metadata?.detached) {
          update(room, {
            coordinates: { points: face.inner },
            area: parseFloat(faceAreaM2(face).toFixed(2)),
            metadata: { ...room.metadata, detached: undefined, boundToWalls: true, gapBridged: true },
          });
        }
      } else if (!reshapeOnly) {
        // Too far apart to bridge: the room says so (free, with its gap shown)
        // instead of standing as a bound room nothing moves any more.
        update(room, {
          metadata: { ...room.metadata, boundToWalls: false, autoDetected: undefined, gapBridged: undefined, detached: undefined },
        });
        freed.add(room.id);
      }
    }
  }

  // Opening a plan only brings existing rooms to their walls; it never
  // invents, splits, merges or flags rooms the user did not touch.
  if (reshapeOnly) {
    for (const [id, patch] of updates) patches.push(makeUpdatePatch(rooms.find((r) => r.id === id)!, patch));
    return patches;
  }

  // Split: a new loop inside a room's old outline is the other half of it.
  const nextNumber = freeRoomNumbers(rooms.map((r) => r.name));
  for (const face of faces) {
    if (roomOfFace.has(face) || contested.has(face)) continue;
    const innerCentroid = centroidOf(face.inner);
    const parent = rooms.find((r) => faceOfRoom.has(r.id) && pointInPolygon(innerCentroid, pointsOf(r)));
    const id = uuidv4();
    let floorZones: FloorZone[] | undefined;
    if (parent) {
      const theirs = zonesNow.get(parent.id) ?? [];
      const moved = theirs.filter((z) => pointInPolygon(centroidOf(z.points), face.inner));
      if (moved.length) {
        zonesNow.set(parent.id, theirs.filter((z) => !moved.includes(z)));
        update(parent, { floorZones: zonesNow.get(parent.id) });
        floorZones = moved;
      }
    }
    patches.push({
      op: 'add',
      shape: {
        id,
        type: 'room',
        coordinates: { points: face.inner },
        name: `Rum ${nextNumber()}`,
        area: parseFloat(faceAreaM2(face).toFixed(2)),
        planId: planId || undefined,
        ...(parent ? inheritedFloor(parent) : {}),
        ...(floorZones ? { floorZones } : {}),
        metadata: { autoDetected: true, needsNaming: true, boundToWalls: true },
        zIndex: -10,
      },
    });
  }

  // Merge: the floor remembers where the wall stood.
  for (const { room, survivor } of losers) {
    const keep = [...(zonesNow.get(survivor.id) ?? []), ...(room.floorZones ?? [])];
    if (!sameFloor(room, survivor)) {
      keep.push({
        id: uuidv4(),
        points: pointsOf(room),
        label: room.name?.trim() || null,
        material: room.surfaceLabel ?? null,
        tint: room.surfaceTint ?? null,
        pattern: room.surfacePattern ?? null,
        state: room.floorState ?? null,
        heating: room.floorHeating || undefined,
        layout: room.floorLayout ?? null,
        paint: room.floorPaint ?? null,
      });
    }
    if (keep.length !== (zonesNow.get(survivor.id) ?? []).length) {
      zonesNow.set(survivor.id, keep);
      update(survivor, { floorZones: keep });
    }
    if (room.roomId) {
      mergedWithRecord.push({ shapeId: room.id, roomId: room.roomId });
      update(room, { metadata: { ...room.metadata, detached: true } });
    } else {
      patches.push({ op: 'remove', shape: room });
    }
  }

  // Auto-rooms whose loop vanished without merging → flag detached (keep the shape).
  for (const room of rooms) {
    if (faceOfRoom.has(room.id) || freed.has(room.id) || losers.some((l) => l.room.id === room.id)) continue;
    if (room.metadata?.autoDetected && !room.metadata?.detached) {
      update(room, { metadata: { ...room.metadata, detached: true } });
    }
  }

  for (const [id, patch] of updates) patches.unshift(makeUpdatePatch(rooms.find((r) => r.id === id)!, patch));
  return patches;
}
