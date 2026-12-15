/**
 * Foton fyller rummet: the rows the owner kept are drawn into the plan with the same commands the
 * room's panels use by hand, in ONE undo step. Floor, walls and ceiling mirror into the rooms row
 * like a pick in the panel; fronts and worktop go on the room's cabinets; furniture is a library
 * object placed in a row in the middle of the room, marked as from a photo, to be moved on the desktop.
 */
import i18n from '@/i18n/config';
import { roundFormUpdates } from '../editor/objects/objectSize';
import { execute, transaction } from '../editor/core/commands';
import { takeBackPreview } from '../editor/core/executor';
import { ceilingOf } from '../editor/geometry/roomSurfaces';
import { pointInPolygon } from '../editor/geometry/pointInPolygon';
import { ceilingSpecFields } from '../editor/sync/roomSurfaceMirror';
import { roomPolygonMetrics, wallsAroundRoom } from '../editor/sync/roomDrawnMetrics';
import { WALL_BAND_MATERIALS, partRoomId, wallSideOf, withSideFinish } from '../editor/geometry/wallSides';
import { getAdminDefaults } from '../canvas/constants';
import type { PlanRoomForPhotos } from '../../../../supabase/functions/_shared/roomPhotos';
import { getUnifiedObjectById } from '../objectLibrary';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { polygonAreaM2, polygonCentroid } from '../utils/floorZones';
import { resolveFloorPattern } from '../canvas/utils/surfacePatterns';
import { floorFinishUpdates, floorMaterialLabel, saveRoomFinishToDb } from '../utils/roomFinish';
import { familyOf, near, oncePerLibraryId, partsOf, rowsToApply, stillToDraw, type PhotoRow, type RoomProposal, type SeenConnection } from './photoProposal';
import { wallKindOf } from '../utils/wallKind';

type Pt = { x: number; y: number };

const roomPoints = (room: FloorMapShape): Pt[] => (room.coordinates as { points?: Pt[] } | undefined)?.points ?? [];
const unifiedId = (s: FloorMapShape) => (s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId;
const centerOf = (s: FloorMapShape): Pt => {
  const m = s.metadata as { placementX?: number; placementY?: number } | undefined;
  return { x: m?.placementX ?? 0, y: m?.placementY ?? 0 };
};

/** The plan's rooms on the current plan, by name: what the photos are matched against. */
export function planRoomsForPhotos(): FloorMapShape[] {
  const { shapes, currentPlanId } = useFloorMapStore.getState();
  return shapes.filter((s) => s.type === 'room' && !!s.name?.trim() && (!currentPlanId || s.planId === currentPlanId));
}

/** The library objects standing in a room, counted by id. */
export function objectsInRoom(room: FloorMapShape): FloorMapShape[] {
  const poly = roomPoints(room);
  if (poly.length < 3) return [];
  return useFloorMapStore.getState().shapes.filter((s) => s.planId === room.planId && !!unifiedId(s) && pointInPolygon(centerOf(s), poly));
}

/** What the room has of each thing: drawn in it, or waiting in its list from photos (one bed, not two). */
export function drawnCounts(room: FloorMapShape): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of objectsInRoom(room)) {
    const id = unifiedId(s)!;
    out[id] = (out[id] ?? 0) + 1;
  }
  for (const thing of photoThings(freshRoom(room))) out[thing.libraryId] = Math.max(out[thing.libraryId] ?? 0, thing.count);
  return out;
}

/**
 * Furniture the photos saw (beslut 27 nov § 5): a photo tells what is there, never where it stands or which way it
 * faces, so it is not drawn on a guessed spot. It waits in the room's list until it is set out or struck.
 */
export interface PhotoThing {
  libraryId: string;
  count: number;
  /** The colour the reading named for it ("teak", "beige"), given to it when it is set out. */
  hex?: string;
}

export function photoThings(room: FloorMapShape): PhotoThing[] {
  const list = (room.metadata as { photoThings?: PhotoThing[] } | undefined)?.photoThings;
  return Array.isArray(list) ? list : [];
}

/** What is still to set out: the list less what now stands in the room. Shrinks by itself as things are placed. */
export function thingsToSetOut(room: FloorMapShape): PhotoThing[] {
  const there: Record<string, number> = {};
  for (const s of objectsInRoom(room)) there[unifiedId(s)!] = (there[unifiedId(s)!] ?? 0) + 1;
  return photoThings(room)
    .map((t) => ({ ...t, count: t.count - (there[t.libraryId] ?? 0) }))
    .filter((t) => t.count > 0);
}

