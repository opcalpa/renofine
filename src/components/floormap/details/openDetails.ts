/**
 * Which Detaljer a thing opens, decided once for every way in (dom 9 dec, en sanning per sak steg 2): the row's
 * Detaljer button, the menu's Detaljer row, a double-click in the plan, the wall view or 3D, and Sök. Before, six places
 * each had their own copy, and they disagreed (several walls: the row offered "Detaljer för alla", the menu nothing).
 */
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { getObjectDef } from '../editor/objects/objectModel';
import { isSizedObject } from '../editor/objects/objectSize';
import { isPhaseable } from '../editor/phase';
import type { WallSideKey } from '../editor/geometry/wallSides';

export type DetailsKind = 'object' | 'wall' | 'room' | 'opening' | 'multi';

/** Several things open one panel that edits them all when they are of one sort, or all share a phase. */
export function editTogether(selected: FloorMapShape[]): boolean {
  if (selected.length < 2) return false;
  return (
    selected.every((s) => s.type === 'wall') ||
    selected.every(isSizedObject) ||
    selected.every((s) => s.type === 'room') ||
    selected.every(isPhaseable)
  );
}

/** The panel one thing opens, or null for a thing without one (a text, an image). */
export function detailsKindOf(shape: FloorMapShape): Exclude<DetailsKind, 'multi'> | null {
  if (getObjectDef(shape) || isSizedObject(shape)) return 'object';
  if (shape.type === 'wall') return 'wall';
  if (shape.type === 'room') return 'room';
  if (shape.type === 'opening') return 'opening';
  return null;
}

/** Where on the thing it was opened from: a wall's face and the room it looks into, a room's floor zone. */
export interface DetailsAt {
  side?: WallSideKey | null;
  roomId?: string | null;
  zoneId?: string | null;
}

/**
 * Open Detaljer for `id`. When it is one of several selected that can be edited together, the panel for all of them
 * opens instead. Returns what opened, null when the thing has no panel.
 */
export function openDetailsFor(id: string, at: DetailsAt = {}): DetailsKind | null {
  const store = useFloorMapStore.getState();
  const ui = useEditorUiStore.getState();
  const ids = store.selectedShapeIds;
  if (ids.length > 1 && ids.includes(id) && editTogether(store.shapes.filter((s) => ids.includes(s.id)))) {
    ui.setMultiDetailsOpen(true);
    return 'multi';
  }
  const shape = store.shapes.find((s) => s.id === id);
  const kind = shape ? detailsKindOf(shape) : null;
  if (kind === 'object') ui.setObjectDetailsId(id);
  else if (kind === 'wall') ui.setWallDetailsId(id, at.side ?? null, at.roomId ?? null);
  else if (kind === 'room') ui.setRoomPanelId(id, at.zoneId ?? null);
  else if (kind === 'opening') ui.setOpeningDetailsId(id);
  return kind;
}

/** Open Bänkskivedetaljer for the worktop over these cabinets (after "Dela" or "Slå ihop": the piece you are on). */
export function openWorktopDetails(ids: string[]): void {
  useEditorUiStore.getState().setWorktopDetailsIds(ids);
}
