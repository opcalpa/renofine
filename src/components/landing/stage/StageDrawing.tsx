import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { EditorCanvas } from "@/components/floormap/editor/EditorCanvas";
import { RoomElevationView } from "@/components/floormap/RoomElevationView";
import { ThreeDBoundary } from "@/components/floormap/3d/ThreeDBoundary";
import { ObjectDetailsPanel } from "@/components/floormap/details/ObjectDetailsPanel";
import { WallDetailsPanel } from "@/components/floormap/details/WallDetailsPanel";
import { RoomFloorPanel } from "@/components/floormap/details/RoomFloorPanel";
import { OpeningDetailsPanel } from "@/components/floormap/details/OpeningDetailsPanel";
import { WorktopDetailsPanel } from "@/components/floormap/details/WorktopDetailsPanel";
import { MultiDetailsPanel } from "@/components/floormap/details/MultiDetailsPanel";
import { PanelReadOnlyProvider, PanelStandaloneProvider } from "@/components/floormap/details/panelParts";
import { useFloorMapStore } from "@/components/floormap/store";
import { usePanelInsetMeter } from "@/lib/sidePanel";
import type { FloorMapShape } from "@/components/floormap/types";
import { StageChain, StageNote } from "./StageChain";

const ThreeDFloorPlan = lazy(() => import("@/components/floormap/3d/ThreeDFloorPlan"));

interface StageDrawingProps {
  projectId: string;
  /** The room the wall view shows; null while the plan or 3D is up. */
  wallRoom: FloorMapShape | null;
  wallId: string | null;
  onLeaveWall: () => void;
  /** She changed the example (once per visit). */
  onEdit: () => void;
  /** She wants to go on in the planner. */
  onContinue: () => void;
}

/**
 * Ritning in the landing page's scene: the planner's own canvas, wall view and 3D.
 * The plan may be changed as a guest changes the demo in the planner (walls, rooms,
 * floors, names, through the same details panels), but only in this page: nothing is
 * written to the database or kept in the browser (EditorCanvas `scratch`). Under it the
 * chain counts floor, walls and skirting as they change (StageChain). The wall view and
 * 3D only look.
 */
export function StageDrawing({ projectId, wallRoom, wallId, onLeaveWall, onEdit, onContinue }: StageDrawingProps) {
  const { t } = useTranslation();
  const viewMode = useFloorMapStore((s) => s.viewMode);
  // The panel's width reaches the camera, so a chosen room moves out from under it, as in the app.
  const panelInsetRef = usePanelInsetMeter();

  return (
    <div className="flex h-full flex-col overflow-clip">
      <div className="relative min-h-0 flex-1">
        {viewMode === "floor" && <EditorCanvas isDemo scratch bare instructions />}

        {viewMode === "elevation" && wallRoom && (
          <RoomElevationView
            key={wallRoom.id}
            room={wallRoom}
            projectId={projectId}
            initialWallId={wallId ?? undefined}
            viewOnly
            embedded
            onClose={onLeaveWall}
          />
        )}

        {viewMode === "3d" && (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[color:var(--rf-board)]">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t("floormap.loading3DView")} />
              </div>
            }
          >
            <ThreeDBoundary>
              <ThreeDFloorPlan projectId={projectId} isReadOnly bare />
            </ThreeDBoundary>
          </Suspense>
        )}

        {viewMode === "floor" && (
          <PanelReadOnlyProvider value={false}>
            <PanelStandaloneProvider value>
              <div ref={panelInsetRef} className="absolute bottom-0 right-0 top-0 z-[45] flex" data-testid="stage-details-panels">
                <ObjectDetailsPanel projectId={projectId} isDemo />
                <WallDetailsPanel />
                <RoomFloorPanel projectId={null} jobsProjectId={projectId} />
                <OpeningDetailsPanel />
                <MultiDetailsPanel />
                <WorktopDetailsPanel />
              </div>
            </PanelStandaloneProvider>
          </PanelReadOnlyProvider>
        )}
        {viewMode === "3d" && (
          <PanelReadOnlyProvider value>
            <PanelStandaloneProvider value>
              <div ref={panelInsetRef} className="absolute bottom-0 right-0 top-0 z-[45] flex" data-testid="stage-details-panels">
                <ObjectDetailsPanel projectId={projectId} isDemo isReadOnly />
                <WallDetailsPanel isReadOnly />
                <RoomFloorPanel isReadOnly projectId={null} jobsProjectId={projectId} />
                <OpeningDetailsPanel isReadOnly />
                <WorktopDetailsPanel isReadOnly />
              </div>
            </PanelStandaloneProvider>
          </PanelReadOnlyProvider>
        )}
        {viewMode === "floor" && <StageNote onContinue={onContinue} />}
      </div>
      {viewMode === "floor" && <StageChain onEdit={onEdit} />}
    </div>
  );
}
