/**
 * Mängder ur ritningen (BACKLOG takeoff-from-the-drawing, step 1): what one
 * room holds, read off the plan the way a builder would measure it. Floor per
 * zone, wall area per face (gross, minus doors and windows, minus what stands
 * against the wall), skirting minus door openings, and a count per object.
 *
 * One counter that the room panel, the estimate and the quote all read, the
 * way `sceneWorktops` is for the worktop. Pure: shapes in, numbers out.
 *
 * A face is a stretch of the room's own outline that runs along a wall, so a
 * wall through the whole flat counts only the part that bounds this room, and
 * an open side (kitchen into living room, no wall) has no wall area at all.
 *
 * Fasning: what is torn out (editor/phase.ts) is not in the finished room. A
 * wall that goes has no face to paint and no skirting; a cabinet that goes is
 * not counted to buy. Both are counted on their own, as rivning.
 */

import { hearthArea } from '../objects/hearth';
import { areaUnder, hasShapedTop, topEdge, wallTopOf } from '../geometry/wallTop';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import type { ObjectCategory } from '../../objectLibrary/types';
import { wallFrame, openingHeights } from '../geometry/openingGeometry';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { getObjectDef, objectGrammarContext, objectPlacement } from '../objects/objectModel';
import { mmToWorld, worldToMm } from '../core/units';
import { polygonAreaM2, zoneRoomAreas } from '../../utils/floorZones';
import { isBoundary, isRailing } from '../../utils/wallKind';
import { frontHeightOf, frontIsChoice, frontRowsOf } from '../../objectLibrary/grammar/rules';
import { drawerCount } from '../../objectLibrary/grammar/frontRows';
import { keepsDoors } from '../objects/cabinetDefaults';
import { objectSize } from '../objects/objectSize';
import { trackSpots } from '../objects/trackSpots';
import { hostWallId, shownPhase } from '../phase';
import { wallSideOf, type WallSideKey } from '../geometry/wallSides';
import { intervalsLength, skirtingSwitchedOff, subtractIntervals } from '../geometry/roomSurfaces';
import { openingNameKind, type OpeningNameKind } from '../geometry/openingName';

type Pt = { x: number; y: number };
type OpeningKind = NonNullable<FloorMapShape['openingKind']>;

export interface FaceTakeoff {
  wallId: string;
  /** Length of the room's outline along this wall (mm). */
  lengthMm: number;
  heightMm: number;
  grossSqm: number;
  openingsSqm: number;
  /** Wall hidden behind cabinets, wardrobes and appliances: not painted, tiled only if the user says so. */
  behindObjectsSqm: number;
  netSqm: number;
  /** The face of the wall the room is on. */
  side: WallSideKey;
  /** Where skirting runs along this face, mm from the wall's start: past doors, units on the floor and a face set to "no skirting". */
  skirtingRuns: Array<[number, number]>;
}

export interface ZoneTakeoff {
  zoneId: string;
  label: string | null;
  material: string | null;
  sqm: number;
}

export interface ObjectCount {
  defId: string;
  nameKey: string;
  name: string;
  category: ObjectCategory;
  count: number;
}

/** What is torn out in the room, counted apart from the finished room. */
export interface DemolitionTakeoff {
  /** This room's side of the walls that go, minus their doors and windows. */
  wallSqm: number;
  /** Doors, windows and openings that go (their own, or in a wall that goes). */
  openings: number;
  /** Library objects that go: cabinets, appliances, porcelain. */
  objects: number;
}

