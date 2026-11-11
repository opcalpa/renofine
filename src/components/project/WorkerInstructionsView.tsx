import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { HardHat, Loader2, Layers, List, Languages } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WorkerTaskCard, type WorkerTask } from "@/components/worker/WorkerTaskCard";
import { SwipeableRoomInstructions, groupWorkerTasksByRoom } from "@/components/room-instructions";
import type { FloorPlanObject, WallFinish, WallNote, WallObject, WallSurface } from "@/components/worker/roomObjectShared";
import {
  fetchWorkerRuntimeTranslations,
  needsRuntimeTranslation,
  applyWorkerRuntimeTranslations,
  WELCOME_ID,
} from "@/lib/workerContentTranslation";
import { WorkerPlanSheet } from "@/components/worker/WorkerPlanSheet";
import { MyThreadCard, type ThreadEntry } from "@/components/worker/MyThreadCard";
import { useWorkerPlan } from "@/components/worker/workerPlanStore";
import type { ShapeRow } from "@/components/floormap/utils/shapeRow";

interface WorkerInstructionsViewProps {
  projectId: string;
  /** Without a token: every work in the project, as a worker would see it before anyone is invited (F809). */
  workerToken?: string;
  displayName: string;
}

interface WorkerViewData {
  projectName: string;
  workerName: string;
  /** Effective language of THIS payload (worker's, or the preview override). */
  language: string;
  /** The worker's real language, regardless of the current preview override. */
  workerLanguage?: string;
  welcomeMessage?: string | null;
  canUploadPhotos: boolean;
  canToggleChecklist: boolean;
  tasks: WorkerTask[];
  floorPlan: Array<{
    id: string;
    roomId: string | null;
    points: Array<{ x: number; y: number }>;
    color: string;
    strokeColor: string;
    name: string | null;
  }> | null;
  floorPlanImage: { url: string; x: number; y: number } | null;
  // Wall elevations + placed objects — the richest part of what the worker
  // sees. Previously dropped here, so the owner's preview silently omitted them.
  floorPlanObjects?: FloorPlanObject[];
  wallObjects?: WallObject[];
  wallSurfaces?: WallSurface[];
  wallNotes?: WallNote[];
  wallFinishes?: WallFinish[];
  /** The whole plan behind the worker's rooms, for "Öppna ritningen". */
  planRows?: ShapeRow[] | null;
  /** Meddelanden as the worker reads them, "ny" since his last visit. */
  thread?: ThreadEntry[];
  previousVisitAt?: string | null;
}

