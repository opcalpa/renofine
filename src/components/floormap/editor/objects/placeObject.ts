/**
 * Shared placement pipeline for library objects — used by BOTH click-to-place
 * (ObjectPlaceTool) and drag-and-drop from the object panel, so the two paths
 * can never diverge: same wall snap/auto-rotate, same room resolution, same
 * E3 room-items mirroring.
 */

import { useFloorMapStore } from '../../store';
import { FloorMapShape } from '../../types';
import { getUnifiedObjectById, CUSTOM_BOX, OWN_FURNITURE_ID } from '../../objectLibrary';
import { showOnly } from '../../3d/isolate';
import i18n from '@/i18n/config';
import type { UnifiedObjectDefinition } from '../../objectLibrary/types';
import { execute } from '../core/commands';
import { mmToWorld, worldToMm } from '../core/units';
import { trySnapObjectToWall, worldFromWallRelative } from './objectModel';
import { placingShape, snapAlongWall } from './objectSnap';
import { placeInHousingAt } from './housing';
import { placeInWorktopAt } from './inWorktop';
import { findLinkedRoomAt, resolveRoomItemLinkage } from '../sync/roomItemSync';
import { pushRecentObject } from '../state/recentObjects';
import { useEditorUiStore } from '../state/uiStore';
import { defWithPillarWall } from './pillarForm';
import { roomAt } from '../geometry/objectRooms';
import { stairPlacementIn } from './stairPlacement';
import { fitToWall } from './wallFit';
import { beginGesture, endGesture, transaction } from '../core/executor';
import { applySettled, settleMove } from './settleMove';
import { EDGE_SNAP_MM } from './objectSnap';

export interface ObjectPlacement {
  center: { x: number; y: number };
  rotation: number;
  wallRelative: FloorMapShape['wallRelative'] | null;
}

/** How far from a wall a free unit still turns to stand parallel to it, mm. */
const PARALLEL_REACH_MM = 6000;

/**
 * Capture margin beyond the flush distance: max(20 screen px, 150 mm). A
 * socket or switch only ever sits on a wall, and its symbol is drawn far
 * larger than its 35 mm plate: the nearest wall within 600 mm (or 60 px)
 * takes it, as the outlet seemed to and the switch did not (F109).
 */
export function objectCaptureMargin(def?: UnifiedObjectDefinition | null): number {
  const zoom = useFloorMapStore.getState().viewState.zoom || 1;
  if (def?.electrical && def.wallBehavior.attachesToWall) return Math.max(60 / zoom, mmToWorld(600));
  return Math.max(20 / zoom, mmToWorld(150));
}

/**
 * A unit dropped near a corner or the next unit goes flush against it, as
 * when it is dragged there: it landed where the pointer was, 175 mm from the
 * corner (CW-F18) or 25 mm off it after the grid (C-F17), and nothing said so.
 */
function settleAlongWall(definitionId: string, placement: ObjectPlacement, shapes: FloorMapShape[]): ObjectPlacement {
  const rel = placement.wallRelative;
  if (!rel) return placement;
  const start = snapAlongWall('', rel, shapes, worldToMm(objectCaptureMargin()), placingShape(definitionId, rel));
  if (Math.abs(start - rel.distanceFromWallStart) < 0.5) return placement;
  const wall = shapes.find((s) => s.id === rel.wallId);
  const next = { ...rel, distanceFromWallStart: start };
  const at = wall ? worldFromWallRelative(next, wall) : null;
  return at ? { center: at.center, rotation: at.rotation, wallRelative: next } : placement;
}

/**
 * The card as it will be put out: with the form a library search gave it ("halvpelare" → half-round against the wall),
 * its wall behaviour and size follow that form.
 */
export function placingAs(definitionId: string): { def: UnifiedObjectDefinition | undefined; size?: { width: number; depth: number } } {
  const def = getUnifiedObjectById(definitionId);
  const picked = useEditorUiStore.getState().placeMetadata;
  if (!def || picked?.defId !== definitionId) return { def };
  const probe = { id: '', type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: definitionId, ...picked.metadata } } as unknown as FloorMapShape;
  const w = picked.metadata.customWidthMM, d = picked.metadata.customDepthMM;
  return { def: defWithPillarWall(probe, def), size: typeof w === 'number' && typeof d === 'number' ? { width: w, depth: d } : undefined };
}

