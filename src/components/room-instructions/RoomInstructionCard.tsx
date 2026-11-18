import { useState } from "react";
import { PinnedImage, type ImagePin } from "@/components/shared/PinnedImage";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { getStatusBadgeColor } from "@/lib/statusColors";
import { ColorSwatchRow } from "@/components/worker/ColorSwatchRow";
import { RoomObjectViews } from "@/components/worker/RoomObjectViews";
import { WallFinishList } from "@/components/worker/WallFinishList";
import type { FloorPlanObject, WallFinish, WallNote, WallObject, WallSurface } from "@/components/worker/roomObjectShared";
import {
  ChevronDown,
  Camera,
  Loader2,
  ImageIcon,
  Ruler,
  Package,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatTaskSpan } from "@/lib/dateUtils";
import type { RoomInstruction, RoomTask, FloorPlanShape } from "./types";

interface RoomInstructionCardProps {
  room: RoomInstruction;
  floorPlanShapes?: FloorPlanShape[];
  floorPlanObjects?: FloorPlanObject[];
  wallObjects?: WallObject[];
  wallSurfaces?: WallSurface[];
  wallNotes?: WallNote[];
  wallFinishes?: WallFinish[];
  /** Worker token — enables "ask a question" on tapped objects (W3). */
  token?: string;
  canToggleChecklist?: boolean;
  canUploadPhotos?: boolean;
  onChecklistToggle?: (taskId: string, checklistId: string, itemId: string, completed: boolean) => void;
  onPhotoUpload?: (taskId: string | null, roomId: string, category: "progress" | "completed", file: File, progress?: number) => void;
}

const statusKey = (s: string) => {
  const map: Record<string, string> = {
    to_do: "toDo", in_progress: "inProgress", on_hold: "onHold",
    awaiting_review: "awaitingReview",
  };
  return map[s] || s;
};