/**
 * Fixed things the photos saw (an oven, a shower, a radiator): never placed from a photo, a fixture on a guessed spot is
 * worse than one drawn by hand (photoProposal.ts). The flow says "Sågs, ritas på datorn", so the room keeps the list and
 * the desktop's panel offers each until the room has it (kort photos-fixtures-to-desktop-2026-12-14).
 */
export function photoFixtures(room: FloorMapShape): PhotoThing[] {
  const list = (room.metadata as { photoFixtures?: PhotoThing[] } | undefined)?.photoFixtures;
  return Array.isArray(list) ? list : [];
}

/** The fixtures still to draw: the room's list less what stands in the room, counted by family (a wc is a toilet). */
export function fixturesToDraw(room: FloorMapShape): PhotoThing[] {
  const there: Record<string, number> = {};
  for (const s of objectsInRoom(room)) there[unifiedId(s)!] = (there[unifiedId(s)!] ?? 0) + 1;
  // A stove seen where the plan has the hob: the oven is what is left to draw (stillToDraw).
  // A stove and an oven both seen leave one oven, never two rows of it.
  return oncePerLibraryId(photoFixtures(room).flatMap((t) => stillToDraw(t.libraryId, t.count, there)));
}

/** Struck from the fixtures to draw: not in this room after all, or not wanted in the plan. */
export function strikePhotoFixture(room: FloorMapShape, libraryId: string): void {
  const now = freshRoom(room);
  // Striking the oven left of a seen stove strikes the stove: it is the one row it was offered as.
  const left = photoFixtures(now).filter((t) => t.libraryId !== libraryId && !partsOf(t.libraryId).includes(libraryId));
  execute('shape.update', { id: room.id, updates: { metadata: { ...now.metadata, photoFixtures: left.length ? left : undefined } } });
}

/** Struck from the list: it is not in the room after all (a photo in the wrong room's group). */
export function strikePhotoThing(room: FloorMapShape, libraryId: string): void {
  const now = freshRoom(room);
  const left = photoThings(now).filter((t) => t.libraryId !== libraryId);
  execute('shape.update', { id: room.id, updates: { metadata: { ...now.metadata, photoThings: left.length ? left : undefined } } });
}

/** What the plan holds per room, as the model is told: name, area, a floor already set, what stands there. */
export function planRoomsForPrompt(rooms: FloorMapShape[]): PlanRoomForPhotos[] {
  return rooms.map((room) => {
    const names = new Map<string, number>();
    for (const s of objectsInRoom(room)) {
      const def = getUnifiedObjectById(unifiedId(s)!);
      const name = (def ? def.name : s.name ?? '').toLowerCase();
      if (name) names.set(name, (names.get(name) ?? 0) + 1);
    }
    return {
      name: room.name!.trim(),
      areaM2: roomPolygonMetrics(roomPoints(room)).areaSqM,
      ...(room.surfaceLabel ? { floor: room.surfaceLabel } : {}),
      drawn: [...names].map(([n, c]) => (c > 1 ? `${c} ${n}` : n)),
    };
  });
}

const isCabinet = (id: string | undefined) => !!id && /cabinet/.test(id);
const isBaseUnit = (id: string | undefined) => id === 'base_cabinet';

/** Draw the kept rows into the room. Returns how many things changed, for the "klart" line. */
/** The seen connections the plan does not have yet: a glass wall or a balcony door on the room's walls. */
export function missingConnections(room: FloorMapShape, seen: SeenConnection[]): SeenConnection[] {
  const shapes = useFloorMapStore.getState().shapes;
  const walls = wallsAroundRoom(room, shapes);
  const wallIds = new Set(walls.map((w) => w.id));
  const hasGlass = walls.some((w) => wallKindOf(w) === 'glass');
  const hasBalconyDoor = shapes.some((s) => s.openingKind === 'balcony_door' && wallIds.has(s.parentWallId ?? ''));
  const already = new Set(photoReminders(room).map((r) => `${r.kind}:${r.toRoom}`));
  return seen.filter((c) => !(c.kind === 'glass_partition' ? hasGlass : hasBalconyDoor) && !already.has(`${c.kind}:${c.toRoom}`));
}

