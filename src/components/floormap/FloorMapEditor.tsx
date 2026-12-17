import { useState, useEffect, useMemo, useRef, Suspense, lazy, type CSSProperties, type ReactNode } from "react";
import { holdScratch } from "./editor/sync/projectWrites";
import { useGuestEdits } from "./editor/proposals/useGuestEdits";
import { EditorCanvas } from "./editor/EditorCanvas";
import { EditorToolbar } from "./editor/EditorToolbar";
import { PlanReturnBar } from "./editor/PlanReturnBar";
import { RoomFocusBar } from "./editor/RoomFocusBar";
import { showOnlyRoom } from "./editor/roomFocus";
import { ObjectDetailsPanel } from "./details/ObjectDetailsPanel";
import { WallDetailsPanel } from "./details/WallDetailsPanel";
import { RoomFloorPanel } from "./details/RoomFloorPanel";
import { TaskConversationPanel } from "./details/TaskConversationPanel";
import { PlanFieldInboxContext } from "./details/planFieldInbox";
import { useFieldInbox } from "@/hooks/useFieldInbox";
import { OpeningDetailsPanel } from "./details/OpeningDetailsPanel";
import { MultiDetailsPanel } from "./details/MultiDetailsPanel";
import { WorktopDetailsPanel } from "./details/WorktopDetailsPanel";
import { PanelReadOnlyProvider, PanelStandaloneProvider, PanelVisitorProvider } from "./details/panelParts";
import { useEditorUiStore } from "./editor/state/uiStore";
import { supabase } from "@/integrations/supabase/client";
import { RoomElevationView, type WallFacing } from "./RoomElevationView";
import { RoomShapeDeletionDialog } from "./RoomShapeDeletionDialog";
import { RoomPickerDialog } from "./RoomPickerDialog";
import { SpacePlannerTopBar } from "./SpacePlannerTopBar";
import { useFloorMapStore } from "./store";
import { FloorMapShape } from "./types";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { ensurePlansForProject } from "./utils/plans";
import { Loader2 } from "lucide-react";
import { useOnboarding } from "@/hooks/useOnboarding";
import { useDockInsetMeter, usePanelInsetMeter, useToastsAtTop } from "@/lib/sidePanel";
import { DOCK_HOST_ID } from "./editor/review/ImportDock";
import { useIsMobile } from "@/hooks/use-mobile";
import { PhoneViewNotice } from "./editor/PhoneViewNotice";
import { RoomPhotosEntry } from "./photos/RoomPhotosEntry";
import { PhotoWindow } from './photos/PhotoWindow';
import { AddSheetHost } from "./import/AddSheet";
import { HomeTreePanel } from "./editor/layersTree/HomeTreePanel";

// Lazy load the 3D view for code splitting (reduces initial bundle size)
const ThreeDFloorPlan = lazy(() => import("./3d/ThreeDFloorPlan"));
import { ThreeDBoundary } from "./3d/ThreeDBoundary";
import { homeEvent, setPlannerHome } from './editor/sync/plannerHomeEvents';
import { DrawingSheetDialog } from './editor/export/DrawingSheetDialog';
import { SaveTemplateHost } from './editor/OwnTemplates';
import { ViewAutosave } from './editor/sync/ViewAutosave';
import { ViewPlanLoad } from './editor/sync/ViewPlanLoad';
import { sameRoomOnPlan } from './elevation/sameRoom';
import { FurnitureFocus } from './furniture/FurnitureFocus';
import { GuestChangesBar } from './editor/proposals/GuestChangesBar';
import { ProposalReview } from './editor/proposals/ProposalReview';

interface FloorMapEditorProps {
  projectId: string;
  projectName?: string;
  onBack?: () => void;
  backLabel?: string;
  isReadOnly?: boolean;
  isDemo?: boolean;
  /**
   * A visitor through a shared link (`/r/:kod`): this row stands under the top bar, and the bar has no way into the
   * project. `null` (on a phone): a visitor without the row.
   */
  guestBar?: ReactNode;
  /** The link visitor's few words at the right of the top bar ("Ändra på datorn" on a phone). */
  guestAside?: ReactNode;
  /**
   * The link visitor draws on a computer (beslut-fable-2026-12-15-foresla-andringar): the tools as for the owner,
   * nothing written to the project, her edits kept as a proposal.
   */
  proposes?: boolean;
}

