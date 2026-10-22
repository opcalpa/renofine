/**
 * In-editor clipboard (Cmd/Ctrl+C/X/V) for the v2 editor.
 *
 * Module-level, serialized-copy semantics: copy deep-clones the selected
 * shapes, paste re-materializes them with fresh ids through the normal
 * command pipeline (one undo entry). Openings paste only when their host
 * wall is part of the clipboard; copied room shapes drop their rooms-table
 * link so a paste never double-links a database row.
 */

import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { toast } from 'sonner';
import i18n from '@/i18n/config';
import { openingCopySlot } from '../geometry/openingGeometry';
import { commit, getShapes } from './executor';
import { Patch } from './patches';
import { mapShapePoints, shapeBounds, unionBounds, type Bounds } from '../geometry/bounds';
import { besideFreeShift } from '../geometry/besideFree';
import { mmToWorld } from './units';
import { isUnifiedObjectShape } from '../objects/objectModel';
import { remapHost, withHostedDescendants } from '../objects/objectHost';
import { withRoomWalls } from '../geometry/roomWalls';
import { asNew } from '../phase';
import { isPhasingOn } from '../phaseState';

let clipboard: FloorMapShape[] = [];

/** Step for a paste with no extent to step by (a lone text, a point). */
const PASTE_OFFSET_WORLD = 30; // = 300 mm at standard scale

export function copySelection(): number {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  // A copied room is a whole room: its walls, and the doors and windows in
  // them, come along. Alone it pasted as a floor nobody could see (C-F33).
  const idSet = withHostedDescendants(withRoomWalls(selectedShapeIds, shapes), shapes);
  clipboard = structuredClone(shapes.filter((s) => idSet.has(s.id) && !s.locked));
  return clipboard.length;
}

export function cutSelection(): number {
  const count = copySelection();
  if (count > 0) {
    const ids = clipboard.map((s) => s.id);
    commit(
      'Klipp ut',
      getShapes()
        .filter((s) => ids.includes(s.id))
        .map((s) => ({ op: 'remove' as const, shape: s }))
    );
    useFloorMapStore.getState().clearSelection();
  }
  return count;
}

export function pasteClipboard(): string[] {
  if (clipboard.length === 0) return [];
  const planId = useFloorMapStore.getState().currentPlanId || undefined;
  // Beside the original while it is still there — on top of it, a pasted
  // room's walls crossed the first room's and split it. Cut, or on another
  // plan: back in the same place.
  const live = new Set(getShapes().filter((s) => (s.planId ?? planId) === planId).map((s) => s.id));
  const bounds = unionBounds(clipboard.filter((s) => s.type !== 'opening'));
  const besideOriginal = clipboard.some((s) => live.has(s.id));
  // Beside, with air, past whatever already stands there (F413); each paste finds the next free place.
  const others = getShapes()
    .filter((s) => (s.planId ?? planId) === planId)
    .map(shapeBounds)
    .filter((b): b is Bounds => b !== null);
  const dx = !besideOriginal
    ? 0
    : bounds && bounds.maxX > bounds.minX
      ? besideFreeShift(bounds, others, besideGap(clipboard))
      : PASTE_OFFSET_WORLD;
  const dy = 0;
  const idMap = new Map(clipboard.map((s) => [s.id, uuidv4()]));

  const patches: Patch[] = [];
  for (const original of clipboard) {
    if (original.type === 'opening') {
      const wallComes = !!original.parentWallId && idMap.has(original.parentWallId);
      // A lone door or window lands next to the original on its wall, if that wall is here.
      const slot = wallComes ? null : openingCopySlot(original, getShapes());
      if (!wallComes && slot === null) {
        toast.info(i18n.t('floormap.selection.openingNoRoom', 'Det finns ingen plats på väggen för en till.'));
        continue;
      }
      patches.push({
        op: 'add',
        shape: {
          ...structuredClone(original),
          id: idMap.get(original.id)!,
          parentWallId: wallComes ? idMap.get(original.parentWallId!)! : original.parentWallId,
          ...(slot !== null ? { positionOnWall: slot } : {}),
          planId,
        },
      });
      continue;
    }
    const copy: FloorMapShape = {
      ...structuredClone(original),
      id: idMap.get(original.id)!,
      planId,
      ...mapShapePoints(original, (p) => ({ x: p.x + dx, y: p.y + dy })),
    };
    delete copy.roomId;
    remapHost(copy, idMap);
    if (isUnifiedObjectShape(copy)) {
      copy.metadata = {
        ...copy.metadata,
        placementX: ((copy.metadata?.placementX as number) || 0) + dx,
        placementY: ((copy.metadata?.placementY as number) || 0) + dy,
      };
      delete copy.wallRelative;
    }
    patches.push({ op: 'add', shape: copy });
  }
  if (patches.length === 0) return [];
  commit('Klistra in', isPhasingOn() ? patches.map((p) => (p.op === 'add' ? { ...p, shape: asNew(p.shape) } : p)) : patches);
  const newIds = patches.map((p) => (p.op === 'add' ? p.shape.id : '')).filter(Boolean);
  useFloorMapStore.getState().setSelectedShapeIds(newIds);
  return newIds;
}

/** Air between a copy and what it lands beside: a room clears its walls, furniture stands a hand apart. */
export function besideGap(shapes: FloorMapShape[]): number {
  return mmToWorld(shapes.some((s) => s.type === 'wall' || s.type === 'room') ? 1000 : 100);
}

export function clipboardSize(): number {
  return clipboard.length;
}
