/**
 * Command executor with patch-based undo/redo history.
 *
 * The executor is the ONLY thing allowed to mutate `shapes` in the store when
 * the v2 editor is active. UI tools and (later) Renaida both go through
 * `execute()` / `transaction()`, so every change is undoable, labelled, and
 * expressible as data.
 */

import { useFloorMapStore } from '../../store';
import { FloorMapShape } from '../../types';
import { Patch, applyPatches, invertPatches } from './patches';
import { useEditorUiStore } from '../state/uiStore';
import { buildRoomReconcilePatches, takeMergedRoomsWithRecord } from '../geometry/roomReconciler';
import { buildOpeningSyncPatches } from '../geometry/openingSync';
import { buildTopCabinetSyncPatches } from '../objects/topCabinet';
import { buildOpeningRebasePatches } from '../geometry/openingRebase';
import { buildObjectSyncPatches } from '../geometry/objectSync';
import { buildObjectRebasePatches } from '../geometry/objectRebase';
import { buildObjectRoomPatches } from '../geometry/objectRooms';
import { buildHostSyncPatches } from '../objects/objectHost';
import { buildCeilingFollowPatches } from '../objects/ceilingHost';
import { buildBuiltInPatches, buildPullInPatches } from '../objects/housing';
import { buildOvenRowPatches } from '../objects/ovenInRow';
import { isUnifiedObjectShape } from '../objects/objectModel';
import { buildFreeRoomFollowPatches } from '../geometry/freeRoomFollow';

/**
 * Something a step did outside the shapes (a rooms row it mirrored into).
 * Undo and redo run it so the outside world follows the drawing back.
 */
export interface HistoryEffect {
  undo: () => void;
  redo: () => void;
}

export interface HistoryEntry {
  label: string;
  patches: Patch[];
  effects?: HistoryEffect[];
}

const HISTORY_LIMIT = 100;

interface ExecutorState {
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  /** Non-null while inside a transaction: patches accumulate here. */
  pending: { label: string; patches: Patch[]; effects?: HistoryEffect[]; settleRooms?: SettleRooms } | null;
  /** The entry the latest commit created — and only that commit. */
  fresh: HistoryEntry | null;
}

const state: ExecutorState = {
  undoStack: [],
  redoStack: [],
  pending: null,
  fresh: null,
};

function syncUiFlags() {
  useEditorUiStore.getState().setHistoryFlags(state.undoStack.length > 0, state.redoStack.length > 0);
}

function setShapes(shapes: FloorMapShape[]) {
  // Bypass the legacy snapshot history — the executor owns v2 history.
  useFloorMapStore.setState({ shapes });
}

export function getShapes(): FloorMapShape[] {
  return useFloorMapStore.getState().shapes;
}

function touchesWalls(patches: Patch[], shapes: FloorMapShape[]): boolean {
  const wallIds = new Set(shapes.filter((s) => s.type === 'wall').map((s) => s.id));
  return patches.some((p) =>
    p.op === 'update'
      ? // Thickness too: rooms run to the walls' inner faces, so a thinner wall makes the room bigger.
        (wallIds.has(p.id) && (p.after.coordinates !== undefined || p.after.thicknessMM !== undefined)) ||
        // A wall made a partition or glass (or a wall again) opens or closes the loops either side of it:
        // a wall drawn across the bathroom and then made glass gives the room back (Cowork F805).
        (wallIds.has(p.id) && p.after.metadata !== undefined && (p.before.metadata?.wallKind ?? null) !== (p.after.metadata?.wallKind ?? null)) ||
        // A rounded corner: the room's floor follows the bend.
        (wallIds.has(p.id) && p.after.metadata !== undefined && JSON.stringify(p.before.metadata?.cornerRadiiMM ?? null) !== JSON.stringify(p.after.metadata?.cornerRadiiMM ?? null)) ||
        // A room told to follow its walls again (or to stop) is fitted to them now.
        (p.after.metadata !== undefined && !!p.before.metadata?.manualShape !== !!p.after.metadata?.manualShape)
      : p.shape.type === 'wall'
  );
}

