/**
 * Lägg in där de hör hemma (dom 14 dec § 10.3 B, kort photo-fixtures-placed-by-relation): the fixed things the
 * photos saw go in by themselves where the drawing itself points out the place, never on a guessed spot. Three
 * relations held in both homes measured (Gotlandsgatan, hem A, 14 dec):
 *   - a hood the photos saw: over the hob or the stove; built into the wall cabinets when the row has them beside it,
 *     else on the wall (Carl 14 dec: both ways are common);
 *   - an oven the photos saw: under the hob, in the base unit there or in one the row gets for it (ovenInRow.ts), never
 *     in the air; under a stove none, for a stove has its own;
 *   - wall cabinets the photos saw: over the row of base units ("Överskåp över raden"), never over a window, a tall
 *     unit or the hob. How many is the row's, not the photo's: Gotlandsgatan's photos counted one of three.
 * A radiator under the window did not hold (hem A: the hall's radiator, no window), so it stays in the list.
 */
import type { FloorMapShape } from '../types';
import { getUnifiedObjectById } from '../objectLibrary';
import { execute, transaction } from '../editor/core/commands';
import { worldToMm } from '../editor/core/units';
import { buildObjectShape, getObjectDef, worldFromWallRelative } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { fillAboveSlots, isCooker } from '../editor/objects/fillRowAbove';
import { ovenRowUnit } from '../editor/objects/ovenInRow';
import { hasWallCabinetBeside, hoodSizeFor, plusSideOf, wallCabinetsOf, type UpperUnit } from '../editor/objects/hoodMount';
import { useFloorMapStore } from '../store';
import { familyOf } from './photoProposal';
import { fixturesToDraw, objectsInRoom } from './applyPhotoProposal';
import i18n from '@/i18n/config';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;
export interface RelationSpot {
  libraryId: 'range_hood' | 'oven' | 'wall_cabinet';
  rel: WallRel;
  width: number;
  depth: number;
  height: number;
  bottom: number;
  /** Set on the thing as it is put down (the hood's `hoodMount`). */
  metadata?: Record<string, unknown>;
}

const UPPER_FROM_MM = 1300;
const spanOf = (r: WallRel, width: number): [number, number] => [r.distanceFromWallStart, r.distanceFromWallStart + width];
const overlaps = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1;

/** The same face as `host` (`hostDepth` deep), for a thing `depth` deep: on the wall's − side the stored offset is the front edge. */
function onFaceOf(host: WallRel, hostDepth: number, from: number, width: number, depth: number): WallRel {
  const minus = host.perpendicularOffset + hostDepth / 2 < 0;
  return { ...host, distanceFromWallStart: from, width, depth, perpendicularOffset: minus ? host.perpendicularOffset + hostDepth - depth : host.perpendicularOffset };
}

function windowSpans(wallId: string, shapes: FloorMapShape[]): [number, number][] {
  const wall = shapes.find((s) => s.id === wallId);
  const c = wall?.coordinates as { x1: number; y1: number; x2: number; y2: number } | undefined;
  if (!c) return [];
  const L = worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1));
  return shapes
    .filter((o) => o.type === 'opening' && o.parentWallId === wallId && o.openingKind === 'window')
    .map((o) => {
      const half = Number((o.metadata as { widthMM?: number } | undefined)?.widthMM ?? 1000) / 2;
      const mid = (o.positionOnWall ?? 0.5) * L;
      return [mid - half, mid + half] as [number, number];
    });
}

