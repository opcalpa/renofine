import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Map as MapIcon, PanelTop, Box, Footprints, ChevronDown, Eye, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { faceRoomAt } from './3d/wallFace';
import { useFloorMapStore } from "./store";
import { useEditorUiStore } from "./editor/state/uiStore";
import { findRoomForWall } from "./editor/FloatingSelectionToolbar";
import { objectWallTarget } from "./editor/objects/objectWall";
import { worldFromWallRelative } from "./editor/objects/objectModel";
import { pointInPolygon } from "./utils/roomItemLink";
import { polygonAreaM2 } from "./utils/floorZones";
import { planOnScreenMM } from "./3d/controls/cameraMemory";
import type { FloorMapShape } from "./types";

type ViewMode = "floor" | "elevation" | "3d" | "walk";
export type WallTarget = { roomShapeId: string; wallId?: string };

/**
 * The room's wall with the most things standing in the room (the kitchen run,
 * not an empty wall), or undefined so the wall view starts on its first wall.
 */
export const busiestWall = (room: FloorMapShape, shapes: FloorMapShape[]): string | undefined => {
  const points = (room.coordinates as { points?: { x: number; y: number }[] }).points;
  if (!points?.length) return undefined;
  const walls: Map<string, FloorMapShape> = new Map(shapes.filter((s) => s.type === "wall").map((w) => [w.id, w]));
  const counts: Map<string, number> = new Map();
  for (const s of shapes) {
    const wallId = s.wallRelative?.wallId;
    const host = wallId ? walls.get(wallId) : undefined;
    if (!wallId || !host || !s.wallRelative) continue;
    if (room.planId && s.planId && s.planId !== room.planId) continue;
    const placed = worldFromWallRelative(s.wallRelative, host);
    if (placed && pointInPolygon(placed.center, points)) counts.set(wallId, (counts.get(wallId) ?? 0) + 1);
  }
  let best: string | undefined;
  let most = 0;
  for (const [id, n] of counts) {
    if (n > most) {
      most = n;
      best = id;
    }
  }
  return best;
};

/**
 * What "Vägg" opens: the selected room (its busiest wall, else its first), the selected wall,
 * the wall a selected object hangs on or stands against, or the wall last shown. Null when there is nothing to point the view at.
 */
export const wallTarget = (remembered: WallTarget | null): WallTarget | null => {
  const { shapes, selectedShapeIds, currentPlanId } = useFloorMapStore.getState();
  const selected = shapes.filter((s) => selectedShapeIds.includes(s.id));
  const room = selected.find((s) => s.type === "room");
  if (room) return { roomShapeId: room.id, wallId: busiestWall(room, shapes) };
  for (const wall of selected.filter((s) => s.type === "wall")) {
    // The side you clicked is the side you see there (painted in the hall, the wall view opened in the living room).
    const face = useEditorUiStore.getState().wallFace;
    const seen = face?.wallId === wall.id ? faceRoomAt(wall, face.side, face.t, shapes, currentPlanId).room : null;
    const wallRoom = seen ?? findRoomForWall(wall, shapes, currentPlanId);
    if (wallRoom) return { roomShapeId: wallRoom.id, wallId: wall.id };
  }
  // An object: the wall it hangs on, or the one it stands against (a stair along the hall).
  for (const obj of selected.filter((s) => s.metadata?.isUnifiedObject)) {
    const target = objectWallTarget(obj, shapes, currentPlanId);
    if (target) return target;
  }
  if (remembered && shapes.some((s) => s.id === remembered.roomShapeId)) {
    const wallStillThere = !remembered.wallId || shapes.some((s) => s.id === remembered.wallId);
    return wallStillThere ? remembered : { roomShapeId: remembered.roomShapeId };
  }
  return null;
};

/**
 * Where Gå runt stands you, coming from the plan or the wall view: the selected room, the room you looked at,
 * the room in the middle of the plan's screen, else the largest. Undefined only when the plan has no rooms.
 */
