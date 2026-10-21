/**
 * "Planen är ritad i fel skala" (kalibrera-om-hela-planen): the patches that
 * scale a drawn plan's geometry about one point by one factor, so it becomes
 * ONE undo step. Shared by "Ange ett mått" on an imported drawing
 * (`plan.scaleGroup`) and by "Skala om allt jag ritat" (`plan.rescale`).
 *
 * What scales is position: wall lines, room outlines and their floor zones,
 * free objects' centres, text. What does not is size in millimetres: wall
 * thickness and height, door and cabinet widths. Openings and units on a wall
 * that scales ride it, keeping their millimetres to the nearest corner or T
 * (`alongWallAfterScale`); a room bound to its walls is redrawn from them by the
 * reconciler, and a stored area is scaled by the factor squared.
 */

import type { FloorMapShape, LineCoordinates } from '../../types';
import { Patch, makeUpdatePatch } from './patches';
import { isUnifiedObjectShape, objectPlacement, worldFromWallRelative } from '../objects/objectModel';
import { teeStemsOn } from '../geometry/wallStretch';
import { faceToCentreMm } from '../geometry/faceLength';
import { worldToMm } from './units';

type Point = { x: number; y: number };

/** The smallest and largest factor a rescale accepts: a plan drawn ten times off is not a scale mistake. */
export const RESCALE_MIN = 0.1;
export const RESCALE_MAX = 10;

/** Scale a shape's world geometry about a point; null for shapes without any. */
export function scaleCoordinates(
  shape: FloorMapShape,
  sx: (x: number) => number,
  sy: (y: number) => number,
  factor: number,
): Partial<FloorMapShape> | null {
  const c = shape.coordinates as unknown as Record<string, unknown> | undefined;
  if (!c) return null;
  if ('x1' in c) {
    const lc = shape.coordinates as LineCoordinates;
    return { coordinates: { x1: sx(lc.x1), y1: sy(lc.y1), x2: sx(lc.x2), y2: sy(lc.y2) } };
  }
  if ('points' in c) {
    const points = (c.points as Point[]).map((p) => ({ x: sx(p.x), y: sy(p.y) }));
    // A room's floor zones are drawn in the same world: they scale with it.
    const floorZones = shape.floorZones?.map((z) => ({ ...z, points: z.points.map((p) => ({ x: sx(p.x), y: sy(p.y) })) }));
    return { coordinates: { ...(c as object), points } as FloorMapShape['coordinates'], ...(floorZones ? { floorZones } : {}) };
  }
  const sized = (next: Record<string, unknown>) => {
    if (typeof c.width === 'number') next.width = c.width * factor;
    if (typeof c.height === 'number') next.height = c.height * factor;
    if (typeof c.radius === 'number') next.radius = c.radius * factor;
    return { coordinates: next as unknown as FloorMapShape['coordinates'] };
  };
  if ('left' in c) return sized({ ...c, left: sx(c.left as number), top: sy(c.top as number) });
  if ('cx' in c) return sized({ ...c, cx: sx(c.cx as number), cy: sy(c.cy as number) });
  if ('x' in c) return sized({ ...c, x: sx(c.x as number), y: sy(c.y as number) });
  return null;
}

/**
 * Where a thing on a wall lands when the wall is scaled: it keeps its
 * millimetres to the nearest corner or T on that wall, and that corner moves
 * with the plan. A cabinet flush in a corner stays flush, a row stays a row,
 * and a basin on a wall shared by the bathroom and the kitchen stays in the
 * bathroom (blind review 22 okt: it landed beside the kitchen's fridge).
 * `centreMm` is along the wall from its start; returns the new centre.
 */
export function alongWallAfterScale(centreMm: number, junctionsMm: number[], factor: number): number {
  let nearest = 0;
  for (const j of junctionsMm) if (Math.abs(j - centreMm) < Math.abs(nearest - centreMm)) nearest = j;
  return nearest * factor + (centreMm - nearest);
}

/**
 * The same rule for units standing in a row: a row (units edge to edge, on
 * one face) moves as one, by its nearest corner or T, so it stays a row
 * (blind review 22 okt: a gap of 0,7 m opened after the sink). Returns each
 * unit's shift along the wall, mm.
 */