export interface RoomTakeoff {
  /** The room shape's id: on a face two rooms share, its own finish is read by it. */
  roomId?: string;
  floorSqm: number;
  /** Zones lying in this room (also those drawn in a neighbour and running on into it), m² inside this room. */
  zones: ZoneTakeoff[];
  /** Floor not covered by any zone: the room's own floor. */
  floorOwnSqm: number;
  faces: FaceTakeoff[];
  wallGrossSqm: number;
  wallOpeningsSqm: number;
  wallBehindObjectsSqm: number;
  wallNetSqm: number;
  /** Floor skirting: the walled outline minus door, balcony door and passage widths and what stands on the floor against the wall (mm). */
  skirtingMm: number;
  /** Skirting left out behind cabinets, appliances and wardrobes on the floor (mm). */
  skirtingBehindObjectsMm: number;
  /** Skirting left out on wall faces set to "no skirting here" (mm). */
  skirtingExceptMm: number;
  /** The room's skirting is switched off: none is counted (never chosen = counted as an estimate). */
  skirtingOff: boolean;
  /** Ceiling cornice: the walled outline (mm). */
  corniceMm: number;
  /** Railing along the room's outline (mm): counted in running metres, never as wall, skirting or cornice. */
  railingMm: number;
  openings: Partial<Record<OpeningNameKind, number>>;
  /** The openings counted above: a door between two rooms is in both, so the plan's sum counts ids. */
  openingIds: string[];
  /** The openings torn out (rivning), by id for the same reason. */
  demolishedOpeningIds: string[];
  objects: ObjectCount[];
  /** Drawers in the room's cabinets: bought one by one, runners and all. */
  drawers: number;
  /** Spots on the room's tracks: bought one by one. */
  spots: number;
  /** Golvskydd in front of the room's fireplaces, m². */
  hearthSqm: number;
  demolition: DemolitionTakeoff;
}

/** Openings a skirting board stops at; a window leaves the floor alone. */
const FLOOR_OPENINGS: ReadonlySet<OpeningKind> = new Set(['door', 'balcony_door', 'sliding', 'passage']);

/** Objects that stand against the wall and hide it: kitchen units, appliances, wardrobes, built-ins. */
const HIDES_WALL: ReadonlySet<ObjectCategory> = new Set(['kitchen', 'appliances', 'furniture', 'custom']);
const HIDES_WALL_MIN_DEPTH_MM = 250;
/** A unit this close to the floor (plinth included) stands where the skirting would run: none goes behind it. */
const ON_FLOOR_MAX_BOTTOM_MM = 200;

const sqm = (mm2: number) => Math.round(mm2 / 10_000) / 100;

interface Face {
  wall: FloorMapShape;
  /** The outline's stretch along the wall, as mm from the wall's start. */
  fromMm: number;
  toMm: number;
}

/** The wall a stretch of the outline runs along: parallel, within half its thickness (+ tolerance), overlapping it. */
function wallAlong(a: Pt, b: Pt, walls: FloorMapShape[]): Face | null {
  const ex = b.x - a.x, ey = b.y - a.y;
  const el = Math.hypot(ex, ey);
  if (el === 0) return null;
  let best: { face: Face; dist: number } | null = null;
  for (const wall of walls) {
    const frame = wallFrame(wall);
    if (!frame || frame.length === 0) continue;
    if (Math.abs((ex / el) * frame.u.y - (ey / el) * frame.u.x) > 0.02) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.abs((mid.x - frame.a.x) * frame.n.x + (mid.y - frame.a.y) * frame.n.y);
    if (dist > frame.halfThickness + mmToWorld(60)) continue;
    const along = (p: Pt) => (p.x - frame.a.x) * frame.u.x + (p.y - frame.a.y) * frame.u.y;
    const from = Math.max(0, Math.min(along(a), along(b)));
    const to = Math.min(frame.length, Math.max(along(a), along(b)));
    if (to - from < mmToWorld(50)) continue;
    if (!best || dist < best.dist) best = { face: { wall, fromMm: worldToMm(from), toMm: worldToMm(to) }, dist };
  }
  return best?.face ?? null;
}

const roomPointsOf = (room: FloorMapShape): Pt[] => (room.coordinates as PolygonCoordinates)?.points ?? [];