/** A wall's height or top changed: openings that go Till taket follow it (dom 3 dec). Rooms are not touched. */
function touchesWallTops(patches: Patch[], shapes: FloorMapShape[]): boolean {
  const wallIds = new Set(shapes.filter((s) => s.type === 'wall').map((s) => s.id));
  return patches.some((p) => p.op === 'update' && wallIds.has(p.id) && ('heightMM' in p.after || 'wallTop' in p.after));
}

function touchesOpenings(patches: Patch[], shapes: FloorMapShape[]): boolean {
  const openingIds = new Set(shapes.filter((s) => s.type === 'opening').map((s) => s.id));
  return patches.some((p) =>
    p.op === 'update' ? openingIds.has(p.id) : p.shape.type === 'opening'
  );
}

/** Library objects the patches added or changed. */
function touchedObjectIds(patches: Patch[], shapes: FloorMapShape[]): Set<string> {
  const objectIds = new Set(shapes.filter(isUnifiedObjectShape).map((s) => s.id));
  const ids = new Set<string>();
  for (const p of patches) {
    const id = p.op === 'update' ? p.id : p.op === 'add' ? p.shape.id : null;
    if (id && objectIds.has(id)) ids.add(id);
  }
  return ids;
}

/** Whether any patch adds, removes or changes a room shape. */
function touchesRooms(patches: Patch[], shapes: FloorMapShape[]): boolean {
  const roomIds = new Set(shapes.filter((s) => s.type === 'room').map((s) => s.id));
  return patches.some((p) =>
    p.op === 'add' ? p.shape.type === 'room' : p.op === 'remove' ? p.shape?.type === 'room' : roomIds.has(p.id)
  );
}

let reconciling = false;
/** Set while a change that moves nothing in the room runs (Slå ihop väggar): free rooms do not follow its walls. */
let roomsStay = false;

/** Run `fn` with free rooms left where they are: a merge grows one wall over another, it moves no corner. */
export function withRoomsStaying<T>(fn: () => T): T {
  const was = roomsStay;
  roomsStay = true;
  try {
    return fn();
  } finally {
    roomsStay = was;
  }
}

/**
 * Apply patches as one undoable step (or accumulate into the open transaction).
 * Wall mutations trigger room reconciliation (auto-rooms from closed wall
 * loops) inside the same undo entry, so undo is always atomic.
 * Returns the patches for callers that need the result (e.g. created ids).
 */
/** How deep in commit() we are: shapes that appear now are made by a command, not brought back by Ångra or a load. */
let committing = 0;

/** True while a command is writing: what appears now is new, not undone, redone or loaded (möbelvyn reads it). */
export const isCommitting = (): boolean => committing > 0;

export function commit(label: string, patches: Patch[]): Patch[] {
  committing++;
  try {
    return commitPatches(label, patches);
  } finally {
    committing--;
  }
}

