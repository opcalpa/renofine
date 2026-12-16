/**
 * Room naming + rooms-table sync for the v2 editor.
 *
 * - When a new auto-room has been stable for a moment, the naming dialog
 *   opens: name it (creates a rooms row → feeds Rumshantering/estimation) or
 *   link an existing unplaced project room (link-first, no duplicates).
 * - Double-clicking a room re-opens the dialog (via uiStore.namingShapeId).
 * - Linked rooms get area/perimeter/position synced to their rooms row,
 *   debounced after wall edits.
 */

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { NameRoomDialog } from '../NameRoomDialog';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { execute } from './core/commands';
import { forgetRoomToName, joinStepThatAdded, latestStepAdded, mayAskRoomName, redo, undo } from './core/executor';
import {
  clearDrawnRoomRow,
  insertRoomRow,
  roomSyncKey,
  updateRoomRow,
  fetchUnplacedRooms,
  ProjectRoomOption,
} from './sync/roomTableSync';
import { roomsWithoutRow, matchRoomsByName } from './sync/importedRoomRows';
import { writesToProject } from './sync/projectWrites';
import { isOwnSheet } from './sync/demoDraft';
import { FloorMapShape } from '../types';
import { enrichStoreShapesWithRoomData } from '../utils/roomSurfaceSync';
import { fixtureSignsInRoom, roomTypeAfterRename, roomTypeFromFixtures, type RoomType } from '../utils/roomType';

// Short: the question belongs to the gesture that made the room, not to
// whatever the user moved on to (a late dialog read as a lost click).
const NAMING_STABILITY_MS = 500;
const ROOM_SYNC_DEBOUNCE_MS = 2500;
const IMPORTED_ROWS_DEBOUNCE_MS = 1500;

/** The half of the screen the room is NOT in, so the question never hides its answer. */
function sideAwayFrom(room: FloorMapShape): 'left' | 'right' {
  const points = (room.coordinates as { points?: { x: number }[] }).points ?? [];
  if (points.length === 0) return 'right';
  const { zoom, panX } = useFloorMapStore.getState().viewState;
  const centre = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  return centre * zoom + panX > window.innerWidth / 2 ? 'left' : 'right';
}

interface RoomNamingControllerProps {
  isReadOnly?: boolean;
  /** The demo writes nothing: a room is named on the drawing only, without a refused insert and its error. */
  isDemo?: boolean;
}

