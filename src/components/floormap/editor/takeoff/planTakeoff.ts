/**
 * Mängder för hela planen (takeoff-from-the-drawing, våg 4): every room's
 * takeoff summed per sort, for a quote of the whole flat. The same counter as
 * the room panel (`roomTakeoff`, `worktopTakeoff`), so a sum is always the sum
 * of what each room says.
 *
 * A door between two rooms is in both rooms' lists (each paints round it); on
 * the plan it is one door, so openings are counted by id.
 *
 * Pure: shapes in, numbers out.
 */

import { chosenSkirting, sameSkirting, type RoomSkirting } from '../geometry/roomSurfaces';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import type { ObjectCategory } from '../../objectLibrary/types';
import { roomTakeoff } from './roomTakeoff';
import { worktopTakeoff } from './worktopTakeoff';
import { overlapExcessM2 } from '../../utils/roomOverlaps';
import { openingNameKind, type OpeningNameKind } from '../geometry/openingName';
import { sameTrimSort, trimSides, type TrimSort } from '../geometry/openingTrim';


export interface FloorByMaterial {
  /** The stored floor material (room or zone), null when none is chosen. */
  material: string | null;
  sqm: number;
}

export interface PlanObjectCount {
  defId: string;
  nameKey: string;
  name: string;
  category: ObjectCategory;
  count: number;
}

export interface PlanTakeoff {
  rooms: number;
  floorSqm: number;
  /** Floor two rooms both cover, already taken off `floorSqm` once (roomOverlaps). */
  overlapSqm: number;
  /** Floor per material, rooms' own floors and zones together; largest first. */
  floors: FloorByMaterial[];
  wallNetSqm: number;
  wallGrossSqm: number;
  skirtingMm: number;
  /**
   * Skirting per sort (domen 8 dec § 1): one row per choice, the rooms that have it, longest first; `skirting: null`
   * holds the rooms where nothing is chosen. Rooms switched off are not listed.
   */
  skirtings: { skirting: RoomSkirting | null; mm: number; roomIds: string[] }[];
  /** Foder per sort (domen 8 dec § 3), per wall side facing a room; longest first. */
  trims: { sort: TrimSort; mm: number; openingIds: string[] }[];
  corniceMm: number;
  railingMm: number;
  worktopMm: number;
  worktopPieces: number;
  splashbackMm: number;
  plinthMm: number;
  underLightMm: number;
  openings: Partial<Record<OpeningNameKind, number>>;
  objects: PlanObjectCount[];
  spots: number;
  hearthSqm: number;
  drawers: number;
  demolition: { wallSqm: number; openings: number; objects: number };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** The rooms of one plan (all plans when `planId` is null) that have an outline. */
export function planRooms(shapes: FloorMapShape[], planId: string | null): FloorMapShape[] {
  return shapes.filter(
    (s) =>
      s.type === 'room' &&
      (!planId || !s.planId || s.planId === planId) &&
      ((s.coordinates as PolygonCoordinates)?.points?.length ?? 0) >= 3,
  );
}

export function planTakeoff(shapes: FloorMapShape[], planId: string | null, defaultWallHeightMm: number): PlanTakeoff {
  const rooms = planRooms(shapes, planId);
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const floors = new Map<string | null, number>();
  const objects = new Map<string, PlanObjectCount>();
  const openingIds = new Set<string>();
  const goneOpeningIds = new Set<string>();
  const out: PlanTakeoff = {
    rooms: rooms.length,
    floorSqm: 0,
    overlapSqm: 0,
    floors: [],
    wallNetSqm: 0,
    wallGrossSqm: 0,
    skirtingMm: 0,
    skirtings: [],
    trims: [],
    corniceMm: 0,
    railingMm: 0,
    worktopMm: 0,
    worktopPieces: 0,
    splashbackMm: 0,
    plinthMm: 0,
    underLightMm: 0,
    openings: {},
    objects: [],
    spots: 0,
    hearthSqm: 0,
    drawers: 0,
    demolition: { wallSqm: 0, openings: 0, objects: 0 },
  };
  const addFloor = (material: string | null, sqm: number) => {
    if (sqm > 0) floors.set(material, (floors.get(material) ?? 0) + sqm);
  };

  for (const room of rooms) {
    const t = roomTakeoff(room, shapes, defaultWallHeightMm);
    out.floorSqm += t.floorSqm;
    addFloor(room.surfaceLabel ?? null, t.floorOwnSqm);
    for (const z of t.zones) addFloor(z.material, z.sqm);
    out.wallNetSqm += t.wallNetSqm;
    out.wallGrossSqm += t.wallGrossSqm;
    out.skirtingMm += t.skirtingMm;
    const chosen = chosenSkirting(room);
    if (!chosen || chosen.on) {
      const sort = out.skirtings.find((g) => sameSkirting(g.skirting, chosen));
      if (sort) {
        sort.mm += t.skirtingMm;
        sort.roomIds.push(room.id);
      } else out.skirtings.push({ skirting: chosen, mm: t.skirtingMm, roomIds: [room.id] });
    }
    out.corniceMm += t.corniceMm;
    out.railingMm += t.railingMm;
    out.spots += t.spots;
    out.hearthSqm += t.hearthSqm;
    out.drawers += t.drawers;
    out.demolition.wallSqm += t.demolition.wallSqm;
    out.demolition.objects += t.demolition.objects;
    t.openingIds.forEach((id) => openingIds.add(id));
    t.demolishedOpeningIds.forEach((id) => goneOpeningIds.add(id));
    for (const o of t.objects) {
      const row = objects.get(o.defId) ?? { ...o, count: 0 };
      row.count += o.count;
      objects.set(o.defId, row);
    }
    const kitchen = worktopTakeoff(room, shapes);
    if (kitchen) {
      out.worktopMm += kitchen.worktopMm;
      out.worktopPieces += kitchen.pieces;
      out.splashbackMm += kitchen.splashbackMm;
      out.plinthMm += kitchen.plinthMm;
      out.underLightMm += kitchen.underLightMm;
    }
  }

  for (const id of openingIds) {
    const o = byId.get(id);
    const kind = o ? openingNameKind(o, shapes) : 'door';
    out.openings[kind] = (out.openings[kind] ?? 0) + 1;
    if (!o || goneOpeningIds.has(id)) continue;
    for (const side of trimSides(o, shapes)) {
      const sort = out.trims.find((g) => sameTrimSort(g.sort, side.sort));
      if (sort) {
        sort.mm += side.lengthMM;
        if (!sort.openingIds.includes(id)) sort.openingIds.push(id);
      } else out.trims.push({ sort: side.sort, mm: side.lengthMM, openingIds: [id] });
    }
  }
  out.trims.sort((a, b) => b.mm - a.mm);
  out.demolition.openings = goneOpeningIds.size;
  out.overlapSqm = round2(overlapExcessM2(rooms));
  out.floorSqm = round2(Math.max(0, out.floorSqm - out.overlapSqm));
  out.wallNetSqm = round2(out.wallNetSqm);
  out.wallGrossSqm = round2(out.wallGrossSqm);
  out.demolition.wallSqm = round2(out.demolition.wallSqm);
  out.hearthSqm = round2(out.hearthSqm);
  out.floors = [...floors.entries()].map(([material, sqm]) => ({ material, sqm: round2(sqm) })).sort((a, b) => b.sqm - a.sqm);
  out.skirtings.sort((a, b) => (a.skirting ? 0 : 1) - (b.skirting ? 0 : 1) || b.mm - a.mm);
  out.objects = [...objects.values()].sort((a, b) => a.category.localeCompare(b.category) || b.count - a.count);
  return out;
}