export const FloorMapEditor = ({ projectId, projectName, onBack, backLabel, isReadOnly, isDemo, guestBar, guestAside, proposes }: FloorMapEditorProps) => {
  const { t } = useTranslation();
  // The canvas fills the screen to its corner controls: toasts go to the top here.
  useToastsAtTop();
  const panelInsetRef = usePanelInsetMeter();
  const dockInsetRef = useDockInsetMeter();
  // The phone is for looking at the drawing, never for building it (Carl 2026-10-20):
  // no tools, every panel in read mode, the demo included.
  const isPhone = useIsMobile();
  const viewOnly = (!!isReadOnly && !isDemo && !proposes) || isPhone;
  const isGuest = guestBar !== undefined;
  // She draws on a computer only; on a phone the link shows the drawing, as for everyone.
  const guestDraws = !!proposes && !isPhone;
  // Her edits stay hers in every view (plan, wall view, 3D): nothing written to the owner's project, all kept as a proposal.
  useEffect(() => (guestDraws ? holdScratch() : undefined), [guestDraws]);
  const guestLoadDirtyRef = useRef(Number.MAX_SAFE_INTEGER);
  useGuestEdits(guestDraws, guestLoadDirtyRef);
  // Who answers the field also answers it from the plan, on a phone too: answering is reviewing,
  // never drawing (beslut-fable-2026-11-06). Not in the demo, not for a read-only member.
  const answersField = !isReadOnly && !isDemo;
  const fieldInbox = useFieldInbox(projectId, answersField);
  const { cards: fieldCards, settled: fieldSettled } = fieldInbox;
  // Keyed on the data, not the hook's fresh object, so the plan does not redraw on every editor render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const planField = useMemo(() => (answersField ? { projectId, inbox: fieldInbox } : null), [answersField, projectId, fieldCards, fieldSettled]);
  const {
    currentPlanId,
    shapes,
    viewMode,
    selectedShapeIds,
    setCurrentProjectId,
    setPlans,
    setCurrentPlanId,
  } = useFloorMapStore();

  const onboarding = useOnboarding();

  const [isSaving, setIsSaving] = useState(false);

  // Room-based elevation view state
  const [elevationRoom, setElevationRoom] = useState<FloorMapShape | null>(null);
  const [elevationWallId, setElevationWallId] = useState<string | null>(null);
  const [elevationFacing, setElevationFacing] = useState<WallFacing | null>(null);
  /** The wall the open wall view stands at. */
  const facingRef = useRef<WallFacing | null>(null);
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);

  // v2: "Visa väggvy" on a selected wall requests elevation for its room+wall.
  // The ref suppresses the room picker: setViewMode (zustand) re-renders
  // synchronously before React has flushed setElevationRoom, so the picker
  // effect would otherwise see elevation-without-room and open on top.
  const elevationRequestInFlightRef = useRef(false);
  const elevationRequest = useEditorUiStore((s) => s.elevationRequest);
  useEffect(() => {
    if (!elevationRequest) return;
    useEditorUiStore.getState().setElevationRequest(null);
    const room = useFloorMapStore
      .getState()
      .shapes.find((s) => s.id === elevationRequest.roomShapeId);
    if (!room) return;
    elevationRequestInFlightRef.current = true;
    setElevationRoom(room);
    setElevationWallId(elevationRequest.wallId ?? null);
    setElevationFacing(elevationRequest.facing ?? null);
    setRoomPickerOpen(false);
    useFloorMapStore.getState().setViewMode('elevation');
  }, [elevationRequest]);

  // Visa bara rummet: the wall view shows one room, so the room shown alone becomes the one it opened.
  useEffect(() => {
    const focus = useEditorUiStore.getState().roomFocus;
    if (elevationRoom && focus && focus.roomId !== elevationRoom.id) showOnlyRoom(elevationRoom.id);
  }, [elevationRoom]);

  // Show room picker when entering elevation mode without a room selected
  // Auto-select room if one is already selected on the floor plan
  useEffect(() => {
    if (viewMode === 'elevation' && !elevationRoom) {
      // A wall-view request is mid-flight — its room arrives on the next flush.
      if (elevationRequestInFlightRef.current) return;
      // Check if a room is already selected on the floor plan
      if (selectedShapeIds.length === 1) {
        const selectedShape = shapes.find(s => s.id === selectedShapeIds[0]);
        if (selectedShape?.type === 'room') {
          // Room is selected, use it directly for elevation view
          setElevationRoom(selectedShape);
          return;
        }
      }
      // No room selected, show the room picker
      setRoomPickerOpen(true);
    }
  }, [viewMode, elevationRoom, selectedShapeIds, shapes]);

  // Another drawing opened under the wall view: the same room and wall there, or the room list when it has none.
  const loadedPlanId = useFloorMapStore((s) => s.loadedPlanId);
  useEffect(() => {
    if (viewMode !== 'elevation' || !elevationRoom?.planId || !currentPlanId) return;
    if (loadedPlanId !== currentPlanId || elevationRoom.planId === currentPlanId) return;
    setElevationWallId(null);
    setElevationFacing(facingRef.current);
    elevationRequestInFlightRef.current = false;
    setElevationRoom(sameRoomOnPlan(elevationRoom, useFloorMapStore.getState().shapes, currentPlanId));
  }, [viewMode, elevationRoom, currentPlanId, loadedPlanId]);

  // Clear elevation room when leaving elevation mode
  useEffect(() => {
    if (viewMode !== 'elevation') {
      setElevationRoom(null);
      setElevationWallId(null);
      setElevationFacing(null);
      elevationRequestInFlightRef.current = false;
    }
  }, [viewMode]);

  // guest-can-draw: what a visitor does in the demo planner, once per visit.
  useEffect(() => {
    setPlannerHome(!!isDemo);
    return () => setPlannerHome(false);
  }, [isDemo]);
  useEffect(() => {
    if (viewMode === '3d') homeEvent('opened_3d');
  }, [viewMode]);

  // Keyboard shortcuts - MINIMAL (most handled in the editor canvas)
  useEffect(() => {
    // Detect OS for proper modifier key
    const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle shortcuts that are specific to FloorMapEditor
      // All canvas shortcuts (Ctrl+Z/Y/C/V/D/A, Delete, etc.) are in the editor canvas
      
      // Use Cmd on Mac, Ctrl on Windows - simplified
      const modKey = isMac ? e.metaKey : e.ctrlKey;
      
      // Save - keep here as it's a top-level action
      // NOTE: Do NOT handle Z/Y here - those are canvas undo/redo
      if (modKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveShapes();
      }
      
      // Explicitly do NOT handle Z, Y (undo/redo) - let canvas handle those
      // Do NOT call e.preventDefault() or e.stopPropagation() for other keys
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // A pinch that lands on a label, a grip or a panel instead of the drawing zoomed the whole page, toolbar and all,
  // with no way back in sight (Carl 30 nov). Inside the planner a pinch never zooms the page; on the drawing the
  // canvas still zooms it, as before.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    const onGesture = (e: Event) => e.preventDefault();
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('gesturestart', onGesture);
    window.addEventListener('gesturechange', onGesture);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('gesturestart', onGesture);
      window.removeEventListener('gesturechange', onGesture);
    };
  }, []);

  // Prevent accidental browser back navigation from swipe gestures
  // This pushes a "guard" history state - if user swipes back, they stay on the page
  useEffect(() => {
    // Only add guard if we're in floor plan mode
    if (viewMode !== 'floor') return;

    const guardState = { isFloorPlannerGuard: true };

    // Push a guard state to history
    window.history.pushState(guardState, '');

    const handlePopState = (e: PopStateEvent) => {
      // If we popped our guard state, push it back
      if (!e.state?.isFloorPlannerGuard) {
        window.history.pushState(guardState, '');
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      // Clean up: go back to remove our guard state if it's still there
      if (window.history.state?.isFloorPlannerGuard) {
        window.history.back();
      }
    };
  }, [viewMode]);

  // Initialize project context
  useEffect(() => {
    setCurrentProjectId(projectId);
  }, [projectId, setCurrentProjectId]);

  // Load plans on mount
  useEffect(() => {
    loadInitialData();
  }, [projectId]);

  // Mark enterCanvas step as complete when user enters the canvas
  useEffect(() => {
    if (onboarding.isStepActive("enterCanvas")) {
      onboarding.markStepComplete("enterCanvas");
    }
  }, [onboarding.currentStepKey]);

  const loadInitialData = async () => {
    // Shared bootstrap: two mounts racing here used to create two identical
    // "Floor Plan 1" rows (see ensurePlansForProject).
    const loadedPlans = await ensurePlansForProject(projectId, t('floorPlans.defaultName', 'Planritning 1'));
    if (loadedPlans.length === 0) return;

    setPlans(loadedPlans);
    const defaultPlan = loadedPlans.find((p) => p.isDefault) || loadedPlans[0];
    setCurrentPlanId(defaultPlan.id);
  };

  // Note: Auto-save is now handled by the canvas component itself

  const saveShapes = async () => {
    if (isSaving) return;

    setIsSaving(true);
    // Use canvas save function instead of plan save
    if ((window as any).__canvasSave) {
      await (window as any).__canvasSave();
    } else {
      toast.error('Canvas save function not available');
    }
    setIsSaving(false);
  };

  const handleRoomUpdated = () => {
    // Increment trigger to notify canvas of room updates
    setRoomUpdateTrigger(prev => prev + 1);
  };

  const [roomUpdateTrigger, setRoomUpdateTrigger] = useState(0);
  // What stands above the drawing: the top bar, and the demo's banner or a link visitor's row under it.
  const belowBars = isDemo ? 'top-[96px]' : guestBar ? 'top-[104px]' : 'top-14';

  return (
    // overflow-clip: a panel sliding in from the right made the page 30 px wider, and a row
    // scrolled into view in it then scrolled the whole planner sideways (blind review 22 okt).
    <PlanFieldInboxContext.Provider value={planField}>
    {/* --rf-planner-top: where the wall view's sheet starts, under the bars above the drawing. */}
    <div className="flex flex-col h-full overflow-clip" style={guestBar ? ({ '--rf-planner-top': '104px' } as CSSProperties) : undefined}>
      {/* Top Bar with Plan Selector */}
      {/* The demo IS drawable, so it must not wear a "view only" badge next to a
            canvas that accepts a wall. One answer, not two. */}
        <SpacePlannerTopBar projectId={projectId} projectName={projectName} onBack={onBack} backLabel={backLabel} isReadOnly={viewOnly} isGuest={isGuest} guestAside={guestAside} reviewsProposals={!isGuest && !isDemo && !viewOnly} />
        {guestBar && <div className="fixed inset-x-0 top-14 z-[59] h-12 border-b border-border bg-card">{guestBar}</div>}
      
      <style dangerouslySetInnerHTML={{
        __html: `
          .canvas-scroll-area, .canvas-scrollable-container {
            scroll-behavior: smooth;
            touch-action: none;
            overscroll-behavior: contain;
            scrollbar-width: thin;
            scrollbar-color: rgba(0, 0, 0, 0.2) rgba(0, 0, 0, 0.05);
          }
          .canvas-scroll-area::-webkit-scrollbar,
          .canvas-scrollable-container::-webkit-scrollbar {
            width: 14px;
            height: 14px;
          }
          .canvas-scroll-area::-webkit-scrollbar-track,
          .canvas-scrollable-container::-webkit-scrollbar-track {
            background: rgba(0, 0, 0, 0.05);
          }
          .canvas-scroll-area::-webkit-scrollbar-thumb,
          .canvas-scrollable-container::-webkit-scrollbar-thumb {
            background: rgba(0, 0, 0, 0.3);
            border-radius: 0px;
            border: 2px solid rgba(0, 0, 0, 0.05);
            transition: background 0.2s ease;
          }
          .canvas-scroll-area::-webkit-scrollbar-thumb:hover,
          .canvas-scrollable-container::-webkit-scrollbar-thumb:hover {
            background: rgba(0, 0, 0, 0.4);
          }
          .canvas-scroll-area::-webkit-scrollbar-thumb:active,
          .canvas-scrollable-container::-webkit-scrollbar-thumb:active {
            background: rgba(0, 0, 0, 0.5);
          }
          .canvas-scroll-area::-webkit-scrollbar-corner,
          .canvas-scrollable-container::-webkit-scrollbar-corner {
            background: rgba(0, 0, 0, 0.05);
          }
        `
      }} />
      <div className={`flex min-h-0 flex-1 relative ${isDemo ? 'pt-[96px]' : guestBar ? 'pt-[104px]' : 'pt-14'}`}> {/* Padding for fixed TopBar + optional demo banner */}
        {/* Left Toolbar - Show in floor plan mode when editable, or always in demo.
            v2: ONE consolidated rail (industry-consensus 8 slots) for both roles. */}
        {viewMode === 'floor' && !viewOnly && (
          <EditorToolbar projectId={projectId} />
        )}

        {/* Main Canvas Area - Switch based on viewMode */}
        {viewMode === 'floor' && (
          <main className="flex-1 overflow-hidden relative">
            {/* No PropertyInsightsPanel here: v2's LegendDock holds the area and Visning the grid, in the same corner. */}
            {isPhone && !guestBar && <PhoneViewNotice />}
            {/* Foton fyller rummet: the one thing a phone adds to the drawing (undantaget i "Mobilen granskar", 26 nov). */}
            {isPhone && !isReadOnly && !isDemo && <RoomPhotosEntry />}
            <EditorCanvas isReadOnly={viewOnly} isDemo={isDemo} roomDataVersion={roomUpdateTrigger} proposes={guestDraws} guestLoadDirtyRef={guestLoadDirtyRef} />
            {guestDraws && <GuestChangesBar />}
            {!isGuest && !isDemo && !viewOnly && <ProposalReview />}
            {/* Came here with a plan-only tool from 3D or the wall view: why, and the way back. */}
            {!viewOnly && <PlanReturnBar />}
            {/* Visa bara rummet: which room, the next one, the way back. */}
            <RoomFocusBar />
            {/* Lager: the home's tree, docked left while the details stand right (one selection, two views). */}
            {!viewOnly && <HomeTreePanel />}
          </main>
        )}

        {viewMode === 'elevation' && (
          <main className="flex-1 overflow-hidden relative">
            {/* The wall view saves like the plan: by itself, no Spara button (Carl 4 nov). */}
            <ViewAutosave enabled={!viewOnly && !isDemo && !guestDraws} />
            <ViewPlanLoad isReadOnly={viewOnly} isDemo={isDemo} proposes={guestDraws} loadDirtyRef={guestLoadDirtyRef} />
            {/* Single room-centric elevation view. When no room is chosen yet the
                RoomPickerDialog overlays this area; cancelling it returns to floor. */}
            {elevationRoom && (
              <RoomElevationView
                // A new room starts fresh: its own walls, its own first page.
                key={elevationRoom.id}
                room={elevationRoom}
                initialFacing={elevationFacing ?? undefined}
                facingRef={facingRef}
                projectId={projectId}
                initialWallId={elevationWallId ?? undefined}
                isDemo={isDemo}
                viewOnly={viewOnly}
                onClose={() => {
                  setElevationRoom(null);
                  setElevationWallId(null);
                  useFloorMapStore.getState().setViewMode('floor');
                }}
              />
            )}
          </main>
        )}

        {viewMode === '3d' && (
          <main className="flex-1 overflow-hidden relative">
            <ViewAutosave enabled={!viewOnly && !isDemo && !guestDraws} />
            <ViewPlanLoad isReadOnly={viewOnly} isDemo={isDemo} proposes={guestDraws} loadDirtyRef={guestLoadDirtyRef} />
            <Suspense fallback={
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-sky-100 to-sky-50">
                <div className="text-center">
                  <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">{t("floormap.loading3DView")}</p>
                </div>
              </div>
            }>
              <ThreeDBoundary>
                <ThreeDFloorPlan projectId={projectId} isReadOnly={viewOnly} />
              </ThreeDBoundary>
            </Suspense>
            <RoomFocusBar />
          </main>
        )}

        {/* Objektdetaljer: one panel for plan and 3D. It lies OVER the canvas, like a CAD side
            panel: the drawing keeps its width and place when a panel opens (blind review 22 okt),
            the next click lands where it was aimed, and the camera moves the chosen room out from
            under the panel (useKeepSelectionBesidePanel). */}
        {/* The import's questions: ONE dock at the left edge, beside the drawing it asks about (import-review-dock-one-diff-at-a-time).
            Empty, it is zero wide; the rail and the legend keep clear of it through --rf-dock-w. */}
        {viewMode === 'floor' && (
          <div
            id={DOCK_HOST_ID}
            ref={dockInsetRef}
            className={`pointer-events-none absolute bottom-0 left-0 z-[46] flex ${belowBars}`}
          />
        )}

        {viewMode !== 'elevation' && (
          <PanelReadOnlyProvider value={viewOnly}>
            {/* A link visitor has no project pages behind the panels: no "Rummets sida", jobs or purchases. */}
            <PanelStandaloneProvider value={isGuest}>
            <PanelVisitorProvider value={isGuest}>
            <div
              ref={panelInsetRef}
              className={`absolute bottom-0 right-0 z-[45] max-md:z-[70] flex ${belowBars}`}
              data-testid="details-panels"
            >
              <ObjectDetailsPanel projectId={projectId} isDemo={isDemo} isReadOnly={viewOnly} />
              <WallDetailsPanel isReadOnly={viewOnly} />
              <RoomFloorPanel isReadOnly={viewOnly} projectId={isDemo ? null : projectId} jobsProjectId={projectId} />
              <OpeningDetailsPanel isReadOnly={viewOnly} />
              <MultiDetailsPanel isReadOnly={viewOnly} />
              <WorktopDetailsPanel isReadOnly={viewOnly} />
              <TaskConversationPanel />
            </div>
            </PanelVisitorProvider>
            </PanelStandaloneProvider>
          </PanelReadOnlyProvider>
        )}

        {/* Möbelläget: a group of boards on its own, over the plan and its panels. */}
        {viewMode !== 'elevation' && <FurnitureFocus readOnly={viewOnly} className={`bottom-0 left-0 right-0 ${belowBars}`} />}
        {/* A room's photo over the drawing, opened from Foton in the room's panel: stays while the drawing is edited. */}
        <PhotoWindow />

      </div>

      {/* Exportera som ritning / Rumsblad: the sheet on paper, and its PDF */}
      <DrawingSheetDialog projectId={projectId} projectName={projectName} />
      {/* Lägg in: the sorted sheet and the photos it hands to Foton fyller rummet (beslut 26 nov § 5). */}
      {!viewOnly && !guestDraws && <AddSheetHost />}
      {!viewOnly && !guestDraws && <SaveTemplateHost />}


      {/* Room-linked canvas delete → 3-choice intent dialog (drawing+room / drawing only / cancel).
          Covers both editors; both v1 store deletes and the v2 shape.delete command defer here. */}
      <RoomShapeDeletionDialog onRoomsChanged={handleRoomUpdated} />

      {/* Room Picker Dialog for elevation view */}
      <RoomPickerDialog
        open={roomPickerOpen}
        onOpenChange={(open) => {
          setRoomPickerOpen(open);
          // If closing without selecting, go back to floor plan
          if (!open && !elevationRoom) {
            useFloorMapStore.getState().setViewMode('floor');
          }
        }}
        rooms={shapes.filter(s => s.type === 'room' && s.planId === currentPlanId)}
        onSelectRoom={(room) => {
          setElevationRoom(room);
          setRoomPickerOpen(false);
          useFloorMapStore.getState().setViewMode('elevation');
        }}
      />

      {/* Save indicator */}
      {isSaving && (
        <div className="fixed bottom-4 right-4 bg-primary text-primary-foreground px-4 py-2 rounded-lg shadow-lg">
          {t("Saving...")}
        </div>
      )}
    </div>
    </PlanFieldInboxContext.Provider>
  );
};