/** The oven's place under a hob: in the base unit standing there, or in a new one in the row (ovenInRow.ts). */
function ovenUnderHob(hob: FloorMapShape, shapes: FloorMapShape[]): { rel: WallRel; bottom: number } | null {
  const hobRel = hob.wallRelative!;
  const hobSize = objectSize(hob);
  const def = getUnifiedObjectById('oven')!;
  const w = def.dimensions.width, d = def.dimensions.depth, h = def.dimensions.height;
  if (!hobSize) return null;
  const from = hobRel.distanceFromWallStart + (hobSize.width - w) / 2;
  const plus = (r: WallRel) => (r.perpendicularOffset ?? 0) >= 0;
  const under = shapes.filter((s) => {
    const r = s.wallRelative, size = objectSize(s);
    return s.id !== hob.id && !!r && !!size && r.wallId === hobRel.wallId && plus(r) === plus(hobRel) && (size.bottom ?? 0) < (hobSize.bottom ?? 900) && overlaps(spanOf(r, size.width), [from, from + w]);
  });
  if (!under.length) {
    // Nothing under the hob: the oven goes where a unit of the row would stand, and the row gives it that unit.
    const wall = shapes.find((s) => s.id === hobRel.wallId && s.type === 'wall');
    const rel = onFaceOf(hobRel, hobSize.depth ?? d, from, w, d);
    const at = wall ? worldFromWallRelative({ ...rel, height: h, elevationBottom: 0 }, wall) : null;
    if (!at) return null;
    const probe = buildObjectShape(def, at.center, at.rotation, hob.planId, { ...rel, height: h, elevationBottom: 0 }, 0);
    const fit = ovenRowUnit(probe, shapes);
    // The spot keeps the oven's back at the wall: the executor runs ovenRowUnit again when the oven is put down,
    // builds the unit and brings the front flush. Handing it fit.ovenRel moved both a second time, 50 mm out.
    return fit ? { rel, bottom: fit.ovenBottom } : null;
  }
  // One base unit under it, holding nothing: the oven goes in at its top, its front flush with the unit's.
  const unit = under.length === 1 ? under[0] : null;
  const size = unit ? objectSize(unit) : null;
  const holds = unit && shapes.some((s) => (s.metadata?.host as { id?: string } | undefined)?.id === unit.id);
  if (!unit || !size || holds || getObjectDef(unit)?.grammar?.kind !== 'cabinet' || (size.bottom ?? 0) > 50 || size.width < w - 1 || (size.height ?? 0) < h + 150) return null;
  const r = unit.wallRelative!;
  const ud = size.depth ?? d;
  const minus = r.perpendicularOffset + ud / 2 < 0;
  return {
    rel: { ...r, distanceFromWallStart: r.distanceFromWallStart + (size.width - w) / 2, perpendicularOffset: minus ? r.perpendicularOffset : r.perpendicularOffset + ud - d },
    bottom: (size.height ?? 0) - h,
  };
}

