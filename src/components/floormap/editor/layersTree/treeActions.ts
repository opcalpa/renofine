/**
 * What a row in Lager's tree does: select on the plan and open the details beside it (one
 * selection, two views), hide or show, take away, move to another room, and change the order of
 * zones and loose furniture. Every change is one Ångra step, and says what it did in a toast with
 * the way back.
 */

import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape } from '../../types';
import { execute } from '../core/commands';
import { commit, transaction, undo } from '../core/executor';
import { makeUpdatePatch, type Patch } from '../core/patches';
import { deleteWithUndo } from '../core/deleteWithUndo';
import { useEditorUiStore } from '../state/uiStore';
import { isSizedObject } from '../objects/objectSize';
import { unionBounds } from '../geometry/bounds';
import { roomLabelAnchor } from '../geometry/roomLabel';
import { objectPlacement } from '../objects/objectModel';
import { importsOnPlan } from '../importMerge';
import { removeImportFromPlan } from '../removeImport';
import { importsInRoom, type HomeNode, type T } from './homeTree';
import { deleteTargets, deleteWhat, hideWhat } from './treeText';

export const tr: T = (key, fallback, opts) => i18n.t(key, fallback, opts) as string;

/** Width of a details panel (w-80), for where the selection will sit before the panel has opened. */
const DETAILS_W = 320;
const MARGIN = 32;

/**
 * Put `ids` in the middle of the canvas that shows between the two docks: the tree on the left
 * (and the tool rail beside it), the details panel on the right (open, or about to open).
 */
export function centerBetweenDocks(ids: string[], detailsWillOpen: boolean): void {
  const store = useFloorMapStore.getState();
  const bounds = unionBounds(store.shapes.filter((s) => ids.includes(s.id)));
  const canvas = document.querySelector('[data-testid="editor-v2-canvas"]')?.getBoundingClientRect();
  if (!bounds || !canvas) return;
  const rail = document.querySelector('[data-testid="editor-v2-toolbar"]')?.getBoundingClientRect();
  const tree = document.querySelector('[data-testid="layers-panel"]')?.getBoundingClientRect();
  const left = Math.max(rail && rail.width > 0 ? rail.right - canvas.left : 0, tree && tree.width > 0 ? tree.right - canvas.left : 0);
  const panel = document.querySelector('[data-testid="details-panels"]')?.getBoundingClientRect();
  const open = panel && panel.width > 0 ? Math.max(0, canvas.right - panel.left) : 0;
  const right = canvas.width - Math.max(open, detailsWillOpen && window.innerWidth >= 768 ? DETAILS_W : 0);
  const freeW = right - left - 2 * MARGIN;
  const freeH = canvas.height - 2 * MARGIN;
  if (freeW <= 40 || freeH <= 40) return;
  let { zoom } = store.viewState;
  const w = (bounds.maxX - bounds.minX) * zoom;
  const h = (bounds.maxY - bounds.minY) * zoom;
  // Too big to see whole between the docks: step back until it fits, never in.
  if (w > freeW || h > freeH) zoom *= Math.min(freeW / Math.max(w, 1), freeH / Math.max(h, 1));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  store.setViewState({ zoom, panX: (left + right) / 2 - cx * zoom, panY: canvas.height / 2 - cy * zoom });
}

/** The panel a row opens on the right, or null when the row only folds out. */
function openDetails(node: HomeNode, shape: FloorMapShape | undefined): boolean {
  const ui = useEditorUiStore.getState();
  switch (node.kind) {
    case 'room':
    case 'floor':
      if (node.roomShapeId) ui.setRoomPanelId(node.roomShapeId);
      return !!node.roomShapeId;
    case 'zone':
      if (node.roomShapeId) ui.setRoomPanelId(node.roomShapeId, node.zoneId ?? null);
      return !!node.roomShapeId;
    case 'ceiling':
      if (node.roomShapeId) ui.setRoomPanelId(node.roomShapeId, null, 'ceiling-paint');
      return !!node.roomShapeId;
    case 'wall':
      if (node.shapeId) ui.setWallDetailsId(node.shapeId);
      return true;
    case 'opening':
      if (node.shapeId) ui.setOpeningDetailsId(node.shapeId);
      return true;
    case 'object':
      if (shape && isSizedObject(shape)) {
        ui.setObjectDetailsId(shape.id);
        return true;
      }
      return false;
    default:
      return false;
  }
}

/** What a row stands for on the plan. */
export function nodeShapeIds(node: HomeNode): string[] {
  if (node.shapeId) return [node.shapeId];
  if (node.kind === 'drawing' && node.importId && node.roomShapeId) {
    const store = useFloorMapStore.getState();
    const room = store.shapes.find((s) => s.id === node.roomShapeId);
    const imp = importsOnPlan(store.shapes, store.currentPlanId).find((i) => i.importId === node.importId);
    if (!room || !imp) return [];
    const rooms = store.shapes.filter((s) => s.type === 'room');
    return importsInRoom(room, [imp], store.shapes, rooms)[0]?.shapeIds ?? [];
  }
  return [...node.hideIds, ...node.children.flatMap((c) => (c.shapeId ? [c.shapeId] : []))];
}

