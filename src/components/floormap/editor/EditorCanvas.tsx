/**
 * EditorCanvas — the v2 floor plan canvas (behind the editorV2 flag).
 *
 * Owns the Konva stage, view transform (wheel zoom to cursor, space-drag
 * pan), the ToolController pipeline, plan shape load/save, and the layer
 * stack: grid → legacy shapes → mitered walls → overlay. All mutations go
 * through editor commands; history lives in the patch executor.
 */

import { standingUnderFlat } from './objects/flatHit';
import { pointInPolygon } from './geometry/pointInPolygon';
import { sortAdded, onlyDrawings } from '../import/sortAdded';
import { useAddStore } from '../import/addStore';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useStageShapes } from './phaseState';
import { Stage, Layer } from 'react-konva';
import Konva from 'konva';
import { KonvaEventObject } from 'konva/lib/Node';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { storeReaders } from './debug/storeReaders';
import { FloorMapShape } from '../types';
import { supabase } from '@/integrations/supabase/client';
import { loadShapesForPlan } from '../utils/plans';
import {
  enrichShapesWithRoomData,
  enrichStoreShapesWithRoomData,
} from '../utils/roomSurfaceSync';
import { BoardLayer } from './render/BoardLayer';
import { useBoardSheet } from './render/useBoardSheet';
import { EmptyPlanInvite } from './EmptyPlanInvite';
import { ClearPlanDialog } from './ClearPlanDialog';
import { calculateFitToContent, fitPadding } from '../canvas/utils/fitToContent';
import { EditorHud } from './EditorHud';
import { HoverRow } from './HoverRow';
import { FloatingSelectionToolbar } from './FloatingSelectionToolbar';
import { EditorContextMenu } from './EditorContextMenu';
import { wheelZoomFactor, zoomAbout } from './core/wheelZoom';
import { useArrangeShortcuts } from './ArrangeMenu';
import { ZoomCluster } from './ZoomCluster';
import { LegendDock } from './LegendDock';
import { InstructionCallouts } from './instructions/InstructionCallouts';
import { instructionsOf, MAX_FREE, SIZES } from './instructions/callouts';
import { holdScratch } from './sync/projectWrites';
import { PlanTakeoffDialog } from './PlanTakeoffDialog';
import { WallLengthEditor } from './WallLengthEditor';
import { ObjectSizeEditor } from './ObjectSizeEditor';
import { CalibrationEditor } from './CalibrationEditor';
import { TraceLayerPanel } from './TraceLayerPanel';
import { ImportStagesPanel } from './ImportStagesPanel';
import { ImportQuestionsPanel } from './ImportQuestionsPanel';
import { WallViewsDock } from './ElevationSheetChoice';
import { TextEditor } from './TextEditor';
import { RoomNamingController } from './RoomNamingController';
import { WallsLayer } from './render/WallsLayer';
import { roomLabelPlacements } from './render/roomLabels';
import { planObjectBoxes } from './geometry/dimensionLabels';
import { DimensionChainLayer } from './render/DimensionChainLayer';
import { HIDE_KEYS } from './planLayers';
import { ImagesOnTop, LegacyShapesLayer } from './render/LegacyShapesLayer';
import { RoomVertexGrips } from './render/RoomVertexGrips';
import { RoomSelectionOutline } from './render/RoomSelectionOutline';
import { PhotoLookLayer } from './render/PhotoLookLayer';
import { KeyboardShortcutsDialog } from './KeyboardShortcutsDialog';
import { ObjectsLayer } from './render/ObjectsLayer';
import { OpeningsLayer } from './render/OpeningsLayer';
import { ImportPreviewLayer } from './render/ImportPreviewLayer';
import { OverlayLayer } from './render/OverlayLayer';
import { ResizeTransformer } from './render/ResizeTransformer';
import { ToolController } from './tools/ToolController';
import { resetHistory, canUndo, canRedo, undo, redo, settleLoadedRooms } from './core/executor';
import { execute } from './core/commands';
import { migrateShapes } from './migration/migrateShapes';
import { computeObjectPlacement, placeObjectWithLinkage } from './objects/placeObject';
import { placeRoomOnPlan } from './placeRoomFromList';
import { useEditorUiStore } from './state/uiStore';
import { isDrawingFile, useDrawingHandoff } from './state/drawingHandoff';
import { readDroppedItems } from '@/lib/dropTree';
import { openAdded } from '../import/addedFiles';
import { sayingSoWhenMany } from '../import/sayingSoWhenMany';
import { useAutosave } from './sync/useAutosave';
import { openGuestView } from './proposals/useGuestEdits';
import { startObjectRoomMirror } from './sync/objectRoomMirror';
import { clearDemoDraft, isOwnSheet, readDemoDraft, setDemoBaseline, startOwnSheetOver, takeCarriedFromStage, writeDemoDraft } from './sync/demoDraft';
import { drawDraftRooms, type DraftRoomLoop } from './sync/draftRooms';
import { formatWorldAsMm, mmToWorld } from './core/units';
import { findNearestWall } from './geometry/openingGeometry';
import { homeEvent } from './sync/plannerHomeEvents';
import { useViewerGestures } from './viewerGestures';
import { RevisionCloudsLayer } from './render/RevisionCloudsLayer';
import { OriginalGhostLayer } from './originals/OriginalGhostLayer';
import { VersionsPanel } from './versions/VersionsPanel';
import { ChangesBanner } from './versions/ChangesBanner';
import { useVersionsLoader } from './versions/useVersionsLoader';
import { useKeepSelectionAboveSheet, useKeepSelectionBesidePanel } from './useKeepSelectionBesidePanel';