function commitPatches(label: string, patches: Patch[]): Patch[] {
  state.fresh = null;
  if (patches.length === 0) return patches;
  setShapes(applyPatches(getShapes(), patches));

  let all = patches;
  const wallsTouched = !reconciling && touchesWalls(patches, getShapes());
  const openingsTouched = !reconciling && touchesOpenings(patches, getShapes());
  const topsTouched = !reconciling && touchesWallTops(patches, getShapes());
  if (wallsTouched || openingsTouched || topsTouched) {
    reconciling = true;
    try {
      if (wallsTouched) {
        // Doors, windows and the things on a wall stay where they stand when it changes length.
        const rebasePatches = [...buildOpeningRebasePatches(patches, getShapes()), ...buildObjectRebasePatches(patches, getShapes())];
        if (rebasePatches.length > 0) {
          setShapes(applyPatches(getShapes(), rebasePatches));
          all = [...all, ...rebasePatches];
        }
        // A drawing dragged whole settles its rooms where it is let go: on the way its walls cross other rooms, and
        // each step split and merged them (Carl 16 dec: "Rum 1" to "Rum 21", and "radera rummet?" again and again).
        const roomPatches = state.pending?.settleRooms ? [] : buildRoomReconcilePatches(getShapes());
        if (roomPatches.length > 0) {
          setShapes(applyPatches(getShapes(), roomPatches));
          all = [...all, ...roomPatches];
        }
        // Rooms no closed loop holds still follow the walls they lie against.
        const followPatches = roomsStay || state.pending?.settleRooms ? [] : buildFreeRoomFollowPatches(patches, getShapes());
        if (followPatches.length > 0) {
          setShapes(applyPatches(getShapes(), followPatches));
          all = [...all, ...followPatches];
        }
      }
      // Keep openings' derived world coordinates fresh (elevation view +
      // legacy editor read them) whenever walls or openings changed.
      const openingPatches = buildOpeningSyncPatches(getShapes());
      if (openingPatches.length > 0) {
        setShapes(applyPatches(getShapes(), openingPatches));
        all = [...all, ...openingPatches];
      }
      // Wall-attached library objects follow their wall the same way.
      if (wallsTouched) {
        const objectPatches = buildObjectSyncPatches(getShapes());
        if (objectPatches.length > 0) {
          setShapes(applyPatches(getShapes(), objectPatches));
          all = [...all, ...objectPatches];
        }
      }
    } finally {
      reconciling = false;
    }
  }
  // A wardrobe whose överskåp reaches the ceiling follows the ceiling (topCabinet.ts).
  if (!reconciling) {
    const topPatches = buildTopCabinetSyncPatches(getShapes());
    if (topPatches.length > 0) {
      setShapes(applyPatches(getShapes(), topPatches));
      all = [...all, ...topPatches];
    }
  }
  // A unit made for an appliance brings it (Högskåp för inbyggd ugn → its oven), before the host pass hosts it.
  if (!reconciling) {
    const builtIns = buildBuiltInPatches(all, getShapes());
    if (builtIns.length > 0) {
      setShapes(applyPatches(getShapes(), builtIns));
      all = [...all, ...builtIns];
    }
    // An oven put down in a row of base units (or under a hob) with no unit for it gets one: never in the air.
    const ovenRows = buildOvenRowPatches(all, getShapes());
    if (ovenRows.length > 0) {
      setShapes(applyPatches(getShapes(), ovenRows));
      all = [...all, ...ovenRows];
    }
    // A cabinet hung where a microwave already is pulls it in: the order of placing does not matter.
    const pulled = buildPullInPatches(all, getShapes());
    if (pulled.length > 0) {
      setShapes(applyPatches(getShapes(), pulled));
      all = [...all, ...pulled];
    }
  }
  // Objects in or on other objects follow their host, and find one when they land in it.
  if (!reconciling) {
    // A room moved whole takes what hangs in its ceiling (ceilingHost.ts), before hosts settle.
    const ceilingFollow = buildCeilingFollowPatches(all, getShapes());
    if (ceilingFollow.length > 0) {
      setShapes(applyPatches(getShapes(), ceilingFollow));
      all = [...all, ...ceilingFollow];
    }
    const touched = touchedObjectIds(all, getShapes());
    if (touched.size > 0) {
      const hostPatches = buildHostSyncPatches(getShapes(), touched);
      if (hostPatches.length > 0) {
        setShapes(applyPatches(getShapes(), hostPatches));
        all = [...all, ...hostPatches];
      }
    }
    // An object is in the room it stands in: a move re-derives its own room,
    // a changed room re-derives every object's (geometry/objectRooms.ts).
    const roomsChanged = touchesRooms(all, getShapes());
    if (roomsChanged || touched.size > 0) {
      const roomIdPatches = buildObjectRoomPatches(getShapes(), roomsChanged ? undefined : touched);
      if (roomIdPatches.length > 0) {
        setShapes(applyPatches(getShapes(), roomIdPatches));
        all = [...all, ...roomIdPatches];
      }
    }
  }

  if (state.pending) {
    state.pending.patches.push(...all);
  } else {
    pushEntry({ label, patches: all });
  }
  // A removed wall merged a room that has a record: ask, as on any deletion,
  // instead of keeping or dropping the record silently.
  const merged = takeMergedRoomsWithRecord();
  if (merged.length > 0) {
    useFloorMapStore.getState().setPendingRoomShapeDeletion({
      shapeIds: merged.map((m) => m.shapeId),
      rooms: merged,
      via: 'v2',
    });
  }
  // A deletion is saved at once: a reload inside the debounce window used to
  // bring the deleted shapes back. Mid-gesture removals wait for the gesture.
  const destructive = !state.pending && patches.some((p) => p.op === 'remove');
  useEditorUiStore.getState().markDirty(destructive);
  return patches;
}