/**
 * The drawn tables and rugs the photos call round but the plan has square (photos-correct-the-plan, Gotlandsgatan's
 * dining table): one question each, by the photo it shows in. A yes sets Form Rund, the size stays.
 */
export function squareButSeenRound(room: FloorMapShape, seen: { libraryId: string; photo: number }[]): { shape: FloorMapShape; photo: number }[] {
  return objectsInRoom(room).flatMap((shape) => {
    const s = seen.find((r) => r.libraryId === unifiedId(shape));
    return s && shape.metadata?.form !== 'round' ? [{ shape, photo: s.photo }] : [];
  });
}

/**
 * The plan's door the photos show as an open way (openSeen): asked "Fotot visar en öppning utan dörr mot Hall", a
 * yes makes it an opening as the menu's Byt mot does. Only when exactly one door joins the two rooms, so the
 * question is about the door the photo shows and not a guess among several.
 */
export function doorsSeenOpen(room: FloorMapShape, seen: RoomProposal['openSeen']): { shape: FloorMapShape; toRoom: string; where: string; photo: number }[] {
  const shapes = useFloorMapStore.getState().shapes;
  const here = new Set(wallsAroundRoom(room, shapes).map((w) => w.id));
  return seen.flatMap((s) => {
    const other = shapes.find((x) => x.type === 'room' && x.id !== room.id && x.planId === room.planId && (x.name ?? '').toLowerCase() === s.toRoom.toLowerCase());
    if (!other) return [];
    const there = new Set(wallsAroundRoom(other, shapes).map((w) => w.id));
    const between = shapes.filter((o) => o.type === 'opening' && here.has(o.parentWallId ?? '') && there.has(o.parentWallId ?? '') && o.openingKind !== 'window' && o.openingKind !== 'niche');
    const door = between.length === 1 && (between[0].openingKind ?? 'door') !== 'passage' && between[0].openingKind !== 'balcony_door' ? between[0] : null;
    return door ? [{ shape: door, toRoom: other.name ?? s.toRoom, where: s.where, photo: s.photo }] : [];
  });
}

/** What the photos saw that is to be drawn by hand on the desktop, kept on the room until it is. */
export function photoReminders(room: FloorMapShape): SeenConnection[] {
  const r = (room.metadata as { photoReminders?: SeenConnection[] } | undefined)?.photoReminders;
  return Array.isArray(r) ? r : [];
}

/** The room as the store holds it now: several updates in one step must not write over each other. */
const freshRoom = (room: FloorMapShape) => useFloorMapStore.getState().shapes.find((s) => s.id === room.id) ?? room;

export function setPhotoReminders(room: FloorMapShape, reminders: SeenConnection[]) {
  const now = freshRoom(room);
  execute('shape.update', { id: room.id, updates: { metadata: { ...now.metadata, photoReminders: reminders.length ? reminders : undefined } } });
}

/**
 * The rows held against what the plan SHOWS in the room (Carl 26–27 nov: the same photos again must not redo or undo the
 * work, and a floor the plan does not show must not count as there). A surface that already looks as the photos saw it
 * stays a row, unticked and marked as already there, so it can still be changed; a row that would change what is there
 * says what is there today. The floor shown is a zone's when one covers the room (an import's), else the room's own.
 */
export function againstTheRoom(rows: PhotoRow[], room: FloorMapShape | undefined): PhotoRow[] {
  if (!room) return rows;
  const now = freshRoom(room);
  const roomM2 = polygonAreaM2(roomPoints(now));
  const cover = (now.floorZones ?? []).find((z) => roomM2 > 0 && polygonAreaM2(z.points) >= 0.9 * roomM2);
  const floorShown = cover?.material ? { material: cover.material, hex: cover.tint ?? null, herringbone: cover.pattern === 'herringbone' } : now.surfaceLabel ? { material: now.surfaceLabel, hex: now.surfaceTint ?? null, herringbone: now.surfacePattern === 'herringbone' } : null;
  return rows.map((row) => {
    let had: { material?: string | null; hex?: string | null; herringbone?: boolean } | null = null;
    if (row.kind === 'floor') had = floorShown;
    else if (row.kind === 'walls') had = now.wallSurfaceColor ? { hex: now.wallSurfaceColor } : null;
    else if (row.kind === 'ceiling') had = ceilingOf(now).color ? { hex: ceilingOf(now).color } : null;
    if (!had) return row;
    const sameMaterial = row.kind !== 'floor' || (had.material === row.floorMaterial && !!row.herringbone === !!had.herringbone);
    if (sameMaterial && (!row.hex || near(had.hex, row.hex))) return { ...row, same: true, keep: false };
    const label = row.kind === 'floor' && had.material !== row.floorMaterial ? floorMaterialLabelText(had.material) : undefined;
    return { ...row, before: { label, hex: had.hex } };
  });
}