// Once per visit, not once per mount: back from the wall view or 3D the
// canvas remounts, and the notice came back every time (C-F15).
let demoNoticeShownThisVisit = false;

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;

// v2 defaults wall dimensions ON (click-a-label editing depends on seeing
// them) while the shared store default is off for v1's hover-tooltip model.
// Applied once per session so the view-settings toggle still sticks.
let v2DimensionDefaultApplied = false;

interface EditorCanvasProps {
  isReadOnly?: boolean;
  /**
   * The public demo. Drawing is allowed — trying the tool IS the point — but
   * nothing may be written: the guest owns no project, so RLS refuses every
   * shape. The legacy canvas had this guard; v2 was born without it and spent
   * every 2.5 seconds telling guests their work was "saved offline".
   */
  isDemo?: boolean;
  /** Bumped when room details change — re-merges room finishes onto shapes. */
  roomDataVersion?: number;
  /**
   * The drawing alone, as on the landing page's scene: no HUD, legend, versions
   * or zoom cluster, and the plain wheel scrolls the page instead of the plan
   * (pinch and ctrl/cmd + wheel still zoom), so a visitor never gets stuck in it.
   */
  bare?: boolean;
  /** With `bare`: still show the instruction notes in the margin (the landing page's scene shows them). */
  instructions?: boolean;
  /**
   * With `isDemo`: the landing page's scene. The visitor may change the example, but the
   * changes live in this page only: no draft is read or written, so "Rita upp bostaden"
   * still opens her own sheet. The scene hands the drawing on when she asks (StageDrawing).
   * Files dropped here are not taken in either; the scene has no import.
   */
  scratch?: boolean;
  /**
   * Someone with the drawing's link, on a computer (beslut-fable-2026-12-15-foresla-andringar § 2): she draws as if the
   * drawing were hers, nothing is written to the owner's project, and her edits are kept as a proposal (useGuestEdits).
   */
  proposes?: boolean;
  /** Where the guest's edits start counting; owned by FloorMapEditor so 3D and the wall view count too. */
  guestLoadDirtyRef?: MutableRefObject<number>;
}