/**
 * Rooms a step the user just took brought into being and that still want a
 * name. Only these are asked about: a room that comes back by Ångra or Gör om
 * was asked about when it was drawn, and asking again stole the redo keys and
 * emptied the redo stack (Code varv 4, F410). Undo and redo forget them all.
 */
const roomsToName = new Set<string>();

function noteRoomsToName(patches: Patch[]) {
  for (const p of patches) {
    if (p.op === 'add' && p.shape.type === 'room' && p.shape.metadata?.needsNaming) roomsToName.add(p.shape.id);
  }
}

/** Whether the naming card may ask about this room now (drawn by the latest steps, not brought back by Ångra). */
export function mayAskRoomName(id: string): boolean {
  return roomsToName.has(id);
}

/** The card asked (or the room needs no asking): never again for this room. */
export function forgetRoomToName(id: string): void {
  roomsToName.delete(id);
}

function pushEntry(entry: HistoryEntry) {
  noteRoomsToName(entry.patches);
  state.fresh = entry;
  state.undoStack.push(entry);
  if (state.undoStack.length > HISTORY_LIMIT) state.undoStack.shift();
  state.redoStack = [];
  syncUiFlags();
}

/** Same value, whatever the key order: an update taken back leaves the keys in another order. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * A step that changed nothing in the end (a boundary drawn and taken away again as a wall is finished) is no step:
 * Ångra on it did nothing visible and the wall took two presses (nattvandraren 18 dec, B-77).
 */
function leavesNoTrace(before: FloorMapShape[], after: FloorMapShape[], patches: Patch[]): boolean {
  const ids = new Set(patches.map((p) => (p.op === 'update' ? p.id : p.shape.id)));
  const was = new Map(before.filter((s) => ids.has(s.id)).map((s) => [s.id, s]));
  const is = new Map(after.filter((s) => ids.has(s.id)).map((s) => [s.id, s]));
  for (const id of ids) if (!sameValue(was.get(id), is.get(id))) return false;
  return true;
}

/**
 * Group several commits into one undo step. Nested transactions join the
 * outermost one. If `fn` throws, everything applied inside is rolled back.
 */
export function transaction<T>(label: string, fn: () => T): T {
  if (state.pending) return fn(); // already inside — join it
  state.pending = { label, patches: [] };
  const before = getShapes();
  try {
    const result = fn();
    const { patches, effects } = state.pending;
    state.pending = null;
    if (patches.length > 0 && (effects?.length || !leavesNoTrace(before, getShapes(), patches))) pushEntry({ label, patches, effects });
    if (patches.some((p) => p.op === 'remove')) useEditorUiStore.getState().markDirty(true);
    return result;
  } catch (err) {
    const { patches } = state.pending;
    state.pending = null;
    if (patches.length > 0) setShapes(applyPatches(getShapes(), invertPatches(patches)));
    throw err;
  }
}

/**
 * A mark inside the open transaction: the function it returns takes back everything
 * committed since, and the transaction goes on. Outside one it does nothing.
 */
export function savepoint(): () => void {
  const pending = state.pending;
  if (!pending) return () => {};
  const at = pending.patches.length;
  return () => {
    const since = pending.patches.splice(at);
    if (since.length) setShapes(applyPatches(getShapes(), invertPatches(since)));
  };
}

/** true: a drawing dragged whole settles its own rooms at release. 'all': a copy of walls settles every room it makes. */
export type SettleRooms = boolean | 'all';

/** Each wall the gesture moved, from where it stood when the gesture began to where it stands now; added walls left out. */
function wholeMoves(patches: Patch[]): Patch[] {
  const added = new Set(patches.flatMap((p) => (p.op === 'add' ? [p.shape.id] : [])));
  const moves = new Map<string, Extract<Patch, { op: 'update' }>>();
  for (const p of patches) {
    if (p.op !== 'update' || added.has(p.id)) continue;
    const first = moves.get(p.id);
    moves.set(p.id, first ? { ...first, after: { ...first.after, ...p.after } } : p);
  }
  return [...moves.values()];
}

