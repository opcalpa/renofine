import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { showStageInstructions } from "./stageInstructions";
import { holdScratch } from "@/components/floormap/editor/sync/projectWrites";
import { InstructionsToggle } from "@/components/floormap/editor/instructions/InstructionsToggle";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useFloorMapStore } from "@/components/floormap/store";
import { useEditorUiStore } from "@/components/floormap/editor/state/uiStore";
import { ensurePlansForProject } from "@/components/floormap/utils/plans";
import { busiestWall, wallTarget } from "@/components/floormap/PlannerViewSwitch";
import { roomPolygonMetrics } from "@/components/floormap/editor/sync/roomDrawnMetrics";
import { worldToMm } from "@/components/floormap/editor/core/units";
import { rowToShape, type ShapeRow } from "@/components/floormap/utils/shapeRow";
import type { FloorMapShape, PolygonCoordinates } from "@/components/floormap/types";
import { RoomsListV2 } from "@/components/floormap/rooms-list-v2/RoomsListV2";
import BudgetTab from "@/components/project/BudgetTab";
import PurchaseRequestsTab from "@/components/project/PurchaseRequestsTab";
import CustomerViewTab from "@/components/project/CustomerViewTab";
import { StageDrawing } from "./StageDrawing";
import type { Tables } from "@/integrations/supabase/types";
import type { Room } from "@/components/floormap/rooms-table/types";

import type { StageTab } from "@/components/landing/sections/tourSteps";
type DrawingView = "floor" | "elevation" | "3d";
type Project = Tables<"projects">;

const TABS: { id: StageTab; labelKey: string; fallback: string }[] = [
  { id: "drawing", labelKey: "landingStage.tabs.drawing", fallback: "Ritning" },
  { id: "rooms", labelKey: "landingStage.tabs.rooms", fallback: "Rum" },
  { id: "budget", labelKey: "landingStage.tabs.budget", fallback: "Budget" },
  { id: "purchases", labelKey: "landingStage.tabs.purchases", fallback: "Inköp" },
  { id: "customer", labelKey: "landingStage.tabs.customer", fallback: "Kundvy" },
];

const VIEWS: { id: DrawingView; labelKey: string; fallback: string }[] = [
  { id: "floor", labelKey: "floormap.viewPlan", fallback: "Plan" },
  { id: "elevation", labelKey: "floormap.viewWall", fallback: "Vägg" },
  { id: "3d", labelKey: "landingStage.view3d", fallback: "3D" },
];

/** The room the wall view opens on when nothing is selected: the kitchen, where the walls carry the most. */
function defaultWallRoom(shapes: FloorMapShape[], planId: string | null): FloorMapShape | undefined {
  const rooms = shapes.filter((s) => s.type === "room" && (!planId || s.planId === planId));
  return rooms.find((r) => /kök|kitchen/i.test(r.name ?? "")) ?? rooms[0];
}

/**
 * The rooms list reads its measures off the rooms row, which the planner writes as it syncs a drawing. The
 * example's rows were seeded without them, so the scene fills what is missing from the drawing it shows:
 * area and perimeter as the planner would write them, width and depth from the room's outline.
 */
function withDrawnMeasures(rooms: Room[], shapes: FloorMapShape[], drawingWins = false): Room[] {
  return rooms.map((room) => {
    const shape = shapes.find((s) => s.type === "room" && s.roomId === room.id);
    const points = (shape?.coordinates as PolygonCoordinates | undefined)?.points ?? [];
    if (points.length < 3) return room;
    const { areaSqM, perimeterMm } = roomPolygonMetrics(points);
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const drawn = {
      area_sqm: Math.round(areaSqM * 10) / 10,
      perimeter_mm: Math.round(perimeterMm),
      width_mm: Math.round(worldToMm(Math.max(...xs) - Math.min(...xs))),
      height_mm: Math.round(worldToMm(Math.max(...ys) - Math.min(...ys))),
    };
    // Once the visitor has changed the plan, the list follows her drawing, not the stored row.
    const dimensions = drawingWins ? { ...(room.dimensions ?? {}), ...drawn } : { ...drawn, ...(room.dimensions ?? {}) };
    const name = drawingWins && shape?.name ? shape.name : room.name;
    return { ...room, name, dimensions } as Room;
  });
}

interface PlannerStageProps {
  projectId: string;
  /** Tells the page around the frame what the visitor touched (tab, view, a room). */
  onInteract?: (what: string) => void;
  /** Open this part of the example (the landing page's steps ask for it); `n` makes a repeat a new request. */
  command?: { tab: string; view?: string; n: number } | null;
  /** Called once, when the drawing has its rooms: the page around the frame can stop showing its stand-in. */
  onReady?: () => void;
  /** The open tab, whoever opened it: the page around the frame marks the step it belongs to. */
  onTabChange?: (tab: StageTab) => void;
  /** She asked to go on drawing in the planner (her changes are already in this browser). */
  onContinue?: () => void;
}