export function rowShiftsAfterScale(
  units: { id: string; start: number; end: number; side: number }[],
  junctionsMm: number[],
  factor: number
): Map<string, number> {
  const out = new Map<string, number>();
  for (const side of [1, -1]) {
    const sorted = units.filter((u) => u.side === side).sort((a, b) => a.start - b.start);
    let row: typeof sorted = [];
    const flush = () => {
      if (!row.length) return;
      const s = row[0].start;
      const e = Math.max(...row.map((u) => u.end));
      let nearest = 0;
      let best = Infinity;
      for (const j of junctionsMm) {
        const d = Math.min(Math.abs(j - s), Math.abs(j - e));
        if (d < best) {
          best = d;
          nearest = j;
        }
      }
      for (const u of row) out.set(u.id, nearest * (factor - 1));
      row = [];
    };
    for (const u of sorted) {
      const end = row.length ? Math.max(...row.map((r) => r.end)) : -Infinity;
      if (row.length && u.start > end + 2) flush();
      row.push(u);
    }
    flush();
  }
  return out;
}

/** The wall's corners and T junctions, mm from its start. */
function junctionsOn(wall: FloorMapShape, shapes: FloorMapShape[]): number[] {
  const c = wall.coordinates as LineCoordinates;
  const L = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
  const stems = teeStemsOn(shapes.filter((s) => s.type === 'wall'), { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }, new Set([wall.id]));
  return [0, L, ...stems.map((s) => s.t * L)];
}

/** The patches that scale `ids` about `about` by `factor`. */
export function rescalePatches(shapes: FloorMapShape[], ids: Set<string>, about: Point, factor: number): Patch[] {
  const sx = (x: number) => about.x + (x - about.x) * factor;
  const sy = (y: number) => about.y + (y - about.y) * factor;
  const patches: Patch[] = [];
  const junctions = new Map<string, number[]>();
  const junctionsOf = (wall: FloorMapShape) => {
    if (!junctions.has(wall.id)) junctions.set(wall.id, junctionsOn(wall, shapes));
    return junctions.get(wall.id)!;
  };
  const shifts = new Map<string, Map<string, number>>();
  const shiftsOf = (wall: FloorMapShape) => {
    if (!shifts.has(wall.id)) {
      const units = shapes
        .filter((s) => ids.has(s.id) && isUnifiedObjectShape(s) && s.wallRelative?.wallId === wall.id)
        .map((s) => ({
          id: s.id,
          start: s.wallRelative!.distanceFromWallStart,
          end: s.wallRelative!.distanceFromWallStart + s.wallRelative!.width,
          side: (s.wallRelative!.perpendicularOffset ?? 0) >= 0 ? 1 : -1,
        }));
      shifts.set(wall.id, rowShiftsAfterScale(units, junctionsOf(wall), factor));
    }
    return shifts.get(wall.id)!;
  };
  const scaledWall = (wall: FloorMapShape): FloorMapShape => {
    const c = wall.coordinates as LineCoordinates;
    return { ...wall, coordinates: { x1: sx(c.x1), y1: sy(c.y1), x2: sx(c.x2), y2: sy(c.y2) } };
  };
  for (const shape of shapes) {
    if (!ids.has(shape.id) || shape.locked) continue;
    const metadata: NonNullable<FloorMapShape['metadata']> = { ...shape.metadata, scaleGuessed: undefined };

    if (shape.type === 'opening') {
      // A door keeps its millimetres to the nearest corner, as a cabinet does.
      const wall = shapes.find((s) => s.id === shape.parentWallId && s.type === 'wall');
      if (!wall || !ids.has(wall.id)) continue;
      const c = wall.coordinates as LineCoordinates;
      const L = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
      if (L <= 0) continue;
      const centre = (shape.positionOnWall ?? 0.5) * L;
      const next = alongWallAfterScale(centre, junctionsOf(wall), factor) / (L * factor);
      if (Math.abs(next - (shape.positionOnWall ?? 0.5)) > 1e-9) patches.push(makeUpdatePatch(shape, { positionOnWall: Math.max(0, Math.min(1, next)) }));
      continue;
    }

    if (isUnifiedObjectShape(shape)) {
      const rel = shape.wallRelative;
      const wall = rel?.wallId && ids.has(rel.wallId) ? shapes.find((s) => s.id === rel.wallId && s.type === 'wall') : undefined;
      if (rel && wall) {
        // Rides its wall with its row, at the same distance from the row's nearest corner.
        const wallRelative = { ...rel, distanceFromWallStart: rel.distanceFromWallStart + (shiftsOf(wall).get(shape.id) ?? 0) };
        const at = worldFromWallRelative(wallRelative, scaledWall(wall));
        if (!at) continue;
        patches.push(
          makeUpdatePatch(shape, {
            wallRelative,
            rotation: at.rotation,
            coordinates: { points: [at.center, { x: at.center.x + 1, y: at.center.y + 1 }] },
            metadata: { ...metadata, placementX: at.center.x, placementY: at.center.y, rotation: at.rotation },
          })
        );
        continue;
      }
      if (rel?.wallId && ids.has(rel.wallId)) continue;
      const { center } = objectPlacement(shape);
      const c = { x: sx(center.x), y: sy(center.y) };
      patches.push(
        makeUpdatePatch(shape, {
          wallRelative: undefined,
          coordinates: { points: [c, { x: c.x + 1, y: c.y + 1 }] },
          metadata: { ...metadata, placementX: c.x, placementY: c.y },
        })
      );
      continue;
    }

    const updates = scaleCoordinates(shape, sx, sy, factor);
    if (!updates) continue;
    if (typeof shape.metadata?.placementX === 'number' && typeof shape.metadata?.placementY === 'number') {
      metadata.placementX = sx(shape.metadata.placementX);
      metadata.placementY = sy(shape.metadata.placementY);
    }
    if (shape.type === 'wall' && typeof shape.metadata?.lengthMM === 'number') {
      metadata.lengthMM = Math.round(shape.metadata.lengthMM * factor);
    }
    if (shape.type === 'image') metadata.scaleCalibrated = true;
    if (shape.type === 'room' && typeof shape.area === 'number') {
      updates.area = parseFloat((shape.area * factor * factor).toFixed(2));
    }
    patches.push(makeUpdatePatch(shape, { ...updates, metadata }));
  }
  return patches;
}

