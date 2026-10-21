import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Map, PanelTop, Box, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFloorMapStore } from "./store";
import { useEditorUiStore } from "./editor/state/uiStore";
import { findRoomForWall } from "./editor/FloatingSelectionToolbar";

type ViewMode = "floor" | "elevation" | "3d";
type WallTarget = { roomShapeId: string; wallId?: string };

/**
 * What "Vägg" opens: the selected room (its first wall), the selected wall,
 * or the wall last shown. Null when there is nothing to point the view at.
 */
const wallTarget = (remembered: WallTarget | null): WallTarget | null => {
  const { shapes, selectedShapeIds, currentPlanId } = useFloorMapStore.getState();
  const selected = shapes.filter((s) => selectedShapeIds.includes(s.id));
  const room = selected.find((s) => s.type === "room");
  if (room) return { roomShapeId: room.id };
  for (const wall of selected.filter((s) => s.type === "wall")) {
    const wallRoom = findRoomForWall(wall, shapes, currentPlanId);
    if (wallRoom) return { roomShapeId: wallRoom.id, wallId: wall.id };
  }
  if (remembered && shapes.some((s) => s.id === remembered.roomShapeId)) {
    const wallStillThere = !remembered.wallId || shapes.some((s) => s.id === remembered.wallId);
    return wallStillThere ? remembered : { roomShapeId: remembered.roomShapeId };
  }
  return null;
};

/** The planner's three views, always visible: Plan · Vägg · 3D. */
export const PlannerViewSwitch = () => {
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
      toast(t("floormap.viewWallNeedsTarget"));
      return;
    }
    useEditorUiStore.getState().setElevationRequest(target);
  };

  const views: { mode: ViewMode; icon: LucideIcon; label: string; hint: string; testId: string; onClick: () => void }[] = [
    { mode: "floor", icon: Map, label: t("floormap.viewPlan"), hint: t("floormap.viewPlanHint"), testId: "view-plan", onClick: () => setViewMode("floor") },
    { mode: "elevation", icon: PanelTop, label: t("floormap.viewWall"), hint: t("floormap.viewWallHint"), testId: "view-wall", onClick: openWall },
    { mode: "3d", icon: Box, label: "3D", hint: t("floormap.view3dHint"), testId: "view-3d", onClick: () => setViewMode("3d") },
  ];

  return (
    <div className="flex items-center bg-muted/50 rounded-lg p-0.5 md:p-1" role="group">
      {views.map(({ mode, icon: Icon, label, hint, testId, onClick }) => (
        <Button
          key={mode}
          variant={viewMode === mode ? "secondary" : "ghost"}
          size="sm"
          onClick={onClick}
          className="h-8 px-1.5 md:px-3 text-xs"
          data-testid={testId}
          aria-pressed={viewMode === mode}
          aria-label={label}
          title={hint}
        >
          <Icon className="h-4 w-4 md:mr-1" />
          <span className="hidden md:inline">{label}</span>
        </Button>
      ))}
    </div>
  );
};