export const EditorCanvas = ({ isReadOnly, isDemo, roomDataVersion, bare, instructions, scratch, proposes, guestLoadDirtyRef }: EditorCanvasProps) => {
  useArrangeShortcuts(!isReadOnly);
  useVersionsLoader({ isDemo, isReadOnly });
  const { t, i18n } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  useKeepSelectionBesidePanel(containerRef);
  useKeepSelectionAboveSheet(containerRef);
  const [fileDragOver, setFileDragOver] = useState(false);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; wallAt: { wallId: string; t: number } | null; world: { x: number; y: number } | null } | null>(null);

  // Right-click: select the shape under the pointer (if any) and open the
  // context menu at the cursor. Suppressed in read-only mode.
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const stage = stageRef.current;
    let wallAt: { wallId: string; t: number } | null = null;
    let world: { x: number; y: number } | null = null;
    if (stage) {
      stage.setPointersPositions(e.nativeEvent);
      const pos = stage.getPointerPosition();
      const hit = pos ? stage.getIntersection(pos) : null;
      // A room's name is its grip: a right-click on it is a right-click on the room.
      const raw = hit?.name();
      let name = raw?.startsWith('roomlabel:') ? raw.slice('roomlabel:'.length) : raw;
      const store = useFloorMapStore.getState();
      const { panX, panY, zoom } = store.viewState;
      world = pos ? { x: (pos.x - panX) / zoom, y: (pos.y - panY) / zoom } : null;
      // An outlet's symbol over a cabinet is the outlet only on the outlet itself (as a click, ToolController).
      const hitShape = name ? store.shapes.find((s) => s.id === name) : undefined;
      const standing = hitShape && world ? standingUnderFlat(world, hitShape, store.shapes, zoom, store.currentPlanId) : null;
      if (standing) name = standing.id;
      if (name && store.shapes.some((s) => s.id === name) && !store.selectedShapeIds.includes(name)) {
        store.setSelectedShapeIds([name]);
      }
      // A right-click on a wall can set a door or window in at that spot.
      const near = world ? findNearestWall(world, store.shapes, store.currentPlanId, 8 / zoom + mmToWorld(150)) : null;
      wallAt = near ? { wallId: near.wall.id, t: near.t } : null;
    }
    setContextMenu({ x: e.clientX, y: e.clientY, wallAt, world });
  };

  const allShapes = useFloorMapStore((s) => s.shapes);
  // Fasning's stage (Visning): the rivningsplan leaves out what is new, the finished layout what is torn out.
  const shapes = useStageShapes(allShapes);
  const currentPlanId = useFloorMapStore((s) => s.currentPlanId);
  const selectedShapeIds = useFloorMapStore((s) => s.selectedShapeIds);
  const viewState = useFloorMapStore((s) => s.viewState);
  const activeTool = useFloorMapStore((s) => s.activeTool);
  const scaleSettings = useFloorMapStore((s) => s.scaleSettings);
  const projectSettings = useFloorMapStore((s) => s.projectSettings);
  const showAreaLabels = projectSettings.showAreaLabels ?? true;
  const roomLabels = useMemo(
    () => roomLabelPlacements(shapes, currentPlanId, showAreaLabels, t),
    [shapes, currentPlanId, showAreaLabels, t],
  );
  const hiddenCategories = projectSettings.hiddenObjectCategories;
  const objectBoxes = useMemo(
    () => planObjectBoxes(shapes, currentPlanId, hiddenCategories ?? []),
    [shapes, currentPlanId, hiddenCategories],
  );
  const dirtyCounter = useEditorUiStore((s) => s.dirtyCounter);
  // Dirty count after the plan loaded (rooms settled on load are not an edit).
  const ownLoadDirtyRef = useRef(0);
  const loadDirtyRef = guestLoadDirtyRef ?? ownLoadDirtyRef;

  const controller = useMemo(() => new ToolController(), []);

  useEffect(() => {
    if (v2DimensionDefaultApplied) return;
    v2DimensionDefaultApplied = true;
    const store = useFloorMapStore.getState();
    if (!store.projectSettings.showDimensions) store.toggleDimensions();
  }, []);

  // Container-driven stage sizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    setSize({ width: el.clientWidth, height: el.clientHeight });
    return () => observer.disconnect();
  }, []);

  const sheet = useBoardSheet({
    shapes,
    planId: currentPlanId,
    view: viewState,
    size,
    worldPerMm: scaleSettings.pixelsPerMm || 0.1,
    isReadOnly,
  });

  const isDemoRef = useRef(isDemo);
  isDemoRef.current = isDemo;
  // The demo's drawing is kept in this browser, except in the landing page's scene.
  const keepsDraft = !!isDemo && !scratch;
  // A scratch canvas changes only this page: no helper writes to the project's tables while it is up.
  // The guest's hold lives in FloorMapEditor, for every view.
  useEffect(() => (scratch ? holdScratch() : undefined), [scratch]);
  const proposesRef = useRef(proposes);
  proposesRef.current = proposes;
  const keepsDraftRef = useRef(keepsDraft);
  keepsDraftRef.current = keepsDraft;
  const announceDraft = useCallback(
    (savedAt: string, original: FloorMapShape[]) => {
      // She just carried it here from the landing page's scene: nothing to tell her (blind review 4 nov).
      if (takeCarriedFromStage()) return;
      const when = new Date(savedAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' });
      toast.info(t('floormap.draftRestored', 'Din ritning från {{when}} finns kvar.', { when }), {
        // Long enough to find "Börja om" after a reload, guide and all.
        duration: 15000,
        // Throwing the drawing away is never the green button, and never one click (3a's blind review).
        cancel: {
          label: t('floormap.draftStartOver', 'Börja om'),
          onClick: () => {
            toast.warning(t('floormap.draftStartOverAsk', 'Börja om?'), {
              description: t('floormap.draftStartOverLoses', 'Det du ritat försvinner.'),
              duration: 15000,
              action: { label: t('floormap.draftKeep', 'Behåll ritningen'), onClick: () => undefined },
              cancel: {
                label: t('floormap.draftStartOverYes', 'Ja, börja om'),
                onClick: () => {
                  // Her own sheet starts over empty; only the example goes back to the example.
                  const own = isOwnSheet();
                  if (own) startOwnSheetOver();
                  else clearDemoDraft();
                  useFloorMapStore.getState().setShapes(own ? [] : original);
                  resetHistory();
                },
              },
            });
          },
        },
      });
    },
    [t, i18n.language]
  );
  const announceDraftRef = useRef(announceDraft);
  announceDraftRef.current = announceDraft;
  const announceGuideRooms = useCallback(
    (rooms: DraftRoomLoop[]) => {
      const list = rooms
        .map((r) =>
          t('floormap.guideRoomSize', '{{name}} ({{w}} × {{d}} invändigt)', {
            name: r.name,
            w: formatWorldAsMm(mmToWorld(r.widthMm)),
            d: formatWorldAsMm(mmToWorld(r.depthMm)),
          })
        )
        .join(', ');
      // A phone looks, a computer draws: the phone's line does not promise a drag it cannot do (ux-rond 13 nov).
      const phone = window.matchMedia('(max-width: 767px)').matches;
      toast.info(phone
        ? t('floormap.guideRoomsDrawnPhone', 'Här är {{rooms}}, med måtten du skrev. Nyp för att zooma. Rita och ändra gör du på en dator.', { rooms: list })
        : t('floormap.guideRoomsDrawn', 'Här är {{rooms}}, med måtten du skrev. Dra i en vägg för att ändra dem.', { rooms: list }), {
        duration: 12000,
      });
    },
    [t]
  );
  const announceGuideRoomsRef = useRef(announceGuideRooms);
  announceGuideRoomsRef.current = announceGuideRooms;

  // Load shapes for the current plan, then zoom to fit its content so
  // freshly imported plans (AI import lands on a new plan) are visible
  // immediately instead of sitting off-screen.
  useEffect(() => {
    if (!currentPlanId) return;
    // Back from the wall view or 3D, the canvas remounts on a plan the store
    // already holds — and holds newer than the database (autosave lags, the
    // demo never saves). Reloading would bring deleted shapes back and wipe
    // the undo history.
    const held = useFloorMapStore.getState();
    if (held.loadedPlanId === currentPlanId && held.shapes.every((s) => !s.planId || s.planId === currentPlanId)) return;
    let cancelled = false;
    (async () => {
      const fromDatabase = await enrichShapesWithRoomData(
        migrateShapes(await loadShapesForPlan(currentPlanId))
      );
      if (cancelled) return;
      if (proposesRef.current) {
        await openGuestView(currentPlanId, fromDatabase);
        if (cancelled) return;
        loadDirtyRef.current = useEditorUiStore.getState().dirtyCounter;
        useFloorMapStore.getState().setLoadedPlanId(currentPlanId);
        const el = containerRef.current;
        const planShapes = useFloorMapStore.getState().shapes.filter((s) => s.planId === currentPlanId || !s.planId);
        const fitted = el && planShapes.length > 0 ? calculateFitToContent(planShapes, el.clientWidth, el.clientHeight, fitPadding()) : null;
        if (fitted) useFloorMapStore.getState().setViewState(fitted);
        return;
      }
      // The demo's visitor gets back what they drew here last time.
      const draft = keepsDraftRef.current ? readDemoDraft(currentPlanId) : null;
      const loaded = draft ? draft.shapes : fromDatabase;

      // The user may have drawn while the plan was still loading (plan id
      // resolves asynchronously on first open). Never wipe those edits —
      // merge them on top of the loaded shapes and adopt them into the plan.
      const store = useFloorMapStore.getState();
      const loadedIds = new Set(loaded.map((s) => s.id));
      // Only shapes that belong to no plan yet or to THIS plan; the previous
      // plan's shapes still in the store are not edits made here.
      const localUnsaved = canUndo()
        ? store.shapes
            .filter((s) => !loadedIds.has(s.id) && (!s.planId || s.planId === currentPlanId))
            .map((s) => (s.planId ? s : { ...s, planId: currentPlanId }))
        : [];
      store.setShapes([...loaded, ...localUnsaved]);
      if (localUnsaved.length === 0) resetHistory();
      // Rooms measured to the old wall centrelines move to the inner faces once.
      if (settleLoadedRooms() && !isReadOnly) useEditorUiStore.getState().markDirty(false);
      // Changes the load itself made are not the guest's.
      loadDirtyRef.current = useEditorUiStore.getState().dirtyCounter;
      // Settled, so the load's own corrections don't count as the visitor's.
      if (isDemoRef.current) {
        const settled = useFloorMapStore.getState().shapes.filter((s) => loadedIds.has(s.id));
        setDemoBaseline(draft?.baseline ?? (draft ? fromDatabase : settled));
      }
      store.setLoadedPlanId(currentPlanId);
      // The rooms she described in the guide, drawn for her on her own sheet (F205).
      const fromGuide = draft?.rooms?.length ? drawDraftRooms(draft.rooms) : [];
      if (fromGuide.length > 0) announceGuideRoomsRef.current(fromGuide);
      else if (draft && draft.shapes.length > 0) announceDraftRef.current(draft.savedAt, fromDatabase);

      const el = containerRef.current;
      const planShapes = useFloorMapStore.getState().shapes.filter((s) => s.planId === currentPlanId || !s.planId);
      if (el && planShapes.length > 0 && localUnsaved.length === 0) {
        // A phone is for looking at the plan: it fills the narrow width instead of 70 % of it.
        // With the notes in a bare canvas's margin (the landing page's scene), the plan leaves them room: free notes
        // sit on both sides of a centred plan, a numbered list (past MAX_FREE notes) stands to the right of it.
        // No list below InstructionCallouts' own width limit: there the plan keeps the whole canvas.
        const listed = bare && instructions && el.clientWidth >= 2 * SIZES.boxW + 200
          && instructionsOf(planShapes, currentPlanId).length > MAX_FREE;
        const fitted = listed
          ? calculateFitToContent(planShapes, el.clientWidth - SIZES.boxW - 32, el.clientHeight, 0.85)
          : calculateFitToContent(planShapes, el.clientWidth, el.clientHeight, bare && instructions ? 0.5 : fitPadding());
        if (fitted) useFloorMapStore.getState().setViewState(fitted);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentPlanId]);

  // Room details changed (name/colour/finishes) — re-merge onto the shapes
  // in place without reloading geometry (never clobbers unsaved edits).
  useEffect(() => {
    if (!roomDataVersion) return;
    enrichStoreShapesWithRoomData();
  }, [roomDataVersion]);

  // "Visa på planritningen" from room details: center + select the room's
  // shape once its plan is loaded; switch plan first if it lives elsewhere.
  const pendingFocusRoomId = useFloorMapStore((s) => s.pendingFocusRoomId);
  const focusLookupRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingFocusRoomId) return;
    const store = useFloorMapStore.getState();
    const target = store.shapes.find(
      (s) => s.type === 'room' && s.roomId === pendingFocusRoomId
    );
    if (target) {
      store.centerOnRoom(pendingFocusRoomId);
      store.setPendingFocusRoomId(null);
      focusLookupRef.current = null;
      return;
    }
    // Not on the loaded plan — look up which plan hosts it (once per request).
    if (focusLookupRef.current === pendingFocusRoomId) return;
    focusLookupRef.current = pendingFocusRoomId;
    (async () => {
      const { data } = await supabase
        .from('floor_map_shapes')
        .select('plan_id')
        .eq('room_id', pendingFocusRoomId)
        // Rows from before plans existed have no plan and would end the search here.
        .not('plan_id', 'is', null)
        .limit(1)
        .maybeSingle();
      const fresh = useFloorMapStore.getState();
      if (fresh.pendingFocusRoomId !== pendingFocusRoomId) return;
      if (data?.plan_id && data.plan_id !== fresh.currentPlanId) {
        fresh.setCurrentPlanId(data.plan_id); // load effect re-runs → this effect centers
      } else if (!data?.plan_id) {
        fresh.setPendingFocusRoomId(null);
        toast.info(t('floormap.roomNotOnPlan', 'Rummet är inte utritat på någon planritning'));
      }
    })();
  }, [pendingFocusRoomId, shapes, t]);

  // "Placera på planritningen": pre-place an unplaced room at view center,
  // then center/select it so the user can immediately adjust the corners.
  const pendingPlaceRoom = useFloorMapStore((s) => s.pendingPlaceRoom);
  useEffect(() => {
    if (!pendingPlaceRoom || !currentPlanId || isReadOnly) return;
    const store = useFloorMapStore.getState();
    // Already placed (stale request or double-fire): just focus it.
    const existing = store.shapes.find(
      (s) => s.type === 'room' && s.roomId === pendingPlaceRoom.roomId
    );
    store.setPendingPlaceRoom(null);
    if (existing) {
      store.centerOnRoom(pendingPlaceRoom.roomId);
      return;
    }
    const el = containerRef.current;
    const { viewState: view } = store;
    const viewCenter = {
      x: ((el?.clientWidth ?? 1200) / 2 - view.panX) / view.zoom,
      y: ((el?.clientHeight ?? 800) / 2 - view.panY) / view.zoom,
    };
    const placed = placeRoomOnPlan(pendingPlaceRoom, viewCenter);
    if (placed) {
      useFloorMapStore.getState().centerOnRoom(pendingPlaceRoom.roomId);
      toast.success(
        t(
          'floormap.roomPlacedAdjust',
          '"{{name}}" är utplacerat — dra i hörnen för att justera måtten',
          { name: pendingPlaceRoom.name }
        )
      );
    }
  }, [pendingPlaceRoom, currentPlanId, isReadOnly, t]);

  /**
   * A batch of rooms from an import, laid out in a grid BESIDE whatever the
   * plan already holds.
   *
   * An import that created rooms used to leave them nowhere: the room list grew
   * but the canvas was unchanged, so there was no way to relate the new rooms to
   * the drawing that produced them. They are dropped as adjustable rectangles
   * next to the existing content — never on top of it — and dragged into place.
   */
  const pendingPlaceRooms = useFloorMapStore((s) => s.pendingPlaceRooms);
  useEffect(() => {
    if (!pendingPlaceRooms || pendingPlaceRooms.length === 0 || !currentPlanId || isReadOnly) return;
    const store = useFloorMapStore.getState();
    store.setPendingPlaceRooms(null);

    const onThisPlan = store.shapes.filter((sh) => !sh.planId || sh.planId === currentPlanId);
    const todo = pendingPlaceRooms.filter(
      (room) => !onThisPlan.some((sh) => sh.type === 'room' && sh.roomId === room.roomId)
    );
    if (todo.length === 0) return;

    // Start to the right of everything already drawn, so a traced plan or a
    // background image stays untouched.
    let startX = 0;
    let startY = 0;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const shape of onThisPlan) {
      const coords = shape.coordinates as { x?: number; y?: number; points?: Array<{ x: number; y: number }> };
      if (Array.isArray(coords?.points)) {
        for (const p of coords.points) {
          xs.push(p.x);
          ys.push(p.y);
        }
      } else if (typeof coords?.x === 'number' && typeof coords?.y === 'number') {
        xs.push(coords.x);
        ys.push(coords.y);
      }
    }
    if (xs.length > 0) {
      startX = Math.max(...xs) + mmToWorld(1500);
      startY = Math.min(...ys);
    }

    const CELL = mmToWorld(5000);
    const COLUMNS = 3;
    let placedCount = 0;
    todo.forEach((room, i) => {
      const center = {
        x: startX + (i % COLUMNS) * CELL + CELL / 2,
        y: startY + Math.floor(i / COLUMNS) * CELL + CELL / 2,
      };
      if (placeRoomOnPlan(room, center)) placedCount += 1;
    });

    if (placedCount > 0) {
      toast.success(
        t(
          'floormap.roomsPlacedFromImport',
          '{{count}} rum utplacerade bredvid ritningen — dra dem på plats',
          { count: placedCount }
        )
      );
    }
  }, [pendingPlaceRooms, currentPlanId, isReadOnly, t]);

  // Keep the controller in sync with the store tool
  useEffect(() => {
    controller.setActiveTool(activeTool);
  }, [activeTool, controller]);

  useEffect(() => () => controller.dispose(), [controller]);

  const notifySaveFailed = useCallback(
    () => toast.error(t('floormap.saveFailed', 'Kunde inte spara planritningen')),
    [t]
  );
  // The demo never saves — the write would be refused by RLS anyway, and a
  // guest deserves to hear that their drawing is temporary ONCE, not a failure
  // notice every few seconds.
  const save = useAutosave({ enabled: !isReadOnly && !isDemo && !proposes, onFailure: notifySaveFailed });

  // An object moved to another room moves its post in the room's list too.
  useEffect(() => {
    if (isReadOnly || isDemo || proposes) return;
    return startObjectRoomMirror();
  }, [isReadOnly, isDemo, proposes]);

  // Keep the visitor's drawing in this browser, a moment after each change.
  useEffect(() => {
    if (!keepsDraft || !currentPlanId || dirtyCounter <= loadDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      const shapes = useFloorMapStore.getState().shapes.filter((sh) => !sh.planId || sh.planId === currentPlanId);
      writeDemoDraft(currentPlanId, shapes);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [keepsDraft, currentPlanId, dirtyCounter]);

  // The first time a guest actually changes something. Where the drawing lives is said in the demo banner beside
  // "Spara min ritning", not in a toast: it lay over the tools and stacked with the import's own (blind review 20 okt).
  useEffect(() => {
    if (!keepsDraft || dirtyCounter <= loadDirtyRef.current || demoNoticeShownThisVisit) return;
    demoNoticeShownThisVisit = true;
    homeEvent('started');
  }, [keepsDraft, dirtyCounter]);

  // Compatibility bridge for the legacy toolbar (removed in phase 5 when the
  // new EditorToolbar replaces SimpleToolbar/HomeownerToolbar).
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__canvasSave = save;
    w.__canvasUndo = () => {
      undo();
      emitHistoryState();
    };
    w.__canvasRedo = () => {
      redo();
      emitHistoryState();
    };
    const emitHistoryState = () => {
      window.dispatchEvent(
        new CustomEvent('canvasUndoRedoStateChange', {
          detail: { canUndo: canUndo(), canRedo: canRedo() },
        })
      );
    };
    emitHistoryState();
    return () => {
      delete w.__canvasSave;
      delete w.__canvasUndo;
      delete w.__canvasRedo;
    };
  }, [save]);

  // Emit history-state changes for the legacy top bar buttons
  const uiCanUndo = useEditorUiStore((s) => s.canUndo);
  const uiCanRedo = useEditorUiStore((s) => s.canRedo);
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('canvasUndoRedoStateChange', {
        detail: { canUndo: uiCanUndo, canRedo: uiCanRedo },
      })
    );
  }, [uiCanUndo, uiCanRedo]);

  // Dev-only debug handle for automated verification (MCP/e2e). Not part of
  // the product surface; stripped from production behavior by the DEV guard.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__rfEditorDebug = {
      // What is stored: the same readers 3D's handle has, so a test reads one thing in every view.
      ...storeReaders,
      getUi: () => useEditorUiStore.getState(),
      execute,
      placeRoom: (req: { roomId: string; name: string; color?: string | null; areaSqm?: number | null }) =>
        useFloorMapStore.getState().setPendingPlaceRoom(req),
      // The palette's own placement (wall snap, room, list mirroring), at a world point.
      placeObject: (definitionId: string, at: { x: number; y: number }) => {
        const placement = computeObjectPlacement(definitionId, at);
        return placement ? placeObjectWithLinkage(definitionId, placement) : null;
      },
      isReadOnly,
    };
    return () => {
      delete w.__rfEditorDebug;
    };
  }, [isReadOnly]);

  // Keyboard pipeline
  useEffect(() => {
    if (isReadOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (controller.onKeyDown(e)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => controller.onKeyUp(e);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [controller, isReadOnly]);

  // Wheel: zoom to cursor (pinch/ctrl included), trackpad pan otherwise
  const handleWheel = useCallback((e: KonvaEventObject<WheelEvent>) => {
    if (bare && !e.evt.ctrlKey && !e.evt.metaKey) return;
    e.evt.preventDefault();
    const store = useFloorMapStore.getState();
    const { zoom, panX, panY } = store.viewState;
    // Where the pointer is NOW: Konva's last known position goes stale when the wheel turns without a move (F213).
    stageRef.current?.setPointersPositions(e.evt);
    const pointer = stageRef.current?.getPointerPosition();
    if (!pointer) return;

    if (e.evt.ctrlKey || e.evt.metaKey) {
      store.setViewState(zoomAbout({ zoom, panX, panY }, pointer, wheelZoomFactor(e.evt), { min: MIN_ZOOM, max: MAX_ZOOM }));
    } else {
      store.setViewState({ panX: panX - e.evt.deltaX, panY: panY - e.evt.deltaY });
    }
  }, [bare]);

  const viewerHandlers = useViewerGestures(stageRef, MIN_ZOOM, MAX_ZOOM);
  const pointerHandlers = isReadOnly
    ? {
        onPointerDown: viewerHandlers.onPointerDown,
        onPointerMove: viewerHandlers.onPointerMove,
        onPointerUp: viewerHandlers.onPointerUp,
        onPointerCancel: viewerHandlers.onPointerUp,
      }
    : {
        onPointerDown: (e: KonvaEventObject<PointerEvent>) =>
          stageRef.current && controller.onPointerDown(e, stageRef.current),
        onPointerMove: (e: KonvaEventObject<PointerEvent>) =>
          stageRef.current && controller.onPointerMove(e, stageRef.current),
        onPointerUp: (e: KonvaEventObject<PointerEvent>) =>
          stageRef.current && controller.onPointerUp(e, stageRef.current),
        onPointerLeave: () => controller.onPointerLeave(),
        onDblClick: (e: KonvaEventObject<MouseEvent>) =>
          stageRef.current && controller.onDoubleClick(e, stageRef.current),
        // Konva emits 'pointerdblclick' (not 'dblclick') for pointer-event input
        onPointerDblClick: (e: KonvaEventObject<PointerEvent>) =>
          stageRef.current && controller.onDoubleClick(e, stageRef.current),
      };

  // Drag-and-drop from the object panel: live snap ghost while hovering,
  // drop = same placement pipeline as click-to-place (one undo step, E3 link).
  const dropWorld = (e: React.DragEvent): { x: number; y: number } | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const view = useFloorMapStore.getState().viewState;
    return {
      x: (e.clientX - rect.left - view.panX) / view.zoom,
      y: (e.clientY - rect.top - view.panY) / view.zoom,
    };
  };

  /** The named room under a point of the plan, for files let go on it. */
  const roomAt = (p: { x: number; y: number }): string | null => {
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const hit = shapes.find(
      (s) => s.type === 'room' && !!s.name?.trim() && (!currentPlanId || s.planId === currentPlanId) && pointInPolygon(p, ((s.coordinates as { points?: { x: number; y: number }[] }).points ?? [])),
    );
    return hit?.name?.trim() ?? null;
  };

  // Files from the desktop: the same road as "Ladda upp en ritning", landing where let go.
  const dropFiles = async (e: React.DragEvent) => {
    const at = dropWorld(e) ?? undefined;
    const { files: dropped, failed } = await openAdded(await readDroppedItems(e.dataTransfer));
    const drawings = dropped.filter(isDrawingFile);
    const others = dropped.length - drawings.length;
    if (failed) toast.info(t('addSheet.zipFailed', { count: failed, defaultValue_one: '1 fil i zip-mappen gick inte att öppna', defaultValue_other: '{{count}} filer i zip-mappen gick inte att öppna' }));
    // Lägg in (beslut 26 nov): photos of a room, receipts and camera photos are not drawings. Let go on a room,
    // a camera photo belongs to that room; only drawings keep the road below.
    const room = at ? roomAt(at) : null;
    const { sorted } = await sayingSoWhenMany(drawings.length, () => sortAdded(drawings, !!room));
    if (!onlyDrawings(sorted) && sorted.length) {
      if (room && sorted.every((f) => f.kind === 'photos')) useAddStore.getState().openPhotos(sorted.map((f) => f.file), room);
      else useAddStore.getState().open(sorted, { at, room: room ?? undefined });
      return;
    }
    if (others > 0) {
      toast.info(
        t('floormap.fileDrop.notDrawings', '{{count}} filer är inte ritningar eller bilder och lades inte in. Släpp dem på en annan flik i projektet, så sparas de i Filer.', { count: others })
      );
    }
    // Several at once open the folder list (what each is, in which order), then one at a time.
    useDrawingHandoff.getState().hand(drawings.map((file) => ({ kind: 'file' as const, file, at, via: 'canvas_drop' as const })));
  };

  const isFileDrag = (e: React.DragEvent) => !scratch && !proposes && e.dataTransfer.types.includes('Files');

  const dndHandlers = isReadOnly
    ? {}
    : {
        onDragOver: (e: React.DragEvent) => {
          if (isFileDrag(e)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setFileDragOver(true);
            return;
          }
          if (!e.dataTransfer.types.includes('application/x-renofine-object')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        },
        onDragLeave: (e: React.DragEvent) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setFileDragOver(false);
        },
        onDrop: (e: React.DragEvent) => {
          if (isFileDrag(e)) {
            e.preventDefault();
            setFileDragOver(false);
            void dropFiles(e);
            return;
          }
          const defId = e.dataTransfer.getData('application/x-renofine-object');
          if (!defId) return;
          e.preventDefault();
          const world = dropWorld(e);
          if (!world) return;
          const placement = computeObjectPlacement(defId, world, e.metaKey || e.ctrlKey);
          if (placement) placeObjectWithLinkage(defId, placement);
          useFloorMapStore.getState().setPendingObjectId(null);
          useEditorUiStore.getState().setObjectGhost(null);
          useEditorUiStore.getState().setPaletteDragging(false);
        },
      };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full bg-[color:var(--rf-board)] ${bare ? 'touch-pan-y' : 'touch-none'}`}
      data-testid="editor-v2-canvas"
      data-view-only={isReadOnly ? 'true' : undefined}
      onContextMenu={handleContextMenu}
      {...dndHandlers}
    >
      {contextMenu && !isReadOnly && (
        <EditorContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          wallAt={contextMenu.wallAt}
          worldAt={contextMenu.world}
          onClose={() => setContextMenu(null)}
        />
      )}
      {fileDragOver && (
        <div
          className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-md border border-dashed border-gray-500"
          data-testid="canvas-file-drop"
        >
          <p className="rounded-sm bg-background/90 px-3 py-1.5 text-sm text-gray-700">
            {t('floormap.fileDrop.hint', 'Släpp ritningen här. Jag säger vad den är innan något läggs in.')}
          </p>
        </div>
      )}
      {!bare && <EmptyPlanInvite isReadOnly={isReadOnly} hidden={fileDragOver} />}
      {!isReadOnly && <ClearPlanDialog />}
      {!bare && <EditorHud isReadOnly={isReadOnly} />}
      {!bare && <ZoomCluster containerSize={size} showSaveStatus={!isReadOnly && !isDemo && !proposes} showSnap={!isReadOnly} />}
      {(!bare || instructions) && <InstructionCallouts size={size} bare={bare} />}
      {!bare && <LegendDock canEdit={!isReadOnly} />}
      {!bare && <VersionsPanel isReadOnly={isReadOnly || proposes} isDemo={isDemo} />}
      {!bare && <ChangesBanner />}
      {!bare && <KeyboardShortcutsDialog />}
      {!bare && <PlanTakeoffDialog isDemo={isDemo} />}
      {!isReadOnly && <FloatingSelectionToolbar />}
      {!isReadOnly && <WallLengthEditor />}
      {!isReadOnly && <ObjectSizeEditor />}
      {!isReadOnly && <CalibrationEditor />}
      {!isReadOnly && <TraceLayerPanel />}
      {!isReadOnly && <ImportStagesPanel />}
      {!isReadOnly && <ImportQuestionsPanel />}
      {!isReadOnly && <WallViewsDock />}
      {!isReadOnly && <TextEditor />}
      <RoomNamingController isReadOnly={isReadOnly} isDemo={isDemo} />
      {/* The reader's row at the pointer; the landing scene keeps it while the plan may be changed. */}
      {(isReadOnly || scratch) && <HoverRow container={containerRef} roomsToo={scratch} />}
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        x={viewState.panX}
        y={viewState.panY}
        scaleX={viewState.zoom}
        scaleY={viewState.zoom}
        onWheel={handleWheel}
        {...pointerHandlers}
      >
        <Layer listening={false}>
          <BoardLayer
            view={viewState}
            size={size}
            sheet={sheet}
            worldPerMm={scaleSettings.pixelsPerMm || 0.1}
            gridVisible={projectSettings.gridVisible !== false}
          />
        </Layer>
        <Layer>
          <LegacyShapesLayer
            isReadOnly={isReadOnly}
            roomLabels={roomLabels}
            shapes={shapes}
            planId={currentPlanId}
            selectedIds={selectedShapeIds}
            zoom={viewState.zoom}
            showAreaLabels={projectSettings.showAreaLabels}
            showSurfaces={!projectSettings.hiddenObjectCategories.includes('surface')}
            showPatterns={projectSettings.showSurfacePatterns}
            showZones={!projectSettings.hiddenObjectCategories.includes(HIDE_KEYS.floorZones)}
            showHeating={!projectSettings.hiddenObjectCategories.includes(HIDE_KEYS.floorHeating)}
          />
          <WallsLayer
            shapes={shapes}
            planId={currentPlanId}
            selectedIds={selectedShapeIds}
            zoom={viewState.zoom}
            showDimensions={projectSettings.showDimensions}
            dimensionReference={projectSettings.dimensionReference}
            showFinishLabels={projectSettings.showFinishLabels}
            chainShown={!projectSettings.hiddenObjectCategories.includes(HIDE_KEYS.dimensionChains)}
            roomLabels={roomLabels}
            objectBoxes={objectBoxes}
          />
          <OpeningsLayer
            shapes={shapes}
            planId={currentPlanId}
            selectedIds={selectedShapeIds}
            zoom={viewState.zoom}
          />
          <ObjectsLayer
            shapes={shapes}
            planId={currentPlanId}
            selectedIds={selectedShapeIds}
            zoom={viewState.zoom}
          />
          <ImagesOnTop shapes={shapes} planId={currentPlanId} selectedIds={selectedShapeIds} zoom={viewState.zoom} />
          <RoomSelectionOutline shapes={shapes} planId={currentPlanId} selectedIds={selectedShapeIds} zoom={viewState.zoom} />
          {!isReadOnly && <RoomVertexGrips shapes={shapes} planId={currentPlanId} selectedIds={selectedShapeIds} zoom={viewState.zoom} />}
          {!isReadOnly && <ResizeTransformer zoom={viewState.zoom} />}
        </Layer>
        <Layer listening={false}>
          <ImportPreviewLayer zoom={viewState.zoom} />
          {!projectSettings.hiddenObjectCategories.includes(HIDE_KEYS.dimensionChains) && <DimensionChainLayer
            shapes={shapes}
            planId={currentPlanId}
            selectedIds={selectedShapeIds}
            zoom={viewState.zoom}
            dimensionReference={projectSettings.dimensionReference}
          />}
          <RevisionCloudsLayer zoom={viewState.zoom} />
          <OriginalGhostLayer zoom={viewState.zoom} />
          <PhotoLookLayer shapes={shapes} zoom={viewState.zoom} />
          <OverlayLayer zoom={viewState.zoom} />
        </Layer>
      </Stage>
    </div>
  );
};