function faceOpenings(face: Face, openings: FloorMapShape[], room: Pt[]) {
  const frame = wallFrame(face.wall)!;
  const lengthMm = worldToMm(frame.length);
  const reach = frame.halfThickness + mmToWorld(100);
  return openings.filter((o) => {
    if (o.parentWallId !== face.wall.id) return false;
    const atMm = (o.positionOnWall ?? 0.5) * lengthMm;
    if (atMm < face.fromMm || atMm > face.toMm) return false;
    const c = { x: frame.a.x + frame.u.x * mmToWorld(atMm), y: frame.a.y + frame.u.y * mmToWorld(atMm) };
    return [1, -1].some((s) => pointInPolygon({ x: c.x + frame.n.x * reach * s, y: c.y + frame.n.y * reach * s }, room));
  });
}

/** Wall hidden behind objects on this face (mm²), the length of skirting they stand in front of (mm, overlaps merged) and where. */
function faceHidden(face: Face, objects: FloorMapShape[], room: Pt[], wallHeightMm: number): { mm2: number; skirtingMm: number; onFloor: Array<[number, number]> } {
  let mm2 = 0;
  const onFloor: Array<[number, number]> = [];
  for (const o of objects) {
    const rel = o.wallRelative;
    const def = getObjectDef(o);
    if (!rel || rel.wallId !== face.wall.id || !def || !HIDES_WALL.has(def.category)) continue;
    if ((rel.depth ?? 0) < HIDES_WALL_MIN_DEPTH_MM) continue;
    if (!pointInPolygon(objectPlacement(o).center, room)) continue;
    const left = Math.max(face.fromMm, rel.distanceFromWallStart);
    const right = Math.min(face.toMm, rel.distanceFromWallStart + rel.width);
    const bottom = Math.max(0, rel.elevationBottom ?? 0);
    const top = Math.min(wallHeightMm, bottom + rel.height);
    if (right > left && top > bottom) mm2 += (right - left) * (top - bottom);
    if (right > left && bottom <= ON_FLOOR_MAX_BOTTOM_MM) onFloor.push([left, right]);
  }
  onFloor.sort((a, b) => a[0] - b[0]);
  let skirtingMm = 0;
  let end = -Infinity;
  for (const [l, r] of onFloor) {
    if (r <= end) continue;
    skirtingMm += r - Math.max(l, end);
    end = r;
  }
  return { mm2, skirtingMm, onFloor };
}

/** Which face of its wall the room is on, read off a point just past the face's middle. */
function faceSide(face: Face, room: Pt[]): WallSideKey {
  const frame = wallFrame(face.wall)!;
  const at = mmToWorld((face.fromMm + face.toMm) / 2);
  const c = { x: frame.a.x + frame.u.x * at, y: frame.a.y + frame.u.y * at };
  const reach = frame.halfThickness + mmToWorld(100);
  const inside = [1, -1].map((s) => ({ x: c.x + frame.n.x * reach * s, y: c.y + frame.n.y * reach * s })).find((p) => pointInPolygon(p, room));
  return wallSideOf(face.wall, inside ?? c);
}