/** The room corner nearest `p` within `tolerance` (world units), on the plan. */
export function nearestRoomCorner(shapes: FloorMapShape[], planId: string | null | undefined, p: Point, tolerance: number): Point | null {
  let best: Point | null = null;
  let bestD = tolerance;
  for (const s of shapes) {
    if (s.type !== 'room' || (planId && s.planId && s.planId !== planId)) continue;
    for (const v of (s.coordinates as { points?: Point[] })?.points ?? []) {
      const d = Math.hypot(v.x - p.x, v.y - p.y);
      if (d <= bestD) {
        bestD = d;
        best = { x: v.x, y: v.y };
      }
    }
  }
  return best;
}

/**
 * The factor that makes a span between two room corners exactly `typedMm`.
 * A room's corners are its walls' inner faces, which do not scale with the
 * plan (the walls keep their thickness): the span grows as a·f + b, not f.
 * One trial at `trialFactor` that measured `afterMm` gives a and b.
 */
export function exactFactor(measuredMm: number, typedMm: number, trialFactor: number, afterMm: number): number {
  const slope = (afterMm - measuredMm) / (trialFactor - 1);
  if (!Number.isFinite(slope) || Math.abs(slope) < 1e-9) return trialFactor;
  return 1 + (typedMm - measuredMm) / slope;
}

/** Everything drawn on the plan, the picture under it left out: what "Skala om allt jag ritat" scales. */
export function drawnIds(shapes: FloorMapShape[], planId: string | null | undefined): string[] {
  return shapes.filter((s) => s.type !== 'image' && (!planId || !s.planId || s.planId === planId)).map((s) => s.id);
}

/** The plan has walls or rooms drawn on it: something that can be in the wrong scale. */
export function planHasDrawing(shapes: FloorMapShape[], planId: string | null | undefined): boolean {
  return shapes.some((s) => (s.type === 'wall' || s.type === 'room') && (!planId || !s.planId || s.planId === planId));
}

/**
 * The factor that makes one wall measure `lengthMM` where its label is read
 * (a face, or the centre line), the walls' thickness staying what it is: a
 * typed 4 000 on a 3 200 wall ends up 4 000, not 4 030.
 */
export function factorForWallLength(
  shapes: FloorMapShape[],
  wallId: string,
  lengthMM: number,
  face?: 'front' | 'back' | null
): number | null {
  const wall = shapes.find((s) => s.id === wallId && s.type === 'wall');
  const c = wall?.coordinates as LineCoordinates | undefined;
  if (!wall || typeof c?.x1 !== 'number') return null;
  const centreNow = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
  const centreWanted = face ? faceToCentreMm(shapes, wallId, face, lengthMM) : lengthMM;
  if (!centreWanted || centreNow <= 0) return null;
  const factor = centreWanted / centreNow;
  return Number.isFinite(factor) && factor >= RESCALE_MIN && factor <= RESCALE_MAX ? factor : null;
}