export const walkRoomFrom = (lookedAt?: string): string | undefined => {
  const { shapes, selectedShapeIds, currentPlanId, viewState, scaleSettings } = useFloorMapStore.getState();
  const rooms = shapes.filter((s) => s.type === "room" && (!currentPlanId || !s.planId || s.planId === currentPlanId));
  const pointsOf = (r: FloorMapShape) => (r.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
  const picked = rooms.find((r) => selectedShapeIds.includes(r.id)) ?? rooms.find((r) => r.id === lookedAt);
  if (picked) return picked.id;
  const screen = planOnScreenMM(viewState, scaleSettings.pixelsPerMm || 0.1);
  const middle = { x: (screen.minX + screen.maxX) / 2, y: (screen.minZ + screen.maxZ) / 2 };
  const under = rooms.find((r) => pointsOf(r).length > 2 && pointInPolygon(middle, pointsOf(r)));
  if (under) return under.id;
  return rooms.reduce<FloorMapShape | undefined>((a, r) => (!a || polygonAreaM2(pointsOf(r)) > polygonAreaM2(pointsOf(a)) ? r : a), undefined)?.id;
};

/**
 * The planner's four views: Plan · Vägg · 3D · Gå (dom 14 dec § 5: four angles on one home). One button shows the
 * view you are in and opens the four (Carl 14 dec: four buttons took the top bar's room for one purpose).
 * Gå stands you in the selected room, else the one 3D looked at. From the wall
 * view, `roomShapeId` and `wallId` are the room and the wall you were looking
 * at: 3D opens framed on the room with that wall marked, and the plan comes
 * back with the wall marked (the room when the page has no wall).
 */
export const PlannerViewSwitch = ({ roomShapeId, wallId, testIdPrefix = "" }: { roomShapeId?: string; wallId?: string; testIdPrefix?: string } = {}) => {
  const { t } = useTranslation();
  const planView = useFloorMapStore((s) => s.viewMode);
  const setViewMode = useFloorMapStore((s) => s.setViewMode);
  const mode3d = useEditorUiStore((s) => s.mode3d);
  const viewMode: ViewMode = planView === "3d" && mode3d === "walk" ? "walk" : planView;

  // The last wall view opened from anywhere (context menu, wall panel, this
  // switch), so "Vägg" with nothing selected returns to it.
  const lastWallRef = useRef<WallTarget | null>(null);
  useEffect(
    () =>
      useEditorUiStore.subscribe((state, prev) => {
        const r = state.elevationRequest;
        if (r && r !== prev.elevationRequest) {
          lastWallRef.current = { roomShapeId: r.roomShapeId, wallId: r.wallId };
        }
      }),
    []
  );

  const openWall = () => {
    if (planView === "elevation") return;
    const target = wallTarget(lastWallRef.current);
    if (!target) {
      toast(t("floormap.viewWallNeedsTarget"), { duration: 6000 });
      return;
    }
    useEditorUiStore.getState().setElevationRequest(target);
  };

  // Leaving the wall view: what you looked at stays marked where you go.
  const markLookedAt = () => {
    const target = wallId ?? roomShapeId;
    const { shapes: all, selectedShapeIds: marked, setSelectedShapeIds } = useFloorMapStore.getState();
    if (!target || !all.some((s) => s.id === target)) return;
    // A cabinet or a door marked on that wall is what you looked at; the wall would take its mark away.
    const onIt = (s: FloorMapShape) => marked.includes(s.id) && (s.wallRelative?.wallId === target || s.parentWallId === target);
    if (!all.some(onIt)) setSelectedShapeIds([target]);
  };

  const views: { mode: ViewMode; icon: LucideIcon; label: string; hint: string; testId: string; onClick: () => void }[] = [
    { mode: "floor", icon: MapIcon, label: t("floormap.viewPlan"), hint: t("floormap.viewPlanHint"), testId: "view-plan", onClick: () => {
      markLookedAt();
      setViewMode("floor");
    } },
    { mode: "elevation", icon: PanelTop, label: t("floormap.viewWall"), hint: t("floormap.viewWallHint"), testId: "view-wall", onClick: openWall },
    { mode: "3d", icon: Box, label: "3D", hint: t("floormap.view3dHint"), testId: "view-3d", onClick: () => {
      if (roomShapeId && planView !== "3d") useEditorUiStore.getState().setFocusRoomId(roomShapeId);
      useEditorUiStore.getState().setMode3d("orbit");
      markLookedAt();
      setViewMode("3d");
    } },
    { mode: "walk", icon: Footprints, label: t("floormap.3dWalk"), hint: t("floormap.viewWalkHint"), testId: "view-walk", onClick: () => {
      if (viewMode === "walk") return;
      const ui = useEditorUiStore.getState();
      // In 3D with nothing selected, walking starts where the camera looks; from the plan it needs a room.
      const { shapes, selectedShapeIds } = useFloorMapStore.getState();
      const picked = planView === "3d" ? shapes.find((s) => s.type === "room" && selectedShapeIds.includes(s.id))?.id : walkRoomFrom(roomShapeId);
      // From the plan, exactly as the room menu's Gå runt: framed on the room, and the request stands you in it once
      // the scene is up. Walk mode set before that draws nothing, so with no room yet (still loading) 3D opens from outside.
      if (picked && planView !== "3d") ui.setFocusRoomId(picked);
      if (picked) ui.setWalkRoomId(picked);
      ui.setMode3d(planView === "3d" ? "walk" : "orbit");
      setViewMode("3d");
    } },
  ];

  const current = views.find((v) => v.mode === viewMode) ?? views[0];
  // Opens on the click, not the press: in 3D the press that opened the menu also counted as one outside it and shut it.
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    // Not modal: a modal menu turns the page's pointer off while it closes, and the first click on the drawing after
    // choosing a view went nowhere.
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setOpen((o) => !o)}
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 px-2 text-xs"
          data-testid={testIdPrefix + "view-switch"}
          data-view={viewMode}
          title={t("floormap.viewSwitchHint")}
        >
          {/* The eye says what you are looking at (Carl 15 dec: "👁 : Plan ⌄"); the rows keep each view's own icon. */}
          <Eye className="h-4 w-4" />
          <span>{current.label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      {/* Open until a click outside or Esc: a panel that takes focus as it mounts (a selected room's) does not close it. */}
      <DropdownMenuContent align="end" className="z-[70] w-64" onCloseAutoFocus={(e) => e.preventDefault()} onFocusOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          // A press on the button itself is its click's to toggle.
          if (triggerRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <DropdownMenuRadioGroup value={viewMode}>
          {views.map(({ mode, icon: Icon, label, hint, testId, onClick }) => (
            <DropdownMenuRadioItem key={mode} value={mode} onSelect={onClick} data-testid={testIdPrefix + testId} className="items-start py-2">
              <Icon className="mr-2 mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm">{label}</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