/**
 * Pointer-gesture variant of transaction(): open at drag start, flush at
 * drag end. Commits in between accumulate into one undo entry.
 *
 * `hideOverlays: false` for a gesture made IN an overlay (a slider in the
 * selection bar): hiding the bar would unmount the slider mid-drag, its
 * pointerup would never come, and the bar would stay hidden.
 */
export function beginGesture(
  label: string,
  { hideOverlays = true, settleRooms = false }: { hideOverlays?: boolean; settleRooms?: SettleRooms } = {}
): void {
  if (state.pending) return; // nested — outer gesture/transaction wins
  state.pending = { label, patches: [], ...(settleRooms ? { settleRooms } : {}) };
  if (hideOverlays) useEditorUiStore.getState().setGestureActive(true);
}

export function endGesture(): void {
  useEditorUiStore.getState().setGestureActive(false);
  if (!state.pending) return;
  if (state.pending.settleRooms) {
    // The rooms the walls make where the drawing was let go, in the same step: one Ångra takes it all back. Only
    // the dragged drawing's own rooms: a room it never touched keeps its shape, as it was before the drag.
    // A copy of walls alone is drawn walls: where it lands it closes and splits rooms as drawing them there would.
    const all = state.pending.settleRooms === 'all';
    state.pending.settleRooms = false;
    const idOf = (p: Patch) => (p.op === 'update' ? p.id : p.shape.id);
    const dragged = new Set(state.pending.patches.map(idOf));
    const own = (p: Patch) => all || (p.op !== 'add' && dragged.has(idOf(p)));
    const rooms = buildRoomReconcilePatches(getShapes()).filter(own);
    const merged = takeMergedRoomsWithRecord().filter((m) => all || dragged.has(m.shapeId));
    if (rooms.length) commit(state.pending.label, rooms);
    // Rooms no closed loop holds follow the walls they lay against when the drag began; never a copy's new walls.
    const follow = buildFreeRoomFollowPatches(wholeMoves(state.pending.patches), getShapes());
    if (follow.length) commit(state.pending.label, follow);
    if (merged.length) {
      useFloorMapStore.getState().setPendingRoomShapeDeletion({ shapeIds: merged.map((m) => m.shapeId), rooms: merged, via: 'v2' });
    }
  }
  const { label, patches, effects } = state.pending;
  state.pending = null;
  if (patches.length > 0) pushEntry({ label, patches, effects });
}

/**
 * Tie a side effect to the step the last command just made (or to the open
 * transaction). Call it right after execute(); if that command changed
 * nothing there is no step, and the effect is not attached to an older one.
 */
export function attachEffect(effect: HistoryEffect): boolean {
  const target = state.pending ?? state.fresh;
  if (!target) return false;
  (target.effects ??= []).push(effect);
  return true;
}

/**
 * Run `fn` as part of the step that added `shapeId`, when that step is still
 * the latest: the answer to the naming card belongs to the gesture that drew
 * the room, so one Ångra takes the room and its name together (F412), and
 * answering never empties Gör om. Otherwise `fn` makes its own step.
 * Returns whether it joined.
 */
/** The step Ångra would take back now (identity only: a toast's Ångra checks it is still its own). */
export function latestStep(): HistoryEntry | null {
  return state.undoStack[state.undoStack.length - 1] ?? null;
}

/** Whether the latest step on the undo stack is the one that added this shape. */
export function latestStepAdded(shapeId: string): boolean {
  const top = state.undoStack[state.undoStack.length - 1];
  return !state.pending && !!top && top.patches.some((p) => p.op === 'add' && p.shape.id === shapeId);
}

export function joinStepThatAdded(shapeId: string, fn: () => void): boolean {
  const top = state.undoStack[state.undoStack.length - 1];
  if (!latestStepAdded(shapeId)) {
    fn();
    return false;
  }
  const redoStack = state.redoStack;
  state.pending = { label: top.label, patches: top.patches, effects: top.effects };
  try {
    fn();
  } finally {
    // commit() pushed straight into the step's own patch list.
    top.effects = state.pending?.effects;
    state.pending = null;
    state.fresh = top;
    state.redoStack = redoStack;
    syncUiFlags();
  }
  return true;
}

