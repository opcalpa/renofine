/**
 * Foton fyller rummet: the rows the owner kept are drawn into the plan with the same commands the
 * room's panels use by hand, in ONE undo step. Floor, walls and ceiling mirror into the rooms row
 * like a pick in the panel; fronts and worktop go on the room's cabinets; furniture is a library
 * object placed in a row in the middle of the room, marked as from a photo, to be moved on the desktop.
 */
import i18n from '@/i18n/config';
import { execute, transaction } from '../editor/core/commands';
import { takeBackPreview } from '../editor/core/executor';
import { worldPerMm } from '../editor/core/units';
import { buildObjectShape } from '../editor/objects/objectModel';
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
import { furnitureRows, near, rowsToApply, type PhotoRow, type PhotoRowKind, type SeenConnection } from './photoProposal';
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

export function drawnCounts(room: FloorMapShape): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of objectsInRoom(room)) {
    const id = unifiedId(s)!;
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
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
 * The rows held against what the room already has (Carl 26 nov: the same photos again must not redo, or undo, the
 * work). A surface the room already has as the photos saw it is no row: it is named as already there. A row that
 * would change what is there says what is there today, so a floor set by hand is never written over unseen.
 */
export function againstTheRoom(rows: PhotoRow[], room: FloorMapShape | undefined): { rows: PhotoRow[]; same: PhotoRowKind[] } {
  if (!room) return { rows, same: [] };
  const now = freshRoom(room);
  const same: PhotoRowKind[] = [];
  const out: PhotoRow[] = [];
  for (const row of rows) {
    let had: { material?: string | null; hex?: string | null } | null = null;
    if (row.kind === 'floor') had = now.surfaceLabel ? { material: now.surfaceLabel, hex: now.surfaceTint ?? null } : null;
    else if (row.kind === 'walls') had = now.wallSurfaceColor ? { hex: now.wallSurfaceColor } : null;
    else if (row.kind === 'ceiling') had = ceilingOf(now).color ? { hex: ceilingOf(now).color } : null;
    if (!had) {
      out.push(row);
      continue;
    }
    const sameMaterial = row.kind !== 'floor' || (had.material === row.floorMaterial && !!row.herringbone === (now.surfacePattern === 'herringbone'));
    if (sameMaterial && (!row.hex || near(had.hex, row.hex))) {
      same.push(row.kind);
      continue;
    }
    const label = row.kind === 'floor' && had.material !== row.floorMaterial ? floorMaterialLabelText(had.material) : undefined;
    out.push({ ...row, before: { label, hex: had.hex } });
  }
  return { rows: out, same };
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

export function applyPhotoRows(room: FloorMapShape, rows: PhotoRow[], reminders: SeenConnection[] = [], opts: { preview?: boolean } = {}): number {
  const kept = rowsToApply(rows);
  if (!kept.length && !reminders.length) return 0;
  const mirror = (finish: Parameters<typeof saveRoomFinishToDb>[1]) => {
    if (room.roomId && !opts.preview) void saveRoomFinishToDb(room.roomId, finish);
  };
  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: room.id, updates });

  return transaction(opts.preview ? PREVIEW : i18n.t('photos.undoLabel', 'Foton fyller rummet'), () => {
    let changed = 0;
    if (reminders.length) {
      setPhotoReminders(room, [...photoReminders(freshRoom(room)), ...reminders]);
      changed += reminders.length;
    }
    // A floor or paint from the photos must show, as a pick in the room panel does: "Ytor & färg" turns on.
    const store = useFloorMapStore.getState();
    if (kept.some((r) => r.kind !== 'item') && store.projectSettings.hiddenObjectCategories.includes('surface')) {
      store.toggleObjectCategory('surface');
    }
    const inRoom = objectsInRoom(room);
    const z = Math.max(0, ...useFloorMapStore.getState().shapes.map((s) => s.zIndex ?? 0));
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

    // Furniture in rows through the room's middle, broken where the room ends: never guessed onto a wall.
    const poly = roomPoints(room);
    if (furniture.length && poly.length >= 3) {
      const pieces = furniture.flatMap((row) => {
        const def = getUnifiedObjectById(row.libraryId!);
        return def ? Array.from({ length: row.count ?? 1 }, () => def) : [];
      });
      const pxPerMm = worldPerMm();
      const xs = poly.map((p) => p.x);
      const roomWidthMm = (Math.max(...xs) - Math.min(...xs)) / pxPerMm;
      const lines = furnitureRows(pieces.map((d) => ({ w: d.dimensions.width, d: d.dimensions.depth })), roomWidthMm * 0.8);
      const mid = polygonCentroid(poly);
      let zi = z;
      for (const spot of lines) {
        const def = pieces[spot.i];
        const center = { x: mid.x + spot.x * pxPerMm, y: mid.y + spot.y * pxPerMm };
        const built = buildObjectShape(def, center, 0, room.planId, null, ++zi);
        execute('shape.add', {
          shape: { ...built, name: def.nameKey ? i18n.t(def.nameKey, def.name) : def.name, metadata: { ...built.metadata, source: 'room-photos' } },
        });
        changed++;
      }
    }
    return changed;
  });
}
