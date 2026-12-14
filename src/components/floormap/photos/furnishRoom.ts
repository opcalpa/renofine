/**
 * Möblerat förslag in the plan: the room's list from the photos is stood out by `furnishLayout`, through the same
 * placement as a library drop (wall snap, room link), one Ångra step per room. Each piece is marked as from the
 * photos, so the room panel can select them or take them all away again.
 */
import i18n from '@/i18n/config';
import { execute, transaction } from '../editor/core/commands';
import { mmToWorld, worldToMm } from '../editor/core/units';
import { openingPlacement } from '../editor/geometry/openingGeometry';
import { wallsAroundRoom } from '../editor/sync/roomDrawnMetrics';
import { objectDimensionsMM, objectPlacement } from '../editor/objects/objectModel';
import { computeObjectPlacement, placeObjectWithLinkage } from '../editor/objects/placeObject';
import { getUnifiedObjectById } from '../objectLibrary';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { objectsInRoom, thingsToSetOut } from './applyPhotoProposal';
import { furnishLayout, openStretches, roleOf, type FurnishOpening, type FurnishThing, type Pt } from './furnishLayout';
import { libraryIdOf } from './photoProposal';

export const FROM_PHOTOS = 'room-photos';

/** One of each per room, whatever the photos counted; the rest as many as they saw. */
const ONE_PER_ROOM = new Set(['bed', 'sofa', 'coffee', 'dining', 'tv', 'desk']);

const toMm = (p: Pt): Pt => ({ x: worldToMm(p.x), y: worldToMm(p.y) });

function boxMm(s: FloorMapShape): Pt[] | null {
  const dims = objectDimensionsMM(s);
  if (!dims) return null;
  const { center, rotation } = objectPlacement(s);
  const c = toMm(center);
  const r = (rotation * Math.PI) / 180;
  const u = { x: Math.cos(r), y: Math.sin(r) };
  const n = { x: -u.y, y: u.x };
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({
    x: c.x + (u.x * a * dims.width) / 2 + (n.x * b * dims.depth) / 2,
    y: c.y + (u.y * a * dims.width) / 2 + (n.y * b * dims.depth) / 2,
  }));
}

/** The pieces the photos stood out in this room. */
export function furnishedFromPhotos(room: FloorMapShape): FloorMapShape[] {
  return objectsInRoom(room).filter((s) => (s.metadata as { source?: string } | undefined)?.source === FROM_PHOTOS);
}

/** Stand out what the photos saw and the room does not have yet. Returns how many were placed. */
export function furnishFromPhotos(given: FloorMapShape): number {
  const { shapes } = useFloorMapStore.getState();
  // As the store holds it now: the rows just confirmed wrote the room's list.
  const room = shapes.find((s) => s.id === given.id) ?? given;
  const points = ((room.coordinates as { points?: Pt[] } | undefined)?.points ?? []).map(toMm);
  if (points.length < 3) return 0;
  const around = wallsAroundRoom(room, shapes);
  const walls = new Set(around.map((w) => w.id));
  const planWalls = shapes
    .filter((w) => w.type === 'wall' && (!room.planId || !w.planId || w.planId === room.planId))
    .flatMap((w) => {
      const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
      return typeof c?.x1 === 'number' ? [{ a: toMm({ x: c.x1, y: c.y1! }), b: toMm({ x: c.x2!, y: c.y2! }), half: (w.thicknessMM ?? 100) / 2 }] : [];
    });
  const openings: FurnishOpening[] = planWalls.length ? openStretches(points, planWalls) : [];
  for (const o of shapes.filter((s) => s.type === 'opening' && s.parentWallId && walls.has(s.parentWallId))) {
    const wall = shapes.find((w) => w.id === o.parentWallId)!;
    const at = openingPlacement(o, wall);
    if (at) openings.push({ a: toMm(at.edgeStart), b: toMm(at.edgeEnd), kind: o.openingKind === 'window' ? 'window' : 'door' });
  }
  const taken = objectsInRoom(room).map(boxMm).filter((b): b is Pt[] => !!b);
  const things: FurnishThing[] = [];
  const hexOf = new Map<string, string>();
  for (const t of thingsToSetOut(room)) {
    if (t.hex) hexOf.set(libraryIdOf(t.libraryId), t.hex);
    const id = libraryIdOf(t.libraryId);
    const role = roleOf(id);
    const def = getUnifiedObjectById(id);
    if (!role || !def) continue;
    const n = ONE_PER_ROOM.has(role) ? Math.min(1, t.count) : t.count;
    for (let i = 0; i < n; i++) things.push({ libraryId: id, width: def.dimensions.width, depth: def.dimensions.depth });
  }
  if (!things.length) return 0;
  // A desk already in the room takes the chair the photos saw (kort furnish-desk-chair-small-table).
  const deskShape = objectsInRoom(room).find((s) => roleOf(libraryIdOf((s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId ?? '')) === 'desk');
  const places = furnishLayout(points, openings, taken, things, deskShape ? boxMm(deskShape) : null);
  if (!places.length) return 0;
  // Placing selects what is placed: the selection is given back, or the room's panel (and the photo card in it) closes.
  const selected = useFloorMapStore.getState().selectedShapeIds;
  const n = transaction(i18n.t('photos.furnishStep', 'Möblera {{room}} ur fotona', { room: room.name ?? '' }), () => {
    let placed = 0;
    for (const p of places) {
      const center = { x: mmToWorld(p.center.x), y: mmToWorld(p.center.y) };
      // Against a wall the plan has: attached to it, as a drop there is. A room drawn without walls keeps the layout's turn.
      const snapped = p.againstWall ? computeObjectPlacement(p.libraryId, center) : null;
      const placement = snapped?.wallRelative ? snapped : { center, rotation: p.rotation, wallRelative: null };
      const shape = placeObjectWithLinkage(p.libraryId, placement);
      if (!shape) continue;
      // The colour the photos named (teak, beige) as the object's own colour, as a pick in Utseende would be.
      const hex = hexOf.get(p.libraryId);
      execute('shape.update', { id: shape.id, updates: { ...(hex ? { color: hex } : {}), metadata: { ...shape.metadata, source: FROM_PHOTOS } } });
      placed++;
    }
    return placed;
  });
  useFloorMapStore.getState().setSelectedShapeIds(selected);
  return n;
}

/** Ta bort möbleringen: what the photos stood out in the room goes, one Ångra step; the list keeps them. */
export function unfurnish(room: FloorMapShape): void {
  const ids = furnishedFromPhotos(room).map((s) => s.id);
  if (!ids.length) return;
  // The room stays selected: its panel, where the list now waits, stays open.
  const selected = useFloorMapStore.getState().selectedShapeIds.filter((id) => !ids.includes(id));
  transaction(i18n.t('photos.unfurnishStep', 'Ta bort möbleringen'), () => execute('shape.delete', { ids }));
  useFloorMapStore.getState().setSelectedShapeIds(selected);
}
