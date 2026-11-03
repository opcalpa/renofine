import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Map as MapIcon, PanelTop, Box, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useFloorMapStore } from "./store";
import { useEditorUiStore } from "./editor/state/uiStore";
import { findRoomForWall } from "./editor/FloatingSelectionToolbar";
import { objectWallTarget } from "./editor/objects/objectWall";
import { worldFromWallRelative } from "./editor/objects/objectModel";
import { pointInPolygon } from "./utils/roomItemLink";
import type { FloorMapShape } from "./types";

type ViewMode = "floor" | "elevation" | "3d";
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
    const wallRoom = findRoomForWall(wall, shapes, currentPlanId);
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
 * The planner's three views, always visible: Plan · Vägg · 3D. From the wall
 * view, `roomShapeId` and `wallId` are the room and the wall you were looking
 * at: 3D opens framed on the room with that wall marked, and the plan comes
 * back with the wall marked (the room when the page has no wall).
 */
export const PlannerViewSwitch = ({ roomShapeId, wallId, testIdPrefix = "" }: { roomShapeId?: string; wallId?: string; testIdPrefix?: string } = {}) => {
  const { t } = useTranslation();
  const viewMode = useFloorMapStore((s) => s.viewMode);
  const setViewMode = useFloorMapStore((s) => s.setViewMode);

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
    if (viewMode === "elevation") return;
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
    if (target && useFloorMapStore.getState().shapes.some((s) => s.id === target)) useFloorMapStore.getState().setSelectedShapeIds([target]);
  };

  const views: { mode: ViewMode; icon: LucideIcon; label: string; hint: string; testId: string; onClick: () => void }[] = [
    { mode: "floor", icon: MapIcon, label: t("floormap.viewPlan"), hint: t("floormap.viewPlanHint"), testId: "view-plan", onClick: () => {
      markLookedAt();
      setViewMode("floor");
    } },
    { mode: "elevation", icon: PanelTop, label: t("floormap.viewWall"), hint: t("floormap.viewWallHint"), testId: "view-wall", onClick: openWall },
    { mode: "3d", icon: Box, label: "3D", hint: t("floormap.view3dHint"), testId: "view-3d", onClick: () => {
      if (roomShapeId && viewMode !== "3d") useEditorUiStore.getState().setFocusRoomId(roomShapeId);
      markLookedAt();
      setViewMode("3d");
    } },
  ];

  return (
    <div className="flex items-center bg-muted/50 rounded-lg p-0.5 md:p-1" role="group">
      {views.map(({ mode, icon: Icon, label, hint, testId, onClick }) => (
        <Button
          key={mode}
          variant={viewMode === mode ? "secondary" : "ghost"}
          size="sm"
          onClick={onClick}
          // The active view gets a hairline frame: secondary alone barely
          // differs from the segment's ground, so 3D looked like no view at all.
          className={cn(
            "h-8 px-1.5 lg:px-3 text-xs",
            viewMode === mode ? "bg-background text-foreground ring-1 ring-border hover:bg-background" : "text-muted-foreground"
          )}
          data-testid={testIdPrefix + testId}
          aria-pressed={viewMode === mode}
          aria-label={label}
          title={hint}
        >
          <Icon className="h-4 w-4 lg:mr-1" />
          <span className="hidden lg:inline">{label}</span>
        </Button>
      ))}
    </div>
  );
};