/** Snap-aware placement for a definition at a world point. */
export function computeObjectPlacement(
  definitionId: string,
  world: { x: number; y: number },
  suppressSnap = false
): ObjectPlacement | null {
  const { def, size } = placingAs(definitionId);
  if (!def) return null;
  const store = useFloorMapStore.getState();
  if (!suppressSnap) {
    // An oven dropped onto a tall unit (a microwave onto a wall cabinet) goes into it, as in the wall view.
    const housed = placeInHousingAt(definitionId, world, store.shapes, store.currentPlanId);
    if (housed) return housed;
    const inWorktop = placeInWorktopAt(definitionId, world, store.shapes, store.currentPlanId);
    if (inWorktop) return inWorktop;
    const snapped = trySnapObjectToWall(
      def,
      world,
      store.shapes,
      store.currentPlanId,
      objectCaptureMargin(def),
      undefined,
      size
    );
    if (snapped) return settleAlongWall(definitionId, snapped, store.shapes);
  }
  // Out in the room (a kitchen island): where it is dropped, but turned like
  // the nearest wall, so it stands square to the room instead of 3° off.
  const square = trySnapObjectToWall(def, world, store.shapes, store.currentPlanId, mmToWorld(PARALLEL_REACH_MM));
  const stair = suppressSnap ? null : stairPlacementAt(def, world, square?.rotation ?? 0);
  return stair ?? { center: world, rotation: square?.rotation ?? 0, wallRelative: null };
}

/**
 * A stair in a room runs along its long side and is moved in off the walls
 * (stairPlacement.ts); null for anything else, or outside a room.
 */
export function stairPlacementAt(def: UnifiedObjectDefinition, world: { x: number; y: number }, prefer = 0): ObjectPlacement | null {
  if (def.grammar?.kind !== 'stair') return null;
  const store = useFloorMapStore.getState();
  const rooms = store.shapes.filter((s) => s.type === 'room' && (!store.currentPlanId || !s.planId || s.planId === store.currentPlanId));
  const pts = (roomAt(world, rooms)?.coordinates as { points?: { x: number; y: number }[] } | undefined)?.points;
  if (!pts || pts.length < 3) return null;
  const size = { w: mmToWorld(def.dimensions.width), d: mmToWorld(def.dimensions.depth) };
  return { ...stairPlacementIn(pts, world, size, prefer), wallRelative: null };
}

/** Things on the ceiling or in the wall are left as placed: the rule is for what stands or hangs in the room. */
const settles = (def: UnifiedObjectDefinition | undefined): def is UnifiedObjectDefinition => !!def && def.wallBehavior.mount !== 'ceiling' && !def.wallBehavior.penetratesWall;

/** Where the rule for a move sets `shape` down with the hand at its own centre (see settlePlaced). */
function settleWhereItIs(shape: FloorMapShape, def: UnifiedObjectDefinition, shapes: FloorMapShape[], planId: string | null) {
  const at = { x: Number(shape.metadata?.placementX), y: Number(shape.metadata?.placementY) };
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
  const capture = objectCaptureMargin(def);
  return settleMove({
    shape,
    target: at,
    shapes,
    planId,
    attached: !!shape.wallRelative?.wallId,
    backToWall: !!shape.wallRelative?.wallId,
    free: false,
    into: at,
    reach: { capture, release: capture, edge: mmToWorld(EDGE_SNAP_MM), alongMm: EDGE_SNAP_MM },
  });
}

/**
 * Put out is set down by the same rule as a move (nattvandraren 18 dec: clicked out of the library, things landed with
 * gaps, across the room, inside the neighbour or inside the built-in bookcase; a drag went through the rule, a click did
 * not). The hand is where it was put: the wall, the neighbour along it, never into anything, into the bookcase it is in.
 */
function settlePlaced(id: string): void {
  const store = useFloorMapStore.getState();
  const shape = store.shapes.find((s) => s.id === id);
  const def = shape ? getUnifiedObjectById(String(shape.metadata?.unifiedObjectId ?? '')) : undefined;
  if (!shape || !settles(def)) return;
  const settled = settleWhereItIs(shape, def, store.shapes, store.currentPlanId);
  if (settled) applySettled(id, settled);
}