export const RoomNamingController = ({ isReadOnly, isDemo }: RoomNamingControllerProps) => {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const currentProjectId = useFloorMapStore((s) => s.currentProjectId);
  const namingShapeId = useEditorUiStore((s) => s.namingShapeId);
  const setNamingShapeId = useEditorUiStore((s) => s.setNamingShapeId);
  const dirtyCounter = useEditorUiStore((s) => s.dirtyCounter);
  // While a layer is being traced the panel is asking its own questions; a
  // naming dialog on top of it hides the plan being judged (skiva 3).
  const tracing = useEditorUiStore((s) => s.traceLayerId !== null);

  const [projectRooms, setProjectRooms] = useState<ProjectRoomOption[]>([]);
  const lastSyncedKeys = useRef(new Map<string, string>());
  /** Linked rooms seen on a plan: one that vanishes from its loaded plan was deleted, and its drawn measures go. */
  const seenOnPlan = useRef(new Map<string, string>());

  const namingShape = namingShapeId ? shapes.find((s) => s.id === namingShapeId) ?? null : null;
  const namingSide = namingShape ? sideAwayFrom(namingShape) : 'right';
  const suggestedType = namingShape ? roomTypeFromFixtures(fixtureSignsInRoom(namingShape, shapes)) ?? undefined : undefined;

  // Queue: first stable unnamed auto-room opens the dialog.
  useEffect(() => {
    if (isReadOnly || namingShapeId || tracing) return;
    const candidate = shapes.find(
      (s) =>
        s.type === 'room' &&
        (s.planId === currentPlanId || !s.planId) &&
        s.metadata?.needsNaming &&
        !s.metadata?.detached &&
        // Each room is asked once, right after the step that drew it. Ångra/Gör om
        // never ask (Cowork F210, Code F410), nor does a look at the wall view that
        // remounts this controller: the executor keeps the list, not this component.
        mayAskRoomName(s.id)
    );
    if (!candidate) return;
    const timer = setTimeout(() => {
      // Still present and still unnamed after the stability window?
      const fresh = useFloorMapStore
        .getState()
        .shapes.find((s) => s.id === candidate.id && s.metadata?.needsNaming && !s.metadata?.detached);
      if (!fresh || !mayAskRoomName(fresh.id)) return;
      forgetRoomToName(fresh.id);
      setNamingShapeId(fresh.id);
    }, NAMING_STABILITY_MS);
    return () => clearTimeout(timer);
  }, [shapes, currentPlanId, isReadOnly, namingShapeId, setNamingShapeId, tracing]);

  // Load link-first options when the dialog opens.
  useEffect(() => {
    if (!namingShape || !currentProjectId) return;
    // Her own sheet lives on the example project's id: its rooms are not hers to link to (4 nov: "Kök" got the
    // example kitchen's finishes).
    if (isOwnSheet()) {
      setProjectRooms([]);
      return;
    }
    const placedRoomIds = useFloorMapStore
      .getState()
      .shapes.filter((s) => s.type === 'room' && s.roomId)
      .map((s) => s.roomId!) as string[];
    fetchUnplacedRooms(currentProjectId, placedRoomIds, useFloorMapStore.getState().currentPlanId).then(setProjectRooms);
  }, [namingShape?.id, currentProjectId]);

  // Debounced rooms-row sync for linked rooms after wall edits.
  useEffect(() => {
    if (isReadOnly || dirtyCounter === 0) return;
    const timer = setTimeout(() => {
      const shapes = useFloorMapStore.getState().shapes;
      const linked = shapes.filter(
          (s): s is FloorMapShape =>
            s.type === 'room' && !!s.roomId && !s.metadata?.detached
        );
      const { currentPlanId: planId, loadedPlanId } = useFloorMapStore.getState();
      if (planId && loadedPlanId === planId) {
        const present = new Set(shapes.filter((s) => s.type === 'room' && s.roomId).map((s) => s.roomId!));
        for (const [roomId, seenPlan] of seenOnPlan.current) {
          if (seenPlan !== planId || present.has(roomId)) continue;
          seenOnPlan.current.delete(roomId);
          lastSyncedKeys.current.delete(roomId);
          void clearDrawnRoomRow(roomId);
        }
        for (const room of linked) seenOnPlan.current.set(room.roomId!, room.planId ?? planId);
      }
      for (const room of linked) {
        const syncKey = roomSyncKey(room, shapes);
        if (lastSyncedKeys.current.get(room.roomId!) === syncKey) continue;
        updateRoomRow(room, shapes).then((ok) => {
          if (ok) lastSyncedKeys.current.set(room.roomId!, syncKey);
        });
      }
    }, ROOM_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [dirtyCounter, isReadOnly]);

  // Every room on the plan gets its rooms row (F701, F801), not only one named in the card.
  const linkingImported = useRef(false);
  useEffect(() => {
    if (isReadOnly || isDemo || !currentProjectId || !writesToProject()) return;
    const { loadedPlanId } = useFloorMapStore.getState();
    if (!currentPlanId || loadedPlanId !== currentPlanId) return;
    if (!roomsWithoutRow(shapes, currentPlanId).length) return;
    const timer = setTimeout(async () => {
      if (linkingImported.current) return;
      linkingImported.current = true;
      try {
        const now = useFloorMapStore.getState().shapes;
        const rooms = roomsWithoutRow(now, currentPlanId);
        const placed = now.filter((s) => s.type === 'room' && s.roomId).map((s) => s.roomId!);
        const taken = matchRoomsByName(rooms, await fetchUnplacedRooms(currentProjectId, placed, currentPlanId));
        const linked = new Map<string, string>();
        const made = new Set<string>();
        for (const room of rooms) {
          const takenId = taken.get(room.id);
          const id = takenId ?? (await insertRoomRow(currentProjectId, room, room.name!.trim(), now));
          if (id) linked.set(room.id, id);
          if (id && !takenId) made.add(room.id);
        }
        if (!linked.size) return;
        // A row made here goes again with "Det här är inget rum" (autoRow); one the project had stays.
        useFloorMapStore.setState({
          shapes: useFloorMapStore
            .getState()
            .shapes.map((s) =>
              linked.has(s.id) && !s.roomId
                ? { ...s, roomId: linked.get(s.id), ...(made.has(s.id) ? { metadata: { ...s.metadata, autoRow: true } } : {}) }
                : s
            ),
        });
        const linkedToExisting = [...taken.keys()].filter((id) => linked.has(id));
        if (linkedToExisting.length) {
          await enrichStoreShapesWithRoomData({ onlyIds: linkedToExisting, fillOnly: true });
        }
        // The save writes room_id; the row sync after it writes the drawn measures of the rows taken by name.
        useEditorUiStore.getState().markDirty();
      } finally {
        linkingImported.current = false;
      }
    }, IMPORTED_ROWS_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [shapes, currentPlanId, currentProjectId, isReadOnly, isDemo]);

  /**
   * The answer joins the step that drew the room while that step is still the
   * latest, so one Ångra takes room and name together (F412). Reads the shape
   * fresh: the answer may come after an await, and a stale copy would undo
   * whatever changed in between.
   */
  const clearNeedsNaming = (shape: FloorMapShape, extra: Partial<FloorMapShape> = {}) => {
    joinStepThatAdded(shape.id, () => {
      const current = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
      if (!current) return;
      execute('shape.update', {
        id: current.id,
        updates: {
          ...extra,
          metadata: { ...current.metadata, ...(extra.metadata ?? {}), needsNaming: undefined },
        },
      });
    });
  };

  const handleConfirm = async (roomName: string, color?: string, existingRoomId?: string, chip?: RoomType) => {
    const shape = namingShape;
    setNamingShapeId(null);
    if (!shape) return;
    // A chip chooses the type; otherwise the name decides, or the room keeps the type it had
    // (a renamed balcony stays outdoors, a "Kök" renamed "Rum 2" stays a kitchen).
    const typed = { metadata: { roomType: chip ?? roomTypeAfterRename(shape, roomName), outdoor: undefined } };

    if (existingRoomId) {
      clearNeedsNaming(shape, { roomId: existingRoomId, name: roomName, color, ...typed });
      const updated = useFloorMapStore.getState().shapes.find((s) => s.id === shape.id);
      if (updated) await updateRoomRow(updated, useFloorMapStore.getState().shapes);
      // Pull the room's finishes (tint/pattern/wall colour) onto the shape
      // right away — linking should bring the whole room, not just the name.
      await enrichStoreShapesWithRoomData({ onlyIds: [shape.id], fillOnly: true });
      toast.success(t('floormap.roomLinked', 'Rummet heter nu {{name}} och har fått det rummets uppgifter', { name: roomName }));
      return;
    }

    if (!currentProjectId) return;
    if (isDemo) {
      clearNeedsNaming(shape, { name: roomName, color, ...typed });
      // "Resten räknas fram" (beslut 4 nov § 2): on her own sheet the room shows what it adds up to the moment
      // it has a name, with Mängder unfolded, so the counting is seen without looking for it.
      if (isOwnSheet()) {
        useFloorMapStore.getState().setSelectedShapeIds([shape.id]);
        useEditorUiStore.getState().setRoomPanelId(shape.id, null, 'room-takeoff');
      }
      return;
    }
    const named = { ...shape, name: roomName, metadata: { ...shape.metadata, ...typed.metadata } };
    const newRoomId = await insertRoomRow(currentProjectId, named, roomName, useFloorMapStore.getState().shapes);
    if (newRoomId) {
      clearNeedsNaming(shape, { roomId: newRoomId, name: roomName, color, ...typed });
      toast.success(t('floormap.roomSaved', 'Rummet "{{name}}" sparades i projektet', { name: roomName }));
    } else {
      // Keep the canvas room usable even when the row can't be written
      // (e.g. guest mode / RLS) — honest about what didn't happen.
      clearNeedsNaming(shape, { name: roomName, color, ...typed });
      toast.error(
        t('floormap.roomSaveFailed', 'Kunde inte spara rummet i projektet — det finns kvar på ritningen')
      );
    }
  };

  /**
   * Closing changes nothing she can see, so it is never a step of its own: the
   * flag goes with the step that drew the room, or stays (it asks nothing now).
   * A step of its own took one Ångra that did nothing visible (F412) and
   * emptied Gör om (F410).
   */
  const handleCancel = () => {
    const shape = namingShape;
    setNamingShapeId(null);
    if (shape?.metadata?.needsNaming && latestStepAdded(shape.id)) clearNeedsNaming(shape);
  };

  return (
    <NameRoomDialog
      open={!!namingShape && !tracing}
      onOpenChange={(open) => {
        if (!open) handleCancel();
      }}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
      onEscape={() => {
        // The room just drawn stays, the drawing tool goes (Cowork F806: Esc only closed this card).
        const store = useFloorMapStore.getState();
        if (store.activeTool !== 'select') store.setActiveTool('select');
      }}
      modal={false}
      side={namingSide}
      defaultName={namingShape?.name ?? ''}
      projectRooms={projectRooms}
      suggestedType={suggestedType}
      onHistoryKey={(isRedo) => {
        handleCancel();
        if (isRedo) redo();
        else undo();
      }}
    />
  );
};