/**
 * Undo/redo clear the selection — except what the open details panel shows
 * (the object, wall or room, or every shape in the panel for several), if it still exists: Cmd+Z after typing a width must show the
 * old width in the panel, not close it. A selection the step only changed
 * (arranged, moved, resized — nothing added or removed) stays too: undo one
 * arrangement, try another.
 */
function keepDetailsSelection(entry: HistoryEntry): void {
  const ui = useEditorUiStore.getState();
  const store0 = useFloorMapStore.getState();
  const selected = new Set(store0.selectedShapeIds);
  const onlyChangedSelected =
    entry.patches.length > 0 && entry.patches.every((p) => p.op === 'update' && selected.has(p.id));
  if (onlyChangedSelected) return;
  // The panel for several keeps all of them that still exist.
  if (ui.multiDetailsOpen) {
    const ids = new Set(getShapes().map((s) => s.id));
    const still = store0.selectedShapeIds.filter((id) => ids.has(id));
    if (still.length > 1) {
      store0.setSelectedShapeIds(still);
      return;
    }
  }
  const keep = ui.objectDetailsId ?? ui.wallDetailsId ?? ui.roomPanelId ?? ui.openingDetailsId;
  const store = useFloorMapStore.getState();
  if (keep && getShapes().some((s) => s.id === keep)) store.setSelectedShapeIds([keep]);
  else store.clearSelection();
}

export function undo(): HistoryEntry | null {
  const entry = state.undoStack.pop();
  if (!entry) return null;
  roomsToName.clear();
  setShapes(applyPatches(getShapes(), invertPatches(entry.patches)));
  entry.effects?.slice().reverse().forEach((e) => e.undo());
  state.fresh = null;
  state.redoStack.push(entry);
  keepDetailsSelection(entry);
  useEditorUiStore.getState().markDirty();
  syncUiFlags();
  return entry;
}

/**
 * Takes back the latest step when it carries this label, and forgets it: a preview drawn into the plan
 * while something is being confirmed, which neither ⌘Z nor ⌘⇧Z should bring back.
 */
export function takeBackPreview(label: string): boolean {
  const entry = state.undoStack[state.undoStack.length - 1];
  if (!entry || entry.label !== label) return false;
  state.undoStack.pop();
  roomsToName.clear();
  setShapes(applyPatches(getShapes(), invertPatches(entry.patches)));
  entry.effects?.slice().reverse().forEach((e) => e.undo());
  state.fresh = null;
  useEditorUiStore.getState().markDirty();
  syncUiFlags();
  return true;
}

export function redo(): HistoryEntry | null {
  const entry = state.redoStack.pop();
  if (!entry) return null;
  roomsToName.clear();
  setShapes(applyPatches(getShapes(), entry.patches));
  entry.effects?.forEach((e) => e.redo());
  state.fresh = null;
  state.undoStack.push(entry);
  keepDetailsSelection(entry);
  useEditorUiStore.getState().markDirty();
  syncUiFlags();
  return entry;
}

export function canUndo(): boolean {
  return state.undoStack.length > 0;
}

export function canRedo(): boolean {
  return state.redoStack.length > 0;
}

/**
 * Brings a freshly loaded plan's rooms to their walls (inner faces, since
 * 2026-10-12) without an undo step: nobody did anything, the measure changed.
 * Returns whether anything moved, so the caller can save it.
 */
export function settleLoadedRooms(): boolean {
  const patches = buildRoomReconcilePatches(getShapes(), { reshapeOnly: true });
  if (patches.length === 0) return false;
  setShapes(applyPatches(getShapes(), patches));
  return true;
}

/** The steps Ångra can take back, oldest first: read by "Tidigare" on what is selected (earlier/earlier.ts). */
export function historyEntries(): readonly HistoryEntry[] {
  return state.undoStack;
}

/** Reset history — called when a different plan's shapes are loaded. */
export function resetHistory() {
  state.undoStack = [];
  state.redoStack = [];
  state.pending = null;
  state.fresh = null;
  roomsToName.clear();
  syncUiFlags();
}