/**
 * Where a placement will end once set down (settlePlaced), for the ghost: it shows where the click puts the thing, so
 * nothing jumps at the click. The rule on its own answer changes nothing, so placing at this spot settles to it.
 */
export function settledPlacement(definitionId: string, placement: ObjectPlacement): ObjectPlacement {
  const def = getUnifiedObjectById(definitionId);
  if (!settles(def) || def.wallBehavior.fillsWall) return placement;
  const store = useFloorMapStore.getState();
  const picked = useEditorUiStore.getState().placeMetadata;
  const probe = {
    id: '__placing',
    type: 'freehand',
    planId: store.currentPlanId ?? undefined,
    rotation: placement.rotation,
    coordinates: { points: [] },
    wallRelative: placement.wallRelative ?? undefined,
    metadata: { isUnifiedObject: true, unifiedObjectId: definitionId, placementX: placement.center.x, placementY: placement.center.y, rotation: placement.rotation, ...(picked?.defId === definitionId ? picked.metadata : {}) },
  } as unknown as FloorMapShape;
  const once = settleWhereItIs(probe, def, [...store.shapes, probe], store.currentPlanId);
  if (!once) return placement;
  // Once more from where it landed: pushed out of a chair it may still meet an edge to line up with, as the click will.
  const there = { ...probe, rotation: once.rotation, wallRelative: once.wallRelative ?? undefined, metadata: { ...probe.metadata, placementX: once.center.x, placementY: once.center.y, rotation: once.rotation } } as FloorMapShape;
  const settled = settleWhereItIs(there, def, [...store.shapes, there], store.currentPlanId) ?? once;
  return { center: settled.center, rotation: settled.rotation, wallRelative: settled.wallRelative ?? null };
}

/**
 * Place an object (one undo step) and resolve its E3 room linkage.
 * Returns the placed shape, or null if the definition is unknown.
 */
export function placeObjectWithLinkage(
  definitionId: string,
  placement: ObjectPlacement,
  /** Cmd/Ctrl when it was put out: where the hand put it, nothing settled. */
  free = false
): FloorMapShape | null {
  // "Egen möbel": an ordinary board, made a möbel and opened alone in 3D (beslut 2 dec).
  if (definitionId === OWN_FURNITURE_ID) {
    const board = placeObjectWithLinkage(CUSTOM_BOX.id, placement);
    if (board) {
      pushRecentObject(OWN_FURNITURE_ID);
      showOnly([board.id], i18n.t('floormap.selection.furnitureName', 'Egen möbel'));
    }
    return board;
  }
  const store = useFloorMapStore.getState();
  const def = getUnifiedObjectById(definitionId);
  if (!def) return null;

  // The room this placement belongs to — armed link's room wins, otherwise
  // the linked room whose polygon contains the drop point.
  const linkedRoomId =
    store.pendingItemLink?.roomId ??
    findLinkedRoomAt(placement.center, store.shapes, store.currentPlanId)?.roomId ??
    null;

  // A form the library search asked for ("halvpelare"), on this card only, until another card is picked.
  const picked = useEditorUiStore.getState().placeMetadata;
  const preset = picked?.defId === definitionId ? picked.metadata : undefined;
  const fills = !!def.wallBehavior.fillsWall && !!placement.wallRelative;
  if (fills) beginGesture('Lägg in');
  const put = () => {
    const shape = execute('object.place', {
      definitionId,
      center: placement.center,
      rotation: placement.rotation,
      wallRelative: placement.wallRelative,
      roomId: linkedRoomId,
      metadata: preset,
    });
    if (shape && !free && !fills) settlePlaced(shape.id);
    return shape;
  };
  const placed = fills ? put() : transaction('Lägg in', put);
  // A built-in bookcase takes the wall it is set on (Carl 17 dec), in the same undo step as the placing.
  // Set down on a door, it goes on over it with a passage.
  if (fills && placed && !fitToWall(placed.id)) fitToWall(placed.id, true);
  if (fills) endGesture();
  const shape = placed ? (useFloorMapStore.getState().shapes.find((s) => s.id === placed.id) ?? placed) : placed;
  // A drop from the library is one placement: the form goes with it, not with the next card from elsewhere.
  if (picked && !store.pendingObjectId) useEditorUiStore.getState().setPlaceMetadata(null);
  if (shape) {
    resolveRoomItemLinkage(shape, def);
    pushRecentObject(definitionId);
  }
  return shape;
}
