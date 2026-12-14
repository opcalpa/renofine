/**
 * Lägg in där de hör hemma (dom 14 dec § 10.3 B, kort photo-fixtures-placed-by-relation): the fixed things the
 * photos saw go in by themselves where the drawing itself points out the place, never on a guessed spot. Three
 * relations held in both homes measured (Gotlandsgatan, hem A, 14 dec):
 *   - a hood the photos saw: over the hob;
 *   - an oven the photos saw: under the hob, when nothing stands there;
 *   - wall cabinets the photos saw: over the row of base units ("Överskåp över raden"), never over a window, a tall
 *     unit or the hob. How many is the row's, not the photo's: Gotlandsgatan's photos counted one of three.
 * A radiator under the window did not hold (hem A: the hall's radiator, no window), so it stays in the list.
 */
import type { FloorMapShape } from '../types';
import { getUnifiedObjectById } from '../objectLibrary';
import { execute, transaction } from '../editor/core/commands';
import { worldToMm } from '../editor/core/units';
import { getObjectDef, worldFromWallRelative } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { fillAboveSlots } from '../editor/objects/fillRowAbove';
import { useFloorMapStore } from '../store';
import { familyOf } from './photoProposal';
import { fixturesToDraw, objectsInRoom } from './applyPhotoProposal';
import i18n from '@/i18n/config';

type WallRel = NonNullable<FloorMapShape['wallRelative']>;
export interface RelationSpot { libraryId: 'range_hood' | 'oven' | 'wall_cabinet'; rel: WallRel; width: number; depth: number; height: number; bottom: number }

const UPPER_FROM_MM = 1300;
const uid = (s: FloorMapShape) => (s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId ?? '';
const spanOf = (r: WallRel): [number, number] => [r.distanceFromWallStart, r.distanceFromWallStart + r.width];
const overlaps = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1;

/** The same face as `host`, for a thing `depth` deep: on the wall's − side the stored offset is the front edge. */
function onFaceOf(host: WallRel, from: number, width: number, depth: number): WallRel {
  const minus = host.perpendicularOffset + host.depth / 2 < 0;
  return { ...host, distanceFromWallStart: from, width, depth, perpendicularOffset: minus ? host.perpendicularOffset + host.depth - depth : host.perpendicularOffset };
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

/** Where each seen fixture goes. Pure over the store: the button's count and the placing read the same list. */
export function spotsByRelation(room: FloorMapShape): RelationSpot[] {
  const shapes = useFloorMapStore.getState().shapes;
  const wanted = new Set(fixturesToDraw(room).map((t) => familyOf(t.libraryId)));
  if (!wanted.size) return [];
  const inRoom = objectsInRoom(room).filter((s) => s.wallRelative);
  const hob = inRoom.find((s) => familyOf(uid(s)) === 'cooktop');
  const out: RelationSpot[] = [];
  const hobRel = hob?.wallRelative;
  const onHobWall = hobRel ? shapes.filter((s) => s.id !== hob!.id && s.wallRelative?.wallId === hobRel.wallId) : [];

  if (hobRel && wanted.has('range_hood')) {
    const def = getUnifiedObjectById('range_hood')!;
    const w = def.dimensions.width, d = def.dimensions.depth;
    const from = hobRel.distanceFromWallStart + (hobRel.width - w) / 2;
    const taken = onHobWall.some((s) => (objectSize(s)?.bottom ?? 0) >= UPPER_FROM_MM && overlaps(spanOf(s.wallRelative!), [from, from + w]));
    if (!taken) out.push({ libraryId: 'range_hood', rel: onFaceOf(hobRel, from, w, d), width: w, depth: d, height: def.dimensions.height, bottom: def.wallBehavior.defaultElevationMM ?? 1500 });
  }
  const hobBottom = hob ? objectSize(hob)?.bottom ?? 900 : 0;
  if (hobRel && wanted.has('oven') && hobBottom >= 600) {
    const def = getUnifiedObjectById('oven')!;
    const w = def.dimensions.width, d = def.dimensions.depth;
    const from = hobRel.distanceFromWallStart + (hobRel.width - w) / 2;
    const taken = onHobWall.some((s) => (objectSize(s)?.bottom ?? 0) < hobBottom && overlaps(spanOf(s.wallRelative!), [from, from + w]));
    const bottom = Math.max(0, hobBottom - def.dimensions.height);
    if (!taken) out.push({ libraryId: 'oven', rel: onFaceOf(hobRel, from, w, d), width: w, depth: d, height: def.dimensions.height, bottom });
  }
  if (wanted.has('wall_cabinet')) {
    const units = inRoom.filter((s) => getObjectDef(s)?.category === 'kitchen' && (objectSize(s)?.bottom ?? 0) < 50);
    const hood = out.find((s) => s.libraryId === 'range_hood');
    const wallCab = getUnifiedObjectById('wall_cabinet')!;
    for (const wallId of new Set(units.map((u) => u.wallRelative!.wallId))) {
      const windows = windowSpans(wallId, shapes);
      for (const slot of fillAboveSlots(units.filter((u) => u.wallRelative!.wallId === wallId), shapes)) {
        const span = spanOf(slot.rel);
        if (slot.defId !== 'wall_cabinet' || slot.bottom !== wallCab.wallBehavior.defaultElevationMM) continue;
        if (windows.some((w) => overlaps(w, span))) continue;
        if (hobRel && hobRel.wallId === wallId && overlaps(spanOf(hobRel), span)) continue;
        if (hood && hood.rel.wallId === wallId && overlaps(spanOf(hood.rel), span)) continue;
        out.push({ libraryId: 'wall_cabinet', rel: slot.rel, width: span[1] - span[0], depth: slot.depth, height: slot.height, bottom: slot.bottom });
      }
    }
  }
  return out;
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
      const shape = execute('object.place', { definitionId: spot.libraryId, center: placed.center, rotation: placed.rotation, wallRelative: rel });
      if (!shape) continue;
      const updates = objectSizeUpdates(shape, { width: spot.width, depth: spot.depth, height: spot.height, bottom: spot.bottom }, useFloorMapStore.getState().shapes, { along: 'start' });
      if (updates) execute('shape.update', { id: shape.id, updates });
      n++;
    }
    return n;
  });
}