export function RoomInstructionCard({
  room,
  floorPlanShapes,
  floorPlanObjects,
  wallObjects,
  wallSurfaces,
  wallNotes,
  wallFinishes,
  token,
  canToggleChecklist = false,
  canUploadPhotos = false,
  onChecklistToggle,
  onPhotoUpload,
}: RoomInstructionCardProps) {
  const { t } = useTranslation();
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(() => new Set(room.tasks.map((t) => t.id)));
  const [uploading, setUploading] = useState(false);

  const toggleTask = (taskId: string) => {
    setExpandedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const progressPct = room.progress.total > 0
    ? Math.round((room.progress.completed / room.progress.total) * 100)
    : 0;

  const handleFileUpload = async (taskId: string | null, category: "progress" | "completed", e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onPhotoUpload) return;
    setUploading(true);
    try {
      await onPhotoUpload(taskId, room.id, category, file);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  // "Dela foto" — one button replaces the old progress/completed pair. After the
  // photo is picked, the worker confirms status (and, when there is no checklist
  // to derive progress from, a %). Photo + progress travel together.
  const hasChecklist = room.tasks.some((tk) =>
    (tk.checklists || []).some((cl) => (cl.items?.length ?? 0) > 0)
  );
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [shareCategory, setShareCategory] = useState<"progress" | "completed">("progress");
  const [sharePct, setSharePct] = useState(0);

  const pickShareFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShareFile(file);
    setShareCategory("progress");
    setSharePct(progressPct);
    e.target.value = "";
  };

  const confirmShare = async () => {
    if (!shareFile || !onPhotoUpload) return;
    setUploading(true);
    try {
      await onPhotoUpload(
        null,
        room.id,
        shareCategory,
        shareFile,
        hasChecklist ? undefined : sharePct,
      );
      setShareFile(null);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Room header */}
      <div className="space-y-2.5">
        <div className="rf-eyebrow">
          {room.name ? t("worker.roomEyebrow", "RUM") : t("worker.tasksEyebrow", "ARBETEN")}
        </div>
        {/* "Utan rum" as a room title read like an error (blind review 8 nov). */}
        <h2 className="rf-display text-3xl leading-none text-[var(--rf-ink)]">
          {room.name ||
            (room.wholePlan
              ? t("worker.wholeJobHeading", "Hela jobbet")
              : t("worker.noRoomHeading", "Not in a particular room"))}
        </h2>
        {room.dimensions && (
          <div className="flex items-center gap-3 text-xs text-[var(--rf-fg-muted)]">
            <Ruler className="h-3.5 w-3.5" />
            {room.dimensions.area_sqm && <span className="rf-num">{room.dimensions.area_sqm} m²</span>}
            {room.dimensions.ceiling_height_mm && (
              <span>{t("rooms.ceilingHeight", "Takhöjd")}: <span className="rf-num">{(room.dimensions.ceiling_height_mm / 1000).toFixed(1)}m</span></span>
            )}
          </div>
        )}
        {/* Progress from the ticked checklist items only: without a checklist "0 %" says nothing a status does not
            (beslut 18 nov § 6). Nobody drags a slider: the ticks are the progress. */}
        {room.progress.fromChecklist && (
          <div className="flex items-center gap-2.5 pt-1">
            <Progress value={progressPct} className="flex-1 h-1.5" />
            <span className="rf-num text-xs text-[var(--rf-fg-muted)]">{progressPct}%</span>
          </div>
        )}
      </div>

      {/* Floor plan + wall instruction views */}
      {(room.id !== "__none__" || room.wholePlan) &&
        ((floorPlanShapes && floorPlanShapes.length > 0) ||
          (floorPlanObjects || []).some((o) => o.roomId === room.id) ||
          (wallObjects || []).some((o) => o.roomId === room.id) ||
          (wallNotes || []).some((n) => n.roomId === room.id) ||
          (wallSurfaces || []).some((s) => s.roomId === room.id)) && (
          <RoomObjectViews
            shapes={floorPlanShapes || []}
            highlightRoomId={room.id}
            floorObjects={floorPlanObjects}
            wallObjects={wallObjects}
            wallSurfaces={wallSurfaces}
            wallNotes={wallNotes}
            planNotes={room.planNotes}
            ceilingHeightMm={room.dimensions?.ceiling_height_mm ?? null}
            token={token}
            className="rounded-lg border"
            wholePlan={room.wholePlan}
            roomName={room.name}
            askTaskId={room.tasks.length === 1 ? room.tasks[0].id : null}
          />
        )}

      {/* Color specs — reuse existing ColorSwatchRow */}
      <ColorSwatchRow
        wallSpec={room.wallSpec}
        ceilingSpec={room.ceilingSpec}
        floorSpec={room.floorSpec}
      />

      {/* Each wall's band and paint, in words: "Vägg mot Kök: kakel till 2 050 mm" */}
      <WallFinishList finishes={wallFinishes} roomId={room.id} />

      {/* Reference / instruction images */}
      {room.referencePhotos.length > 0 && (
        <PhotoStrip
          label={t("rooms.referenceImages", "Förebilder")}
          icon={<ImageIcon className="h-3.5 w-3.5" />}
          photos={room.referencePhotos}
        />
      )}

      {/* Tasks with checklists */}
      <div className="space-y-2">
        {room.tasks.map((task) => (
          <TaskSection
            key={task.id}
            task={task}
            roomId={room.id}
            expanded={expandedTasks.has(task.id)}
            onToggle={() => toggleTask(task.id)}
            canToggleChecklist={canToggleChecklist}
            canUploadPhotos={canUploadPhotos}
            onChecklistToggle={onChecklistToggle}
            onPhotoUpload={onPhotoUpload}
          />
        ))}
      </div>

      {/* Materials */}
      {room.materials.length > 0 && (
        <div className="rounded-lg border p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground uppercase">
            <Package className="h-3.5 w-3.5" />
            {t("rooms.materials", "Material")}
          </div>
          <div className="space-y-1">
            {room.materials.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-sm">
                <span>{m.name}</span>
                <span className="text-muted-foreground text-xs">
                  {m.quantity} {m.unit}
                  {m.vendorName && ` · ${m.vendorName}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Progress photos */}
      {room.progressPhotos.length > 0 && (
        <PhotoStrip
          label={t("rooms.progressPhotos", "Progressbilder")}
          icon={<Clock className="h-3.5 w-3.5" />}
          photos={room.progressPhotos}
        />
      )}

      {/* Completed photos */}
      {room.completedPhotos.length > 0 && (
        <PhotoStrip
          label={t("rooms.completedPhotos", "Slutförda bilder")}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          photos={room.completedPhotos}
        />
      )}

      {/* Share photo — one button; status (+ optional %) confirmed in the dialog */}
      {canUploadPhotos && (
        <UploadButton
          label={t("rooms.sharePhoto", "Dela foto")}
          uploading={uploading}
          onChange={pickShareFile}
        />
      )}

      <Dialog open={!!shareFile} onOpenChange={(o) => !o && setShareFile(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("rooms.sharePhoto", "Dela foto")}</DialogTitle>
          </DialogHeader>

          {shareFile && (
            <div className="space-y-4">
              <img
                src={URL.createObjectURL(shareFile)}
                alt=""
                className="max-h-48 w-full rounded-lg object-cover"
              />

              <div>
                <p className="mb-1.5 text-sm font-medium">
                  {t("rooms.shareStatusQ", "Hur går arbetet?")}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["progress", "completed"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setShareCategory(cat);
                        if (!hasChecklist) setSharePct(cat === "completed" ? 100 : sharePct);
                      }}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-sm transition",
                        shareCategory === cat
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground",
                      )}
                    >
                      {cat === "progress"
                        ? t("rooms.shareInProgress", "Pågående")
                        : t("rooms.shareDone", "Klart")}
                    </button>
                  ))}
                </div>
              </div>

              {!hasChecklist && (
                <div>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="font-medium">{t("rooms.shareProgressQ", "Hur långt är arbetet?")}</span>
                    <span className="tabular-nums text-muted-foreground">{sharePct}%</span>
                  </div>
                  <Slider
                    value={[sharePct]}
                    min={0}
                    max={100}
                    step={5}
                    onValueChange={([v]) => {
                      setSharePct(v);
                      setShareCategory(v >= 100 ? "completed" : "progress");
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setShareFile(null)} disabled={uploading}>
              {t("common.cancel", "Avbryt")}
            </Button>
            <Button onClick={confirmShare} disabled={uploading}>
              {uploading ? t("common.saving", "Sparar…") : t("rooms.sharePhoto", "Dela foto")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// --- Sub-components ---

function PhotoStrip({ label, icon, photos }: { label: string; icon: React.ReactNode; photos: Array<{ id: string; url: string; caption: string | null }> }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground uppercase flex items-center gap-1.5">
        {icon}
        {label}
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
        {photos.map((photo) => (
          <img
            key={photo.id}
            src={photo.url}
            alt={photo.caption || ""}
            className="h-24 w-32 rounded-lg object-cover flex-shrink-0 border"
            loading="lazy"
          />
        ))}
      </div>
    </div>
  );
}

function TaskSection({
  task,
  roomId,
  expanded,
  onToggle,
  canToggleChecklist,
  canUploadPhotos,
  onChecklistToggle,
  onPhotoUpload,
}: {
  task: RoomTask;
  roomId: string;
  expanded: boolean;
  onToggle: () => void;
  canToggleChecklist: boolean;
  canUploadPhotos: boolean;
  onChecklistToggle?: (taskId: string, checklistId: string, itemId: string, completed: boolean) => void;
  onPhotoUpload?: (taskId: string | null, roomId: string, category: "progress" | "completed", file: File, progress?: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const span = formatTaskSpan(task.startDate, task.finishDate, i18n.language);
  const [taskUploading, setTaskUploading] = useState(false);
  const totalItems = task.checklists.reduce((sum, cl) => sum + cl.items.length, 0);
  const completedItems = task.checklists.reduce((sum, cl) => sum + cl.items.filter((i) => i.completed).length, 0);
  const isAwaitingOrCompleted = task.status === "awaiting_review" || task.status === "completed";

  const handleCompletionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onPhotoUpload) return;
    setTaskUploading(true);
    try {
      await onPhotoUpload(task.id, roomId, "completed", file);
    } finally {
      setTaskUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="rounded-lg border overflow-hidden">
      <button
        type="button"
        className="flex items-center gap-2 w-full p-3 text-left hover:bg-muted/50 transition-colors"
        onClick={onToggle}
      >
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform flex-shrink-0", !expanded && "-rotate-90")} />
        <span className="text-sm font-medium flex-1 truncate">{task.title}</span>
        {span && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{span}</span>}
        {task.requiresCompletionPhoto && !isAwaitingOrCompleted && (
          <span className="text-[10px] text-muted-foreground flex items-center gap-0.5" aria-label={t("worker.photoRequiredHint", "Photo required to finish")}>
            <Camera className="h-3 w-3" />
          </span>
        )}
        <Badge className={cn("text-[10px] px-1.5", getStatusBadgeColor(task.status))}>
          {t(`statuses.${statusKey(task.status)}`, task.status)}
        </Badge>
        {totalItems > 0 && (
          <span className="text-[10px] text-muted-foreground tabular-nums">{completedItems}/{totalItems}</span>
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t bg-muted/20">
          {task.description && (
            <p className="text-xs text-muted-foreground pt-2 whitespace-pre-line">{task.description}</p>
          )}

          {task.instructionImages.length > 0 && (
            <div className="space-y-2 pt-1">
              {task.instructionImages.map((img, i) => (
                <div key={i} className="rounded-lg border bg-card overflow-hidden">
                  <a href={img.url} target="_blank" rel="noopener noreferrer" className="block">
                    <PinnedImage
                      src={img.url}
                      pins={img.pins}
                      className={img.pins?.length ? "bg-muted" : "max-h-60 object-cover bg-muted"}
                    />
                  </a>
                  {(img.translatedDescription || img.description) && (
                    <p className="px-2.5 py-2 text-xs whitespace-pre-wrap text-foreground/90 border-t bg-muted/30">
                      {img.translatedDescription || img.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {task.checklists.map((cl) => (
            <div key={cl.id} className="space-y-1">
              {cl.title && <p className="text-xs font-medium">{cl.title}</p>}
              {cl.items.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-2 py-1 text-sm cursor-pointer"
                >
                  <Checkbox
                    checked={item.completed}
                    disabled={!canToggleChecklist}
                    onCheckedChange={(checked) => {
                      onChecklistToggle?.(task.id, cl.id, item.id, !!checked);
                    }}
                  />
                  <span className={cn(item.completed && "line-through text-muted-foreground")}>
                    {item.title}
                  </span>
                </label>
              ))}
            </div>
          ))}

          {task.photos.length > 0 && (
            <>
            {/* His own photos of the job, named, so a photo of the plan does not read as a second drawing. */}
            <p className="text-xs font-medium uppercase text-muted-foreground">{t("worker.jobPhotos", "Foton från jobbet")}</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {task.photos.map((photo) => (
                <img
                  key={photo.id}
                  src={photo.url}
                  alt={photo.caption || ""}
                  className="h-20 w-20 rounded object-cover flex-shrink-0 border"
                  loading="lazy"
                />
              ))}
            </div>
            </>
          )}

          {canUploadPhotos && onPhotoUpload && !isAwaitingOrCompleted && (
            <label
              className={cn(
                "flex items-center justify-center gap-2 h-11 rounded-md text-[13px] font-medium transition-opacity cursor-pointer",
                // The job under way is the one to finish; one not started yet gets the quiet version.
                task.status === "in_progress"
                  ? "bg-[var(--rf-green)] text-white hover:opacity-90"
                  : "border border-[var(--rf-hairline)] bg-background text-[var(--rf-ink)] hover:bg-muted/50"
              )}
            >
              {taskUploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {t("worker.completeTaskWithPhoto", "Markera klart + foto")}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleCompletionUpload}
                disabled={taskUploading}
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function UploadButton({
  label,
  uploading,
  onChange,
}: {
  label: string;
  uploading: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="flex items-center justify-center gap-2 h-11 rounded-md border border-[var(--rf-hairline)] bg-[var(--rf-surface)] text-[13px] font-medium text-[var(--rf-fg-muted)] hover:bg-[var(--rf-bg-sunken)] hover:text-[var(--rf-ink)] transition-colors cursor-pointer">
      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
      {label}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onChange}
        disabled={uploading}
      />
    </label>
  );
}