/** Where each seen fixture goes. Pure over the store: the button's count and the placing read the same list. */
export function spotsByRelation(room: FloorMapShape): RelationSpot[] {
  const shapes = useFloorMapStore.getState().shapes;
  const wanted = new Set(fixturesToDraw(room).map((t) => familyOf(t.libraryId)));
  if (!wanted.size) return [];
  const inRoom = objectsInRoom(room).filter((s) => s.wallRelative);
  // Where the cooking is: a hob in the worktop or a free-standing stove. The hood goes over either.
  const cooker = inRoom.find((s) => isCooker(s));
  const cookerRel = cooker?.wallRelative;
  const cookerSize = cooker ? objectSize(cooker) : null;
  const onCookerWall = cookerRel ? shapes.filter((s) => s.id !== cooker!.id && s.wallRelative?.wallId === cookerRel.wallId) : [];

  const hoodDef = getUnifiedObjectById('range_hood')!;
  const hoodW = hoodDef.dimensions.width;
  const hoodFrom = cookerRel && cookerSize ? cookerRel.distanceFromWallStart + (cookerSize.width - hoodW) / 2 : 0;
  const hoodSpan: [number, number] = [hoodFrom, hoodFrom + hoodW];
  const hoodWanted =
    !!cookerRel && wanted.has('range_hood') &&
    !onCookerWall.some((s) => (objectSize(s)?.bottom ?? 0) >= UPPER_FROM_MM && overlaps(spanOf(s.wallRelative!, objectSize(s)?.width ?? 0), hoodSpan));

  const cabinets: RelationSpot[] = [];
  if (wanted.has('wall_cabinet')) {
    const units = inRoom.filter((s) => getObjectDef(s)?.category === 'kitchen' && (objectSize(s)?.bottom ?? 0) < 50);
    const wallCab = getUnifiedObjectById('wall_cabinet')!;
    for (const wallId of new Set(units.map((u) => u.wallRelative!.wallId))) {
      const windows = windowSpans(wallId, shapes);
      for (const slot of fillAboveSlots(units.filter((u) => u.wallRelative!.wallId === wallId), shapes)) {
        const span = spanOf(slot.rel, slot.width);
        if (slot.defId !== 'wall_cabinet' || slot.bottom !== wallCab.wallBehavior.defaultElevationMM) continue;
        if (windows.some((w) => overlaps(w, span))) continue;
        if (cookerRel && cookerSize && cookerRel.wallId === wallId && overlaps(spanOf(cookerRel, cookerSize.width), span)) continue;
        if (hoodWanted && cookerRel!.wallId === wallId && overlaps(hoodSpan, span)) continue;
        cabinets.push({ libraryId: 'wall_cabinet', rel: slot.rel, width: span[1] - span[0], depth: slot.depth, height: slot.height, bottom: slot.bottom });
      }
    }
  }

  const out: RelationSpot[] = [];
  if (hoodWanted && cookerRel) {
    // With wall cabinets beside it (hung already, or going up now) it is built into the row; else on the wall.
    const plus = plusSideOf(cookerRel);
    const uppers: UpperUnit[] = [
      ...wallCabinetsOf(shapes),
      ...cabinets.map((c) => ({ wallId: c.rel.wallId, plusSide: plusSideOf(c.rel), from: c.rel.distanceFromWallStart, to: c.rel.distanceFromWallStart + c.width, height: c.height, depth: c.depth, bottom: c.bottom })),
    ];
    const mount = hasWallCabinetBeside(cookerRel.wallId, plus, hoodSpan, uppers) ? 'cabinet' : 'wall';
    const size = hoodSizeFor(mount, cookerRel.wallId, plus, hoodSpan, uppers);
    out.push({ libraryId: 'range_hood', rel: onFaceOf(cookerRel, cookerSize?.depth ?? 0, hoodFrom, hoodW, size.depth), width: hoodW, depth: size.depth, height: size.height, bottom: size.bottom, metadata: { hoodMount: mount } });
  }
  // An oven under the hob; a stove has its own, so none is offered there.
  if (cooker && getObjectDef(cooker)?.grammar?.kind === 'hob' && wanted.has('oven')) {
    const def = getUnifiedObjectById('oven')!;
    const spot = ovenUnderHob(cooker, shapes);
    if (spot) out.push({ libraryId: 'oven', rel: spot.rel, width: def.dimensions.width, depth: def.dimensions.depth, height: def.dimensions.height, bottom: spot.bottom });
  }
  return [...out, ...cabinets];
}

/** Place them in one step, with one Ångra. Returns how many went in. */
export function placeByRelation(room: FloorMapShape): number {
  const spots = spotsByRelation(room);
  if (!spots.length) return 0;
  return transaction(i18n.t('photos.placeByRelationUndo', 'Lägg in där de hör hemma'), () => {
    const shapes = useFloorMapStore.getState().shapes;
    let n = 0;
    for (const spot of spots) {
      const host = shapes.find((s) => s.id === spot.rel.wallId && s.type === 'wall');
      if (!host) continue;
      const rel: WallRel = { ...spot.rel, height: spot.height, elevationBottom: spot.bottom };
      const placed = worldFromWallRelative(rel, host);
      if (!placed) continue;
      const shape = execute('object.place', { definitionId: spot.libraryId, center: placed.center, rotation: placed.rotation, wallRelative: rel, metadata: spot.metadata });
      if (!shape) continue;
      const updates = objectSizeUpdates(shape, { width: spot.width, depth: spot.depth, height: spot.height, bottom: spot.bottom }, useFloorMapStore.getState().shapes, { along: 'start' });
      if (updates) execute('shape.update', { id: shape.id, updates });
      n++;
    }
    return n;
  });
}