const floorMaterialLabelText = (material: string | null | undefined): string | undefined => {
  const m = floorMaterialLabel(material);
  return m ? i18n.t(m.key, m.fallback) : material ?? undefined;
};

const PREVIEW = 'room-photos-preview';

/**
 * The rows drawn into the plan while they are confirmed (Carl 26 nov: see what you accept as you accept it).
 * One step, replaced on every change and taken back unseen: it never reaches the rooms row or ⌘Z.
 */
export function previewPhotoRows(room: FloorMapShape, rows: PhotoRow[]): boolean {
  takeBackPreview(PREVIEW);
  return applyPhotoRows(room, rows, [], { preview: true }) > 0;
}

/** The preview out of the plan again: the room as it was before the photos. */
export function takeBackPhotoPreview(): void {
  takeBackPreview(PREVIEW);
}

export function applyPhotoRows(room: FloorMapShape, rows: PhotoRow[], reminders: SeenConnection[] = [], opts: { preview?: boolean; fixtures?: PhotoThing[]; round?: string[]; open?: string[] } = {}): number {
  const kept = rowsToApply(rows);
  const fixtures = opts.preview ? [] : opts.fixtures ?? [];
  const round = opts.preview ? [] : opts.round ?? [];
  const open = opts.preview ? [] : opts.open ?? [];
  if (!kept.length && !reminders.length && !fixtures.length && !round.length && !open.length) return 0;
  const mirror = (finish: Parameters<typeof saveRoomFinishToDb>[1]) => {
    if (room.roomId && !opts.preview) void saveRoomFinishToDb(room.roomId, finish);
  };
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: room.id, updates });

  return transaction(opts.preview ? PREVIEW : i18n.t('photos.undoLabel', 'Foton fyller rummet'), () => {
    let changed = 0;
    // "Göra matbordet runt?" answered yes: Form Rund, as the Form row sets it.
    for (const id of round) {
      const shape = useFloorMapStore.getState().shapes.find((x) => x.id === id);
      if (!shape) continue;
      execute('shape.update', { id, updates: roundFormUpdates(shape, useFloorMapStore.getState().shapes) });
      changed++;
    }
    // "Fotot visar en öppning utan dörr" answered yes: the door becomes an opening, as Byt mot → Öppning does.
    for (const id of open) {
      if (!useFloorMapStore.getState().shapes.some((x) => x.id === id)) continue;
      execute('opening.setKind', { id, kind: 'passage' });
      changed++;
    }
    if (reminders.length) {
      setPhotoReminders(room, [...photoReminders(freshRoom(room)), ...reminders]);
      changed += reminders.length;
    }
    // Kept for the desktop, not counted as filled in: nothing is drawn yet.
    if (fixtures.length) {
      const now = freshRoom(room);
      const list = new Map(photoFixtures(now).map((t) => [familyOf(t.libraryId), t]));
      for (const f of fixtures) list.set(familyOf(f.libraryId), { libraryId: f.libraryId, count: Math.max(f.count, list.get(familyOf(f.libraryId))?.count ?? 0) });
      execute('shape.update', { id: room.id, updates: { metadata: { ...now.metadata, photoFixtures: [...list.values()] } } });
    }
    // A floor or paint from the photos must show, as a pick in the room panel does: "Ytor & färg" turns on.
    const store = useFloorMapStore.getState();
    if (kept.some((r) => r.kind !== 'item') && store.projectSettings.hiddenObjectCategories.includes('surface')) {
      store.toggleObjectCategory('surface');
    }
    const inRoom = objectsInRoom(room);
    const furniture: PhotoRow[] = [];
    for (const row of kept) {
      if (row.kind === 'floor' && row.floorMaterial) {
        // A zone over (nearly) the whole room is the room's floor, drawn on top of it (an import's): it takes
        // the photos' floor too, or the plan goes on showing the old one (Rum 4's klinker, Carl 26 nov).
        const roomM2 = polygonAreaM2(roomPoints(room));
        const pattern = row.herringbone ? 'herringbone' : resolveFloorPattern(row.floorMaterial);
        const zones = (freshRoom(room).floorZones ?? []).map((zn) =>
          roomM2 > 0 && polygonAreaM2(zn.points) >= 0.9 * roomM2
            ? { ...zn, material: row.floorMaterial, pattern, tint: row.hex ?? zn.tint, layout: null, paint: null }
            : zn,
        );
        update({
          ...floorFinishUpdates(row.floorMaterial),
          floorLayout: null,
          floorPaint: null,
          ...(row.hex ? { surfaceTint: row.hex } : {}),
          ...(row.herringbone ? { surfacePattern: 'herringbone' } : {}),
          ...(freshRoom(room).floorZones?.length ? { floorZones: zones } : {}),
        });
        mirror({ floor: { material: row.floorMaterial, specification: row.herringbone ? 'fiskben' : undefined, layout: undefined, color_hex: row.hex ?? undefined, color_paint: undefined } });
        changed++;
      } else if (row.kind === 'walls' && row.hex) {
        update({ wallSurfaceColor: row.hex, wallPaint: null });
        mirror({ wallColor: row.hex, wallPaint: null });
        changed++;
      } else if (row.kind === 'tiles' && row.bandMaterial) {
        // The band on every wall face toward the room, as Väggdetaljer sets it: to the wall's top when it is
        // tiled to the ceiling, else the material's standard height (a photo gives no millimetres).
        const preset = WALL_BAND_MATERIALS.find((m) => m.value === row.bandMaterial);
        const shapes = useFloorMapStore.getState().shapes;
        const mid = polygonCentroid(roomPoints(room));
        for (const wall of wallsAroundRoom(room, shapes)) {
          const side = wallSideOf(wall, mid);
          const heightMM = row.bandFull ? wall.heightMM ?? getAdminDefaults().wallHeightMM : row.bandMaterial === 'panel' ? preset?.heightMM ?? 1200 : 1200;
          const lower = { material: row.bandMaterial, heightMM, color: row.hex ?? null };
          execute('shape.update', { id: wall.id, updates: { sides: withSideFinish(wall, side, { lower }, partRoomId(wall, side, room.id, shapes, room.planId ?? null)) } });
        }
        changed++;
      } else if (row.kind === 'ceiling' && row.hex) {
        const now = freshRoom(room);
        const next = { ...ceilingOf(now), color: row.hex, paint: null };
        update({ metadata: { ...now.metadata, ceiling: next } });
        mirror({ ceiling: ceilingSpecFields(next) });
        changed++;
      } else if (row.kind === 'fronts' && row.hex) {
        for (const s of inRoom.filter((x) => isCabinet(unifiedId(x)))) {
          execute('shape.update', { id: s.id, updates: { color: row.hex, metadata: { ...s.metadata, paint: undefined, finishColor: undefined } } });
        }
        changed++;
      } else if (row.kind === 'worktop' && row.worktopMaterial) {
        for (const s of inRoom.filter((x) => isBaseUnit(unifiedId(x)))) {
          const worktop = { ...((s.metadata as { worktop?: object } | undefined)?.worktop ?? {}), material: row.worktopMaterial, ...(row.hex ? { color: row.hex } : {}) };
          execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, worktop } } });
        }
        changed++;
      } else if (row.kind === 'item' && row.libraryId && row.count) {
        furniture.push(row);
      }
    }

    // Furniture to the room's list, not onto a guessed spot (beslut 27 nov § 5): set out by hand on the desktop.
    if (furniture.length) {
      const now = freshRoom(room);
      const list = new Map(photoThings(now).map((t) => [t.libraryId, t]));
      for (const row of furniture) {
        const was = list.get(row.libraryId!);
        list.set(row.libraryId!, { libraryId: row.libraryId!, count: (was?.count ?? 0) + (row.count ?? 1), ...((row.hex ?? was?.hex) ? { hex: row.hex ?? was?.hex } : {}) });
      }
      update({ metadata: { ...now.metadata, photoThings: [...list.values()] } });
      changed += furniture.length;
    }

    return changed;
  });
}