export function roomTakeoff(room: FloorMapShape, shapes: FloorMapShape[], defaultWallHeightMm: number): RoomTakeoff {
  const points = roomPointsOf(room);
  const onPlan = (s: FloorMapShape) => !room.planId || !s.planId || s.planId === room.planId;
  const walls = shapes.filter((s) => s.type === 'wall' && onPlan(s));
  const openings = shapes.filter((s) => s.type === 'opening' && onPlan(s));
  const objects = shapes.filter((s) => onPlan(s) && !!getObjectDef(s));
  const wallById = new Map(walls.map((w) => [w.id, w]));
  // Counted from the data, whether or not the plan shows fasning right now.
  const goes = (s: FloorMapShape) => shownPhase(s, true, wallById.get(hostWallId(s) ?? '')) === 'demolish';
  let demolishedWallMm2 = 0;
  let demolishedObjects = 0;

  const faces: FaceTakeoff[] = [];
  const openingCounts: Partial<Record<OpeningNameKind, number>> = {};
  const counted = new Set<string>();
  let walledMm = 0;
  let skirtingRunMm = 0;
  let skirtingExceptMm = 0;
  let skirtingBehindMm = 0;
  let railingMm = 0;
  const demolishedOpenings = new Set<string>();

  for (let i = 0; i < points.length && points.length >= 3; i++) {
    const face = wallAlong(points[i], points[(i + 1) % points.length], walls);
    if (!face || isBoundary(face.wall)) continue;
    if (isRailing(face.wall)) {
      railingMm += face.toMm - face.fromMm;
      continue;
    }
    const heightMm = face.wall.heightMM ?? defaultWallHeightMm;
    const lengthMm = face.toMm - face.fromMm;
    if (goes(face.wall)) {
      // The wall goes, its doors with it: rivning, not a face of the finished room.
      let goneMm2 = hasShapedTop(face.wall)
        ? areaUnder(topEdge(wallTopOf(face.wall), worldToMm(wallFrame(face.wall)!.length)), face.fromMm, face.toMm)
        : lengthMm * heightMm;
      for (const o of faceOpenings(face, openings, points)) {
        if ((o.openingKind ?? 'door') !== 'niche') goneMm2 -= ((o.metadata?.widthMM as number | undefined) ?? 900) * Math.min(openingHeights(o).heightMM, heightMm);
        demolishedOpenings.add(o.id);
      }
      demolishedWallMm2 += Math.max(0, goneMm2);
      continue;
    }
    let openingsMm2 = 0;
    const doorGaps: Array<[number, number]> = [];
    const wallLengthMm = worldToMm(wallFrame(face.wall)!.length);
    for (const o of faceOpenings(face, openings, points)) {
      const widthMm = (o.metadata?.widthMM as number | undefined) ?? 900;
      const kind = o.openingKind ?? 'door';
      if (goes(o)) {
        // A door taken out of a wall that stays is bricked up: the wall is whole there again.
        demolishedOpenings.add(o.id);
        continue;
      }
      // A niche keeps its wall (its back is tiled or painted too): counted, never deducted.
      if (kind !== 'niche') openingsMm2 += widthMm * Math.min(openingHeights(o).heightMM, heightMm);
      if (FLOOR_OPENINGS.has(kind)) {
        const atMm = (o.positionOnWall ?? 0.5) * wallLengthMm;
        doorGaps.push([atMm - widthMm / 2, atMm + widthMm / 2]);
      }
      if (!counted.has(o.id)) {
        counted.add(o.id);
        const named = openingNameKind(o, shapes);
        openingCounts[named] = (openingCounts[named] ?? 0) + 1;
      }
    }
    // A sloping or rounded top: the area under its line (beslut 3 dec), not length × height.
    const grossMm2 = hasShapedTop(face.wall)
      ? areaUnder(topEdge(wallTopOf(face.wall), wallLengthMm), face.fromMm, face.toMm)
      : lengthMm * heightMm;
    const hidden = faceHidden(face, objects, points, heightMm);
    const hiddenMm2 = Math.min(hidden.mm2, grossMm2 - openingsMm2);
    skirtingBehindMm += Math.min(hidden.skirtingMm, lengthMm);
    walledMm += lengthMm;
    const side = faceSide(face, points);
    const possible = subtractIntervals(face.fromMm, face.toMm, [...doorGaps, ...hidden.onFloor]);
    const excepted = !!face.wall.sides?.[side]?.noSkirting;
    const skirtingRuns = excepted ? [] : possible;
    if (excepted) skirtingExceptMm += intervalsLength(possible);
    skirtingRunMm += intervalsLength(skirtingRuns);
    faces.push({
      wallId: face.wall.id,
      lengthMm: Math.round(lengthMm),
      heightMm,
      grossSqm: sqm(grossMm2),
      openingsSqm: sqm(openingsMm2),
      behindObjectsSqm: sqm(Math.max(0, hiddenMm2)),
      netSqm: sqm(Math.max(0, grossMm2 - openingsMm2 - hiddenMm2)),
      side,
      skirtingRuns: skirtingRuns.map(([a, b]) => [Math.round(a), Math.round(b)] as [number, number]),
    });
  }

  const byDef = new Map<string, ObjectCount>();
  let drawers = 0;
  let spots = 0;
  let hearthSqm = 0;
  for (const o of objects) {
    if (points.length < 3 || !pointInPolygon(objectPlacement(o).center, points)) continue;
    if (goes(o)) {
      demolishedObjects++;
      continue;
    }
    const def = getObjectDef(o)!;
    drawers += drawersIn(o, def, shapes);
    if (def.id === 'spot_track') spots += trackSpots(objectSize(o).width, o.metadata?.spots);
    hearthSqm += hearthArea(o);
    const row = byDef.get(def.id) ?? { defId: def.id, nameKey: def.nameKey, name: def.name, category: def.category, count: 0 };
    row.count++;
    byDef.set(def.id, row);
  }

  const zones: ZoneTakeoff[] = [];
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s));
  for (const host of rooms) {
    for (const zone of host.floorZones ?? []) {
      const here = zoneRoomAreas(zone, [room]).find((z) => z.roomId === room.id);
      if (here) zones.push({ zoneId: zone.id, label: zone.label ?? null, material: zone.material ?? null, sqm: Math.round(here.m2 * 100) / 100 });
    }
  }

  const floorSqm = points.length >= 3 ? Math.round(polygonAreaM2(points) * 100) / 100 : 0;
  const sum = (key: keyof Pick<FaceTakeoff, 'grossSqm' | 'openingsSqm' | 'behindObjectsSqm' | 'netSqm'>) =>
    Math.round(faces.reduce((s, f) => s + f[key], 0) * 100) / 100;

  return {
    roomId: room.id,
    floorSqm,
    zones,
    floorOwnSqm: Math.max(0, Math.round((floorSqm - zones.reduce((s, z) => s + z.sqm, 0)) * 100) / 100),
    faces,
    wallGrossSqm: sum('grossSqm'),
    wallOpeningsSqm: sum('openingsSqm'),
    wallBehindObjectsSqm: sum('behindObjectsSqm'),
    wallNetSqm: sum('netSqm'),
    skirtingMm: skirtingSwitchedOff(room) ? 0 : Math.round(skirtingRunMm),
    skirtingBehindObjectsMm: Math.round(skirtingBehindMm),
    skirtingExceptMm: Math.round(skirtingExceptMm),
    skirtingOff: skirtingSwitchedOff(room),
    corniceMm: Math.round(walledMm),
    railingMm: Math.round(railingMm),
    openings: openingCounts,
    openingIds: [...counted],
    demolishedOpeningIds: [...demolishedOpenings],
    drawers,
    spots,
    hearthSqm: Math.round(hearthSqm * 100) / 100,
    demolition: { wallSqm: sqm(demolishedWallMm2), openings: demolishedOpenings.size, objects: demolishedObjects },
    objects: [...byDef.values()].sort((a, b) => a.category.localeCompare(b.category) || b.count - a.count),
  };
}

/** The drawers in a cabinet's front, as it is drawn (its own rows, or its chip's). */
function drawersIn(o: FloorMapShape, def: NonNullable<ReturnType<typeof getObjectDef>>, shapes: FloorMapShape[]): number {
  if (def.grammar?.kind !== 'cabinet') return 0;
  const size = objectSize(o);
  const dims = { w: size.width, d: size.height ?? def.dimensions.height };
  const ctx = { ...objectGrammarContext(o), keepsDoors: keepsDoors(o, shapes) };
  if (!frontIsChoice(def.grammar, dims, ctx)) return 0;
  return drawerCount(frontRowsOf(def.grammar, dims, ctx, frontHeightOf(def.grammar, dims.d, ctx)));
}