/**
 * The landing page's scene: the demo project as the app shows it. Five tabs (Ritning,
 * Rum, Budget, Inköp, Kundvy) are the app's own views; Ritning switches between the plan,
 * the wall view and 3D. The plan may be changed in this page (StageDrawing) and Rum follows
 * it; everything else reads. One row of chrome, nothing that writes to the database.
 */
export function PlannerStage({ projectId, onInteract, command, onReady, onTabChange, onContinue }: PlannerStageProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StageTab>("drawing");
  const [project, setProject] = useState<Project | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [wallRoom, setWallRoom] = useState<FloorMapShape | null>(null);
  const [wallId, setWallId] = useState<string | null>(null);
  const viewMode = useFloorMapStore((s) => s.viewMode);
  // The rooms' outlines, read on their own: the list must not wait for the drawing tab to have loaded.
  const [roomShapes, setRoomShapes] = useState<FloorMapShape[]>([]);
  const edited = useEditorUiStore((s) => s.canUndo);
  // Read when the list is up: the plan's rooms as drawn now, so a dragged wall shows in Rum too.
  const listedRooms = useMemo(() => {
    if (!edited || tab !== "rooms") return withDrawnMeasures(rooms, roomShapes);
    const drawn = useFloorMapStore.getState().shapes.filter((s) => s.type === "room");
    return withDrawnMeasures(rooms, drawn, true);
  }, [rooms, roomShapes, edited, tab]);

  useEffect(() => {
    onTabChange?.(tab);
  }, [tab, onTabChange]);
  // Vägg clicked before the plan has loaded: open it as soon as there is a room to show.
  const wallPending = useRef(false);

  useEffect(() => {
    const store = useFloorMapStore.getState();
    store.setCurrentProjectId(projectId);
    store.setViewMode("floor");
    let cancelled = false;
    (async () => {
      const plans = await ensurePlansForProject(projectId, t("floorPlans.defaultName", "Planritning 1"));
      if (cancelled || plans.length === 0) return;
      store.setPlans(plans);
      store.setCurrentPlanId((plans.find((p) => p.isDefault) ?? plans[0]).id);
    })();
    (async () => {
      const [{ data: projectRow, error: projectError }, { data: roomRows }, { data: shapeRows }] = await Promise.all([
        supabase.from("projects").select("*").eq("id", projectId).single(),
        supabase.from("rooms").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
        // Only outlines on a plan: rows from before plans existed are leftovers in another format.
        supabase.from("floor_map_shapes").select("*").eq("project_id", projectId).eq("shape_type", "room").not("plan_id", "is", null),
      ]);
      if (cancelled) return;
      if (projectError) console.error("Stage: could not load the demo project", projectError);
      setProject(projectRow ?? null);
      setRooms((roomRows ?? []) as unknown as Room[]);
      setRoomShapes((shapeRows ?? []).map((row) => rowToShape(row as unknown as ShapeRow)));
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, t]);

  const closePanels = () => {
    const ui = useEditorUiStore.getState();
    ui.setRoomPanelId(null);
    ui.setWallDetailsId(null);
    ui.setObjectDetailsId(null);
    ui.setOpeningDetailsId(null);
  };

  const openView = useCallback(
    (view: DrawingView) => {
      const store = useFloorMapStore.getState();
      onInteract?.(`view:${view}`);
      if (view === "elevation") {
        const target = wallTarget(null);
        const room = target
          ? store.shapes.find((s) => s.id === target.roomShapeId)
          : defaultWallRoom(store.shapes, store.currentPlanId);
        if (!room) {
          wallPending.current = true;
          return;
        }
        wallPending.current = false;
        closePanels();
        setWallRoom(room);
        setWallId(target?.wallId ?? busiestWall(room, store.shapes) ?? null);
        store.setViewMode("elevation");
        return;
      }
      wallPending.current = false;
      if (view === "3d") closePanels();
      setWallRoom(null);
      store.setViewMode(view);
    },
    [onInteract]
  );

  // The scene writes nothing in any of its views (plan, wall, 3D), not only while the plan's canvas is up.
  useEffect(() => holdScratch(), []);

  // The example's work instructions on the drawing, turned on in this page; again after "Börja om" reloads the plan.
  useEffect(
    () =>
      useFloorMapStore.subscribe((state, prev) => {
        if (state.shapes !== prev.shapes || state.currentPlanId !== prev.currentPlanId) showStageInstructions();
      }),
    []
  );

  // Ready once the plan has a room to show.
  const readySent = useRef(false);
  useEffect(
    () =>
      useFloorMapStore.subscribe((state) => {
        if (readySent.current || !state.shapes.some((s) => s.type === "room")) return;
        readySent.current = true;
        onReady?.();
      }),
    [onReady]
  );

  useEffect(
    () =>
      useFloorMapStore.subscribe((state, prev) => {
        if (!wallPending.current || state.shapes === prev.shapes) return;
        if (defaultWallRoom(state.shapes, state.currentPlanId)) openView("elevation");
      }),
    [openView]
  );

  useEffect(() => {
    if (!command) return;
    const tabs: StageTab[] = ["drawing", "rooms", "budget", "purchases", "customer"];
    if (!tabs.includes(command.tab as StageTab)) return;
    setTab(command.tab as StageTab);
    if (command.tab === "drawing" && (command.view === "floor" || command.view === "elevation" || command.view === "3d")) openView(command.view);
  }, [command, openView]);

  const openTab = (next: StageTab) => {
    onInteract?.(`tab:${next}`);
    setTab(next);
  };

  // Rum → Ritning: the room is marked on the plan and its panel opens, as in the app.
  const showRoomOnPlan = (room: { id: string }) => {
    onInteract?.("room");
    setTab("drawing");
    const store = useFloorMapStore.getState();
    store.setViewMode("floor");
    setWallRoom(null);
    const shape = store.shapes.find((s) => s.type === "room" && s.roomId === room.id);
    if (!shape) return;
    store.setSelectedShapeIds([shape.id]);
    useEditorUiStore.getState().setRoomPanelId(shape.id, null);
    setTimeout(() => useFloorMapStore.getState().centerOnRoom(room.id), 250);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground" data-testid="planner-stage">
      <header className="flex h-11 shrink-0 items-center gap-5 border-b bg-card px-4">
        <span className="truncate font-display text-[15px] tracking-[-0.025em]" title={project?.name ?? undefined}>
          {t("landingStage.projectName", "Vasastan 3:a")}
        </span>
        <nav role="tablist" aria-label={t("landingStage.tabsLabel", "Projektets delar")} className="flex h-full items-stretch gap-4">
          {TABS.map(({ id, labelKey, fallback }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-testid={`stage-tab-${id}`}
              onClick={() => openTab(id)}
              className={cn(
                "-mb-px border-b-2 px-0.5 text-[13px] outline-none transition-colors focus-visible:text-foreground focus-visible:underline focus-visible:underline-offset-4",
                tab === id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t(labelKey, fallback)}
            </button>
          ))}
        </nav>
        {tab === "drawing" && <InstructionsToggle className="ml-auto mr-2" />}
        {tab === "drawing" && (
          <div role="group" aria-label={t("landingStage.viewsLabel", "Visa ritningen som")} className="flex rounded-full border p-0.5">
            {VIEWS.map(({ id, labelKey, fallback }) => (
              <button
                key={id}
                type="button"
                aria-pressed={viewMode === id}
                data-testid={`stage-view-${id}`}
                onClick={() => openView(id)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs outline-none transition-colors focus-visible:ring-1 focus-visible:ring-foreground/40",
                  viewMode === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(labelKey, fallback)}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="relative min-h-0 flex-1">
        {tab === "drawing" && (
          <StageDrawing
            projectId={projectId}
            wallRoom={wallRoom}
            wallId={wallId}
            onLeaveWall={() => openView("floor")}
            onEdit={() => onInteract?.("edit")}
            onContinue={() => {
              onInteract?.("continue");
              onContinue?.();
            }}
          />
        )}
        {tab !== "drawing" && (
          <div className="h-full overflow-y-auto" data-testid={`stage-panel-${tab}`}>
            <div className="container py-5">
              {tab === "rooms" && (
                <RoomsListV2
                  projectId={projectId}
                  rooms={listedRooms}
                  onRoomClick={showRoomOnPlan}
                  onNavigateToRoom={showRoomOnPlan}
                  onShowAllOnPlan={() => openTab("drawing")}
                />
              )}
              {tab === "budget" && (
                <>
                  {/* The scene's plan may be changed; these prices may not. Said before anyone expects them to move (blind review 4 nov). */}
                  <p className="m-0 mb-4 text-[13px] text-muted-foreground" data-testid="stage-budget-note">
                    {t("landingStage.budgetNote", "Priserna är firmans, satta per arbete, och ändras inte när du ändrar ritningen.")}{" "}
                    <button type="button" onClick={() => openTab("drawing")} className="text-foreground underline underline-offset-4">
                      {t("landingStage.budgetNoteLink", "Det ritningen räknar fram står under Ritning.")}
                    </button>
                  </p>
                  <BudgetTab projectId={projectId} currency={project?.currency} isReadOnly readOnlyReader="firm" userType="contractor" country={project?.country} />
                </>
              )}
              {tab === "purchases" && (
                <PurchaseRequestsTab projectId={projectId} currency={project?.currency} onNavigateTab={(next) => next === "budget" && openTab("budget")} />
              )}
              {tab === "customer" && project && (
                <CustomerViewTab
                  projectId={projectId}
                  projectName={project.name}
                  projectStartDate={project.start_date}
                  projectFinishDate={project.finish_goal_date}
                  currency={project.currency}
                  userType="homeowner"
                  address={project.address}
                  description={project.description}
                  status={project.status}
                  contractValue={project.contract_value}
                  coverImageUrl={project.cover_image_url}
                />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
