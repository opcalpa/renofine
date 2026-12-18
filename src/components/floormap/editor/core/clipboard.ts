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
import { beginGesture, commit, endGesture, getShapes } from './executor';
import { Patch } from './patches';
import { mapShapePoints, shapeBounds, unionBounds, type Bounds } from '../geometry/bounds';
import { besideFreeShift } from '../geometry/besideFree';
import { nearCopyShift } from './nearCopy';
import { regroupCopies } from './regroupCopies';
import { mmToWorld } from './units';
import { isUnifiedObjectShape } from '../objects/objectModel';
import { remapHost, withHostedDescendants } from '../objects/objectHost';
import { wallsOnlyBounding, withRoomWalls } from '../geometry/roomWalls';
import { asNew } from '../phase';
import { pasteSpot } from '../objects/pasteSpot';
import { isPhasingOn } from '../phaseState';
import { asSketchCopy } from './sketchCopy';
import { pasteShelfFor, setOnShelf } from '../objects/pasteOnShelf';
import { markedWall, pasteOntoWall, wallNear, type WallTarget } from '../objects/pasteOnWall';
import { execute } from './commands';

let clipboard: FloorMapShape[] = [];
/** The clipboard came from Klipp ut: a paste is the move's second half, and goes where the pointer is (dom 11 dec). */
let cut = false;

/** Step for a paste with no extent to step by (a lone text, a point). */
const PASTE_OFFSET_WORLD = 30; // = 300 mm at standard scale

export function copySelection(): number {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  // A copied room is a whole room: its walls, and the doors and windows in
  // them, come along. Alone it pasted as a floor nobody could see (C-F33).
  const idSet = withHostedDescendants(withRoomWalls(selectedShapeIds, shapes), shapes);
  clipboard = structuredClone(shapes.filter((s) => idSet.has(s.id) && !s.locked));
  cut = false;
  return clipboard.length;
}

/** Put shapes made for the occasion on the clipboard (a worktop copied as a loose board, dom 3 dec § 2.3). */
export function copyShapes(shapes: FloorMapShape[]): number {
  clipboard = structuredClone(shapes);
  cut = false;
  return clipboard.length;
}

export function cutSelection(): number {
  const { shapes, selectedShapeIds } = useFloorMapStore.getState();
  const count = copySelection();
  if (count > 0) {
    // A room cut out takes the walls that are only its own, as Radera does: a wall a neighbour also lies against
    // stays with the neighbour (and its doors with it), and comes along on the clipboard as a copy.
    const picked = new Set(selectedShapeIds);
    const rooms = shapes.filter((s) => picked.has(s.id) && s.type === 'room');
    const own = new Set(wallsOnlyBounding(rooms, shapes, picked).map((w) => w.id));
    const staying = new Set(clipboard.filter((s) => s.type === 'wall' && !picked.has(s.id) && !own.has(s.id)).map((s) => s.id));
    const ids = new Set(
      clipboard.filter((s) => !staying.has(s.id) && !(s.parentWallId && staying.has(s.parentWallId) && !picked.has(s.id))).map((s) => s.id)
    );
    commit(
      'Klipp ut',
      getShapes()
        .filter((s) => ids.has(s.id))
        .map((s) => ({ op: 'remove' as const, shape: s }))
    );
    useFloorMapStore.getState().clearSelection();
    cut = true;
  }
  return count;
}

/**
 * Paste. `at` is where the pointer is on the floor (world), when it is: things cut out go there, and copies go there
 * when it is another room than theirs (dom 11 dec); either way through the placement rule. Else as before.
 */
export function pasteClipboard(at?: { x: number; y: number } | null, onWall?: WallTarget | null): string[] {
  if (clipboard.length === 0) return [];
  // Things off a wall onto the wall the pointer is at, or the one marked (Carl 17 dec): same height, turned with it.
  const wall = wallTargetFor(at ?? null, onWall ?? null);
  const spots = wall ? pasteOntoWall(clipboard, wall, getShapes()) : null;
  if (spots) {
    beginGesture('Klistra in');
    const ids = pasteHere(null);
    spots.forEach((spot, k) => {
      if (ids[k]) execute('object.moveTo', { id: ids[k], center: spot.center, rotation: spot.rotation, wallRelative: spot.wallRelative });
    });
    endGesture();
    useFloorMapStore.getState().setSelectedShapeIds(ids);
    return ids;
  }
  // A shelf marked: small things go onto it (Carl 17 dec), in the same Ångra step as the paste.
  const shelf = pasteShelfFor(clipboard, getShapes(), useFloorMapStore.getState().selectedShapeIds);
  if (shelf) {
    beginGesture('Klistra in');
    const ids = pasteHere(at);
    setOnShelf(ids, shelf.target, shelf.spot);
    endGesture();
    useFloorMapStore.getState().setSelectedShapeIds(ids);
    return ids;
  }
  return pasteHere(at);
}

/** The wall a paste goes onto: one marked alone, else the one the pointer is at (3D tells it; in plan within a hand). */
function wallTargetFor(at: { x: number; y: number } | null, onWall: WallTarget | null): WallTarget | null {
  const { selectedShapeIds, shapes, currentPlanId } = useFloorMapStore.getState();
  const marked = selectedShapeIds.length === 1 ? shapes.find((s) => s.id === selectedShapeIds[0] && s.type === 'wall') : undefined;
  if (marked) return onWall?.wallId === marked.id ? onWall : markedWall(marked.id, at, clipboard, shapes);
  return onWall ?? (at ? wallNear(at, shapes, currentPlanId ?? null) : null);
}