export function WorkerInstructionsView({
  projectId,
  workerToken,
  displayName,
}: WorkerInstructionsViewProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<WorkerViewData | null>(null);
  const [viewMode, setViewMode] = useState<"rooms" | "list">("rooms");
  // Back-translation: null = worker's real language (exactly what they see);
  // "sv" = the owner's source text, so they can verify the translation faithful.
  const [previewLang, setPreviewLang] = useState<string | null>(null);

  const roomInstructions = useMemo(
    () => (data?.tasks ? groupWorkerTasksByRoom(data.tasks) : []),
    [data?.tasks]
  );

  // Same plan the worker's link gets, so "Öppna ritningen" shows here too.
  useEffect(() => {
    useWorkerPlan.getState().setRows(data?.planRows ?? null);
  }, [data?.planRows]);
  useEffect(() => () => useWorkerPlan.setState({ rows: null, isOpen: false, openRoomId: null }), []);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workerToken, projectId, previewLang]);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data: result, error } = await supabase.functions.invoke(
        "get-worker-data",
        {
          body: workerToken
            ? { token: workerToken, preview: true, previewLang: previewLang ?? undefined }
            : { projectId, preview: true, previewLang: previewLang ?? undefined },
        }
      );

      if (error || result?.error) {
        setData(null);
        return;
      }

      const viewData = result as WorkerViewData;
      setData(viewData);

      // Run the SAME runtime translation pass the worker gets, so the preview
      // matches exactly (wall notes, object finish, instruction-image prose).
      // In Swedish mode these are already the source, so we skip.
      if (needsRuntimeTranslation(viewData.language)) {
        void fetchWorkerRuntimeTranslations(viewData, viewData.language).then((trMap) => {
          if (trMap.size === 0) return;
          setData((prev) =>
            prev ? { ...applyWorkerRuntimeTranslations(prev, trMap), welcomeMessage: trMap.get(WELCOME_ID) || prev.welcomeMessage } : prev,
          );
        });
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleTaskUpdate = (taskId: string, updates: Partial<WorkerTask>) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, ...updates } : t
        ),
      };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <HardHat className="h-10 w-10 text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">
          {t("sharing.noAssignedTasks", "No tasks assigned to this person")}
        </p>
      </div>
    );
  }

  // The worker's own language — offer the toggle only when it isn't sv/en
  // (otherwise the source and the worker's view are identical anyway).
  const realWorkerLang = data.workerLanguage || data.language;
  const canToggleLanguage = needsRuntimeTranslation(realWorkerLang);
  const showingSource = previewLang === "sv";

  return (
    <div className="space-y-4">
      <WorkerPlanSheet />
      {/* Header — mirrors worker view header */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
          <HardHat className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-semibold">
            {workerToken
              ? t("sharing.instructionsFor", { name: displayName })
              : t("sharing.anyWorkerTitle", "Så ser en hantverkare arbetena")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {workerToken
              ? t("teamWorker.tasksAssigned", "{{count}} tasks", { count: data.tasks.length })
              : t("sharing.anyWorkerHint", "Alla {{count}} arbeten i projektet. Den du bjuder in ser bara de arbeten du väljer.", { count: data.tasks.length })}
          </p>
        </div>
        {/* View toggle: how the instructions are laid out, as on the worker's page */}
        <div className="flex rounded-md border bg-muted/30 p-0.5">
          {([
            ["rooms", Layers, t("worker.viewRooms", "Rooms")],
            ["list", List, t("worker.viewList", "List")],
          ] as const).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              aria-pressed={viewMode === mode}
              className={`flex flex-col items-center rounded px-1.5 py-0.5 transition-colors ${viewMode === mode ? "bg-background shadow-sm" : "text-muted-foreground"}`}
            >
              <Icon className="h-4 w-4" />
              <span className="text-[10px] leading-tight">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Back-translation toggle: verify the translated instructions say what
          you meant, without reading the worker's language yourself. */}
      {canToggleLanguage && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2">
          <Languages className="h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="flex-1 text-xs text-muted-foreground">
            {showingSource
              ? t("sharing.previewShowingSource", "Visar din svenska källtext.")
              : t("sharing.previewShowingWorker", "Visar exakt vad {{name}} ser ({{lang}}).", {
                  name: displayName,
                  lang: realWorkerLang.toUpperCase(),
                })}
          </p>
          <button
            type="button"
            onClick={() => setPreviewLang(showingSource ? null : "sv")}
            className="shrink-0 rounded-md border bg-background px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
          >
            {showingSource
              ? t("sharing.previewSeeWorkerLang", "Se på {{lang}}", { lang: realWorkerLang.toUpperCase() })
              : t("sharing.previewSeeSwedish", "Visa på svenska")}
          </button>
        </div>
      )}

      {data.thread && data.thread.length > 0 && (
        <MyThreadCard entries={data.thread} previousVisitAt={data.previousVisitAt} />
      )}

      {/* Content — identical to WorkerView */}
      {data.tasks.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p className="text-sm">{t("worker.noTasks", "No tasks assigned yet.")}</p>
        </div>
      ) : viewMode === "rooms" ? (
        <div className="border rounded-lg overflow-hidden min-h-[400px]">
          <SwipeableRoomInstructions
            rooms={roomInstructions}
            floorPlanShapes={data.floorPlan ?? undefined}
            floorPlanObjects={data.floorPlanObjects}
            wallObjects={data.wallObjects}
            wallSurfaces={data.wallSurfaces}
            wallNotes={data.wallNotes}
            wallFinishes={data.wallFinishes}
            canToggleChecklist={false}
            canUploadPhotos={false}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {data.tasks.map((task) => (
            <WorkerTaskCard
              key={task.id}
              task={task}
              token={workerToken ?? ""}
              canToggleChecklist={false}
              canUploadPhotos={false}
              floorPlan={data.floorPlan}
              floorPlanImage={data.floorPlanImage}
              floorPlanObjects={data.floorPlanObjects}
              wallObjects={data.wallObjects}
              wallSurfaces={data.wallSurfaces}
              wallNotes={data.wallNotes}
              wallFinishes={data.wallFinishes}
              onTaskUpdate={handleTaskUpdate}
            />
          ))}
        </div>
      )}
    </div>
  );
}