/** A click on a row: mark it on the plan, open its details on the right, keep it in view between the docks. */
export function selectNode(node: HomeNode, opts: { add?: boolean; details?: boolean } = {}): void {
  const store = useFloorMapStore.getState();
  const ids = nodeShapeIds(node).filter((id) => store.shapes.some((s) => s.id === id));
  if (!ids.length) return;
  const shape = store.shapes.find((s) => s.id === node.shapeId);
  const details = opts.details !== false && !opts.add && !!node.shapeId;
  centerBetweenDocks(ids, details);
  store.setSelectedShapeIds(opts.add ? Array.from(new Set([...store.selectedShapeIds, ...ids])) : ids);
  if (details) openDetails(node, shape);
}

/** Dölj or Visa on a row, as one Ångra step. Walls and openings are the plan and never hide. */
export function setNodeHidden(node: HomeNode, hide: boolean): void {
  const shapes = useFloorMapStore.getState().shapes;
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const changes: { id: string; updates: Partial<FloorMapShape> }[] = [];
  for (const id of node.hideIds) {
    const s = byId.get(id);
    if (s && s.type !== 'wall' && s.type !== 'room' && s.type !== 'opening' && !!s.hidden !== hide) changes.push({ id, updates: { hidden: hide || undefined } });
  }
  const zoneRooms = new Map<string, Set<string>>();
  for (const z of node.zoneRefs) zoneRooms.set(z.roomShapeId, new Set([...(zoneRooms.get(z.roomShapeId) ?? []), z.zoneId]));
  const roomIds = new Set([...node.floorRoomIds, ...zoneRooms.keys()]);
  for (const id of roomIds) {
    const room = byId.get(id);
    if (!room) continue;
    const updates: Partial<FloorMapShape> = {};
    const floorToo = node.floorRoomIds.includes(id);
    if (floorToo && !!room.metadata?.floorHidden !== hide) updates.metadata = { ...room.metadata, floorHidden: hide || undefined };
    // Hiding the floor takes its zones with it; a single zone hides on its own; showing brings them all back.
    const zones = zoneRooms.get(id);
    if (zones && (!hide || !floorToo) && (room.floorZones ?? []).some((z) => zones.has(z.id) && !!z.hidden !== hide)) {
      updates.floorZones = (room.floorZones ?? []).map((z) => (zones.has(z.id) ? { ...z, hidden: hide || undefined } : z));
    }
    if (Object.keys(updates).length) changes.push({ id, updates });
  }
  if (!changes.length) return;
  const what = hideWhat(node, shapes, tr);
  execute('shapes.update', { label: hide ? tr('floormap.layers.hideStep', 'Dölj') : tr('floormap.layers.showStep', 'Visa'), changes });
  if (hide) {
    const store = useFloorMapStore.getState();
    store.setSelectedShapeIds(store.selectedShapeIds.filter((id) => !node.hideIds.includes(id)));
    toast.success(tr('floormap.tree.hiddenToast', 'Dolt: {{what}}. Det räknas fortfarande i mängder och offert.', { what }), {
      action: { label: tr('common.undo', 'Ångra'), onClick: () => undo() },
    });
  }
}

/** Ta bort on a row: what it says it takes, one Ångra step. */
export function deleteNode(node: HomeNode): void {
  const store = useFloorMapStore.getState();
  if (node.kind === 'zone' && node.roomShapeId && node.zoneId) {
    const room = store.shapes.find((s) => s.id === node.roomShapeId);
    if (!room) return;
    const label = tr('floorDetails.zone.delete', 'Ta bort zonen');
    commit(label, [makeUpdatePatch(room, { floorZones: (room.floorZones ?? []).filter((z) => z.id !== node.zoneId) })]);
    if (useEditorUiStore.getState().roomPanelZoneId === node.zoneId) useEditorUiStore.getState().setRoomPanelId(room.id);
    toast.success(tr('floormap.tree.removedToast', 'Borttaget: {{what}}', { what: deleteWhat(node, store.shapes, tr) }), {
      action: { label: tr('common.undo', 'Ångra'), onClick: () => undo() },
    });
    return;
  }
  if (node.kind === 'drawing' && node.importId) {
    removeImportPart(node.importId, node.roomShapeId);
    return;
  }
  const ids = deleteTargets(node);
  if (ids?.length) deleteWithUndo(ids);
}

/**
 * Take what one drawing gave the plan off it: everything, or only what it gave one room (its
 * walls, objects and zones there). One Ångra step.
 */
