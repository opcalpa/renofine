/**
 * Möbelvyn (Carl 2 dec): 3D shows one möbel alone, to turn, zoom and build on without the room in the way.
 * It is a filter on the 3D that exists, never a view of its own: what is hidden is gone for drawing, snapping and
 * collisions alike, and nothing moves in the plan. Loose boards in the open room stay as good as before; the
 * möbelvy is a help for whoever wants it, never a step (beslut 2 dec, kort custom-object-manual).
 */
import { v4 as uuidv4 } from 'uuid';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from '../editor/state/uiStore';
import { execute } from '../editor/core/commands';
import { isGroupable } from '../editor/core/selectionOps';
import { isUnifiedObjectShape } from '../editor/objects/objectModel';
import { roomFocusShapes } from '../editor/roomFocus';

/**
 * The shapes 3D works with: all of them, one room's while a room is shown alone (editor/roomFocus.ts), or while a
 * möbel is shown alone, its parts and the walls they hang on.
 */
export function sceneShapes(
  shapes: FloorMapShape[],
  groupId = useEditorUiStore.getState().isolatedGroupId,
  roomFocus = useEditorUiStore.getState().roomFocus,
): FloorMapShape[] {
  if (!groupId) return roomFocusShapes(shapes, roomFocus);
  const parts = shapes.filter((s) => s.groupId === groupId);
  const hosts = new Set(parts.map((s) => s.wallRelative?.wallId).filter(Boolean) as string[]);
  return shapes.filter((s) => s.groupId === groupId || hosts.has(s.id));
}

/** What a selection offers: show the whole möbel it is, or build on these loose things as one; null = nothing. */
export function isolateOffer(selected: FloorMapShape[], shapes: FloorMapShape[]): 'möbel' | 'loose' | null {
  const things = selected.filter((s) => isUnifiedObjectShape(s) && !s.locked);
  if (!things.length || things.length !== selected.length) return null;
  const groups = new Set(things.map((s) => s.groupId ?? ''));
  // A part of a möbel (the second click goes in to it) shows the whole möbel, never breaks it out of it.
  if (groups.size === 1 && things[0].groupId && shapes.some((s) => s.groupId === things[0].groupId)) return 'möbel';
  // Parts of two möbler, or a part and a loose board: grouping them would break a möbel up. Nothing is offered.
  if (things.some((s) => s.groupId)) return null;
  return things.every(isGroupable) ? 'loose' : null;
}

/**
 * Show only the selection in 3D. A möbel opens as it is; loose things become one möbel first (one Ångra),
 * so whatever is built inside joins it and it moves as one afterwards.
 */
export function showOnly(ids: string[], name: string): boolean {
  const store = useFloorMapStore.getState();
  const selected = store.shapes.filter((s) => ids.includes(s.id));
  const offer = isolateOffer(selected, store.shapes);
  if (!offer) return false;
  let groupId: string | null = offer === 'möbel' ? selected[0].groupId! : null;
  if (offer === 'loose' && selected.length >= 2) {
    groupId = execute('selection.group', { ids: selected.map((s) => s.id), name });
  } else if (offer === 'loose') {
    groupId = uuidv4();
    execute('shape.update', { id: selected[0].id, updates: { groupId, isGroupLeader: true, name } });
  }
  if (!groupId) return false;
  useEditorUiStore.getState().setIsolatedGroupId(groupId);
  const after = useFloorMapStore.getState();
  after.setSelectedShapeIds(after.shapes.filter((s) => s.groupId === groupId).map((s) => s.id));
  if (after.viewMode !== '3d') after.setViewMode('3d');
  return true;
}

export const showRoomAgain = () => useEditorUiStore.getState().setIsolatedGroupId(null);

/**
 * While a möbel is shown alone, what is made there joins it: a placed board, a copy, a shelf between. Set straight
 * on the shape (no history step of its own), so the Ångra that takes the board away takes this with it.
 */
export function joinNewParts(before: Set<string>, shapes: FloorMapShape[], groupId: string, planId: string | null): string[] {
  const fresh = shapes.filter(
    (s) => !before.has(s.id) && isUnifiedObjectShape(s) && s.groupId !== groupId && (!planId || !s.planId || s.planId === planId),
  );
  return fresh.map((s) => s.id);
}

/** The row's words for what a selection offers. */
export function showOnlyLabel(offer: 'möbel' | 'loose', t: (key: string, fallback: string) => string): string {
  return offer === 'möbel'
    ? t('floormap.isolate.showFurniture', 'Visa bara möbeln (vrid och bygg i 3D)')
    : t('floormap.isolate.buildOn', 'Bygg vidare på bara de här, i 3D');
}
