import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { KonvaTimeline } from "@/components/project/timeline/KonvaTimeline";
import { TasksCalendarView } from "@/components/project/calendar";
import { ProjectChatSection } from "@/components/project/overview/ProjectChatSection";
import { ClientTaskSheet } from "@/components/project/ClientTaskSheet";
import { useOverviewData } from "@/components/project/overview/useOverviewData";
import { useClientViewData } from "@/components/project/customer-view/useClientViewData";
import { HeroSection } from "@/components/project/customer-view/HeroSection";
import { ProgressRibbon } from "@/components/project/customer-view/ProgressRibbon";
import { LatestMessageCard, ProgressCard, ToPayTile } from "@/components/project/customer-view/CustomerCards";
import { SitePhotosGrid } from "@/components/project/customer-view/SitePhotosGrid";
import { WaitingForYou } from "@/components/project/customer-view/WaitingForYou";
import type { OverviewProject } from "@/components/project/overview/types";

interface CustomerViewTabProps {
  projectId: string;
  projectName: string;
  projectStartDate?: string | null;
  projectFinishDate?: string | null;
  currency?: string | null;
  userType?: string | null;
  address?: string | null;
  description?: string | null;
  status?: string | null;
  contractValue?: number | null;
  coverImageUrl?: string | null;
  /** Rendered in Delning for the owner: show what the customer gets, not what the owner may read. */
  preview?: boolean;
  /** Given where the customer can act: shows what waits for their answer or payment, and opens the task of an ÄTA. */
  /** The ways on to the customer's other pages; absent in the preview and where the page is closed to them. */
  onOpenTasks?: () => void;
  onOpenMessages?: () => void;
  onOpenEconomy?: () => void;
}

type ScheduleView = "timeline" | "calendar";

export default function CustomerViewTab({
  projectId,
  projectName,
  projectStartDate,
  projectFinishDate,
  currency,
  userType,
  address,
  description,
  status,
  contractValue,
  coverImageUrl,
  preview = false,
  onOpenTasks,
  onOpenMessages,
  onOpenEconomy,
}: CustomerViewTabProps) {
  const { t } = useTranslation();

  // Schedule view toggle
  const [scheduleView, setScheduleView] = useState<ScheduleView>(() => {
    const saved = localStorage.getItem(`customer-schedule-view-${projectId}`);
    return saved === "calendar" ? "calendar" : "timeline";
  });
  const [scheduleOpen, setScheduleOpen] = useState(false);

  // Task detail sheet
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);

  // Data
  const overviewProject: OverviewProject = {
    id: projectId,
    name: projectName,
    status: status || "active",
    total_budget: null,
    contract_value: contractValue ?? null,
    spent_amount: null,
    start_date: projectStartDate ?? null,
    finish_goal_date: projectFinishDate ?? null,
    currency,
    address,
  };
  const { taskStats, budgetStats, loading: statsLoading } = useOverviewData(overviewProject, false, true);
  const { milestones, activeTasks, recentPhotos } = useClientViewData(projectId);

  const handleViewChange = (view: ScheduleView) => {
    setScheduleView(view);
    setScheduleOpen(true);
    localStorage.setItem(`customer-schedule-view-${projectId}`, view);
  };

  const handleTaskClick = (taskId: string) => {
    setSelectedTaskId(taskId);
    setTaskSheetOpen(true);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <HeroSection
        projectName={projectName}
        address={address}
        description={description}
      />

      {/* What waits for the customer comes before everything that only informs */}
      <WaitingForYou projectId={projectId} currency={currency || "SEK"} preview={preview} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ProgressCard
          taskStats={taskStats}
          loading={statsLoading}
          finishDate={projectFinishDate}
          activeTasks={activeTasks}
          onTaskClick={handleTaskClick}
          onAllTasks={onOpenTasks}
        />
        <LatestMessageCard projectId={projectId} preview={preview} onOpen={onOpenMessages} />
      </div>

      <ToPayTile budgetStats={budgetStats} currency={currency} onOpen={onOpenEconomy} />

      {recentPhotos.length > 0 && <SitePhotosGrid photos={recentPhotos} />}

      {/* The owner's preview: the messages the customer reads on their own page, as they read them. */}
      {preview && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-normal tracking-tight">{t("overview.messagesHeading", "Meddelanden")}</h2>
          <ProjectChatSection projectId={projectId} userType={userType} previewAsClient />
        </section>
      )}

      {/* Detailed timeline (collapsible) */}
      <div className="border rounded-lg">
        <div
          role="button"
          tabIndex={0}
          className="flex items-center gap-3 w-full p-4 hover:bg-muted/50 transition-colors cursor-pointer"
          onClick={() => setScheduleOpen((prev) => !prev)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setScheduleOpen((prev) => !prev); }}
        >
          <Calendar className="h-5 w-5 text-primary shrink-0" />
          <div className="flex-1 text-left min-w-0">
            <h3 className="text-sm font-semibold">
              {t("customerView.detailedTimeline", "Detaljerad tidslinje")}
            </h3>
          </div>
          {/* View toggle */}
          <div
            className="flex rounded-md bg-muted/40 border border-border/60 p-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {(["timeline", "calendar"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => handleViewChange(v)}
                className={cn(
                  "px-2 sm:px-2.5 py-1 rounded text-xs transition-colors",
                  scheduleView === v
                    ? "bg-card shadow-sm font-medium text-foreground border border-border/60"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                )}
              >
                {v === "timeline"
                  ? t("projectDetail.timeline", "Tidslinje")
                  : t("timeline.calendar", "Kalender")}
              </button>
            ))}
          </div>
          {scheduleOpen ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
        </div>
        {scheduleOpen && (
          <div className="border-t">
            {milestones.length > 0 && (
              <div className="p-4">
                <ProgressRibbon
                  percentage={taskStats.percentage}
                  milestones={milestones}
                  startDate={projectStartDate}
                  finishDate={projectFinishDate}
                />
              </div>
            )}
            {scheduleView === "timeline" ? (
              <KonvaTimeline
                projectId={projectId}
                projectName={projectName}
                projectStartDate={projectStartDate}
                projectFinishDate={projectFinishDate}
                currency={currency}
                userType={userType}
                onTaskClick={handleTaskClick}
              />
            ) : (
              <div className="p-4">
                <TasksCalendarView
                  tasks={activeTasks.map((t) => ({
                    ...t,
                    start_date: null,
                    finish_date: null,
                  }))}
                  milestones={milestones}
                  onTaskClick={handleTaskClick}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Task detail sheet */}
      <ClientTaskSheet
        taskId={selectedTaskId}
        projectId={projectId}
        open={taskSheetOpen}
        onOpenChange={setTaskSheetOpen}
      />
    </div>
  );
}