export function removeImportPart(importId: string, roomShapeId: string | null, importIds: string[] = [importId]): void {
  const store = useFloorMapStore.getState();
  const imps = importsOnPlan(store.shapes, store.currentPlanId).filter((i) => importIds.includes(i.importId));
  if (!imps.length) return;
  const name = imps[0].name?.replace(/\.(pdf|png|jpe?g|webp|heic|heif|gif)$/i, '') ?? tr('floormap.imports.unnamed', 'ritningen');
  if (!roomShapeId) {
    const label = tr('floormap.imports.removeStep', 'Ta bort ritningen');
    // The floor it set on a room that stays is kept, but no longer says it came from the sheet: the
    // sheet's row went on standing after "Allt är borttaget" (blind review 22 okt).
    const named = store.shapes.filter((s) => s.type === 'room' && imps.some((imp) => imp.floorRooms?.includes(s.id)));
    const keptFloors = named.length;
    transaction(label, () => {
      imps.forEach((imp) => removeImportFromPlan(imp, label));
      const now = useFloorMapStore.getState().shapes;
      const unname = now
        .filter((s) => named.some((r) => r.id === s.id))
        .map((room) => {
          const { floorFrom: _gone, ...rest } = room.metadata ?? {};
          return makeUpdatePatch(room, { metadata: rest });
        });
      if (unname.length) commit(label, unname);
    });
    const kept = keptFloors ? ` ${tr('floormap.tree.floorsKept', 'Golvet i rum du redan hade står kvar.')}` : '';
    toast.success(tr('floormap.imports.removed', 'Allt från "{{name}}" är borttaget', { name }) + kept, {
      action: { label: tr('common.undo', 'Ångra'), onClick: () => undo() },
    });
    return;
  }
  const room = store.shapes.find((s) => s.id === roomShapeId);
  if (!room) return;
  const rooms = store.shapes.filter((s) => s.type === 'room');
  const gave = importsInRoom(room, imps, store.shapes, rooms);
  const going = new Set(gave.flatMap((g) => g.shapeIds));
  const zones = new Set(gave.flatMap((g) => g.zones));
  const patches: Patch[] = store.shapes.filter((s) => going.has(s.id)).map((shape) => ({ op: 'remove' as const, shape }));
  if (zones.size && !going.has(room.id)) patches.push(makeUpdatePatch(room, { floorZones: (room.floorZones ?? []).filter((z) => !zones.has(z.id)) }));
  if (!patches.length) return;
  const roomName = room.name?.trim() || tr('floormap.tree.unnamedRoom', 'Rum utan namn');
  const label = tr('floormap.tree.removeInRoomStep', 'Ta bort ritningens bidrag i {{room}}', { room: roomName });
  transaction(label, () => commit(label, patches));
  store.clearSelection();
  toast.success(tr('floormap.tree.removedInRoom', 'Det "{{name}}" gav {{room}} är borttaget', { name, room: roomName }), {
    action: { label: tr('common.undo', 'Ångra'), onClick: () => undo() },
  });
}

/** Move a free-standing object into another room (as dragging it there on the plan would). */
export function moveToRoom(objectId: string, roomShapeId: string): void {
  const store = useFloorMapStore.getState();
  const obj = store.shapes.find((s) => s.id === objectId);
  const room = store.shapes.find((s) => s.id === roomShapeId);
  const pts = (room?.coordinates as { points?: { x: number; y: number }[] } | undefined)?.points;
  if (!obj || !room || !pts || pts.length < 3) return;
  const to = roomLabelAnchor(pts);
  const { center } = objectPlacement(obj);
  // Beside the room's name, not on it.
  const below = (Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))) / 4;
  execute('shape.move', { ids: [objectId], dx: to.x - center.x, dy: to.y + below - center.y });
  toast.success(tr('floormap.tree.movedToast', 'Flyttad till {{room}}', { room: room.name?.trim() || tr('floormap.tree.unnamedRoom', 'Rum utan namn') }), {
    action: { label: tr('common.undo', 'Ångra'), onClick: () => undo() },
  });
}

/** Zones in the order the tree shows them (top first): the floor draws the top one last. */
export function reorderZones(roomShapeId: string, topFirst: string[]): void {
  const room = useFloorMapStore.getState().shapes.find((s) => s.id === roomShapeId);
  if (!room?.floorZones) return;
  const byId = new Map(room.floorZones.map((z) => [z.id, z]));
  const next = [...topFirst].reverse().map((id) => byId.get(id)).filter((z): z is NonNullable<typeof z> => !!z);
  if (next.length !== room.floorZones.length) return;
  execute('shapes.update', { label: tr('floormap.tree.orderStep', 'Ändra ordning'), changes: [{ id: roomShapeId, updates: { floorZones: next } }] });
}

/** Loose furniture in the order the tree shows it (top first): the one on top is drawn last. */
export function reorderFurniture(topFirst: string[]): void {
  const shapes = useFloorMapStore.getState().shapes;
  const list = topFirst.map((id) => shapes.find((s) => s.id === id)).filter((s): s is FloorMapShape => !!s);
  if (list.length < 2) return;
  const base = Math.min(...list.map((s) => s.zIndex ?? 0));
  const changes = list
    .map((s, i) => ({ id: s.id, updates: { zIndex: base + (list.length - 1 - i) } }))
    .filter((c, i) => (list[i].zIndex ?? 0) !== c.updates.zIndex);
  if (changes.length) execute('shapes.update', { label: tr('floormap.tree.orderStep', 'Ändra ordning'), changes });
}