function pasteHere(at?: { x: number; y: number } | null): string[] {
  const planId = useFloorMapStore.getState().currentPlanId || undefined;
  // Beside the original while it is still there — on top of it, a pasted
  // room's walls crossed the first room's and split it. Cut, or on another
  // plan: back in the same place.
  const live = new Set(getShapes().filter((s) => (s.planId ?? planId) === planId).map((s) => s.id));
  const bounds = unionBounds(clipboard.filter((s) => s.type !== 'opening'));
  // Or a paste of the same clipboard already lies exactly there (a second Cmd+V on another plan, or after Klipp ut):
  // the next one goes beside it, never unseen on top of it (Fable review 18 Dec: quantities counted the walls twice).
  const onPlan = getShapes().filter((s) => (s.planId ?? planId) === planId);
  const sameSpot = (a: Bounds | null, b: Bounds | null) =>
    !!a && !!b && Math.abs(a.minX - b.minX) < 0.01 && Math.abs(a.minY - b.minY) < 0.01 && Math.abs(a.maxX - b.maxX) < 0.01 && Math.abs(a.maxY - b.maxY) < 0.01;
  const pastedThere = clipboard.some(
    (c) =>
      c.type !== 'opening' &&
      onPlan.some((s) => s.type === c.type && s.metadata?.copiedFrom === (c.metadata?.copiedFrom ?? c.id) && sameSpot(shapeBounds(s), shapeBounds(c)))
  );
  const besideOriginal = pastedThere || clipboard.some((s) => live.has(s.id));
  // Beside, with air, past whatever already stands there (F413); each paste finds the next free place.
  const others = getShapes()
    .filter((s) => (s.planId ?? planId) === planId)
    .map(shapeBounds)
    .filter((b): b is Bounds => b !== null);
  const near = besideOriginal ? nearCopyShift(clipboard, getShapes().filter((s) => (s.planId ?? planId) === planId)) : null;
  let dx = near
    ? near.x
    : !besideOriginal
      ? 0
      : bounds && bounds.maxX > bounds.minX
        ? besideFreeShift(bounds, others, besideGap(clipboard))
        : PASTE_OFFSET_WORLD;
  let dy = near ? near.y : 0;
  const spot = at ? pasteSpot(clipboard, at, cut, getShapes(), planId ?? null) : null;
  if (spot) {
    dx = spot.x;
    dy = spot.y;
  }
  // Klipp ut + Klistra in is a move: what was cut out comes back as itself, with its id and its room in the project
  // (a cut room used to paste as a sketch copy, loose from its work, purchases and budget). Anything still on the
  // sheet (a wall the neighbour kept, or the whole lot after Ångra) is copied like any paste.
  const everywhere = new Set(getShapes().map((s) => s.id));
  const moved = new Set(cut ? clipboard.filter((s) => !everywhere.has(s.id)).map((s) => s.id) : []);
  const moving = moved.size > 0;
  const idMap = new Map(clipboard.map((s) => [s.id, moved.has(s.id) ? s.id : uuidv4()]));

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
          // A door copied with its wall is the copy's door and remembers its original; a lone one beside itself is a new door.
          ...(wallComes && !moving ? { metadata: { ...original.metadata, copiedFrom: original.metadata?.copiedFrom ?? original.id } } : {}),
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
    if (!moving) asSketchCopy(copy, original);
    else if (!moved.has(original.id)) delete copy.roomId;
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
  regroupCopies(patches.flatMap((p) => (p.op === 'add' ? [p.shape] : [])));
  commit('Klistra in', isPhasingOn() ? patches.map((p) => (p.op === 'add' ? { ...p, shape: asNew(p.shape) } : p)) : patches);
  const newIds = patches.map((p) => (p.op === 'add' ? p.shape.id : '')).filter(Boolean);
  // The move is done: another Cmd+V is a copy of it.
  if (moving) cut = false;
  useFloorMapStore.getState().setSelectedShapeIds(newIds);
  revealPaste(newIds, besideOriginal ? bounds : null);
  return newIds;
}

/**
 * The copy lands beside the original, often outside the view: pan (never zoom) so it shows, with the
 * original too when both fit. Cowork varv 5 saw only the original still in view and took the copy
 * for one lying on top of it (F413).
 */
function revealPaste(ids: string[], original: Bounds | null): void {
  const store = useFloorMapStore.getState();
  const copy = unionBounds(store.shapes.filter((s) => ids.includes(s.id) && s.type !== 'opening'));
  const canvas = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('[data-testid="editor-v2-canvas"]') : null;
  if (!copy || !canvas) return;
  const { zoom, panX, panY } = store.viewState;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const inView = (b: Bounds) => b.minX * zoom + panX >= 0 && b.maxX * zoom + panX <= w && b.minY * zoom + panY >= 0 && b.maxY * zoom + panY <= h;
  if (inView(copy)) return;
  const both: Bounds | null = original
    ? { minX: Math.min(copy.minX, original.minX), minY: Math.min(copy.minY, original.minY), maxX: Math.max(copy.maxX, original.maxX), maxY: Math.max(copy.maxY, original.maxY) }
    : null;
  const fits = (b: Bounds | null): b is Bounds => !!b && (b.maxX - b.minX) * zoom <= w * 0.9 && (b.maxY - b.minY) * zoom <= h * 0.9;
  const target = fits(both) ? both : copy;
  store.setViewState({
    zoom,
    panX: w / 2 - ((target.minX + target.maxX) / 2) * zoom,
    panY: h / 2 - ((target.minY + target.maxY) / 2) * zoom,
  });
}

/** Air between a copy and what it lands beside: a room clears its walls, furniture stands a hand apart. */
export function besideGap(shapes: FloorMapShape[]): number {
  return mmToWorld(shapes.some((s) => s.type === 'wall' || s.type === 'room') ? 1000 : 100);
}

export function clipboardSize(): number {
  return clipboard.length;
}
