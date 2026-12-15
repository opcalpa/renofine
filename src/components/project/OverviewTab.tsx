import { HomeBand, type OpenDrawing } from "./overview/HomeBand";
import { Fragment, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useProjectReminders } from "@/hooks/useProjectReminders";
import { useRenaidaStore } from "@/stores/renaidaStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Settings2, ShoppingCart, FileText, Mail, ChevronDown, ChevronRight, ExternalLink, UserPlus, Bell, Info, X, Play } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { useTranslation } from "react-i18next";
import { useOverviewData } from "./overview/useOverviewData";
import { PulseTiles } from "./overview/PulseTiles";
import { UnpaidInvoicesPanel, UnpaidInvoicesTile, useUnpaidInvoices } from "./overview/UnpaidInvoices";
import { ApprovalsPanel, ApprovalsTile, useAwaitingApproval, useCustomerInvoicesToPay } from "./overview/WaitingForCustomer";
import { usePendingQuoteRequests } from "./overview/pendingQuoteRequests";
import { ProjectDocumentsCard } from "./overview/ProjectDocumentsCard";
// OverviewFeedSection removed — unified into ProjectChatSection
import { ProjectSettingsDialog } from "./overview/ProjectSettingsDialog";
import { QuickReceiptCaptureModal } from "./QuickReceiptCaptureModal";
import { RegisterPaymentDialog } from "./RegisterPaymentDialog";
import { CreateQuoteDialog } from "./CreateQuoteDialog";
import { SendCustomerFormDialog } from "./SendCustomerFormDialog";
import { InvoiceMethodDialog } from "@/components/invoices/InvoiceMethodDialog";
import { useProjectLock } from "@/hooks/useProjectLock";
import { CommentsSection } from "@/components/comments/CommentsSection";
import { ProjectChatSection } from "./overview/ProjectChatSection";
import { FieldInboxSection } from "./overview/FieldInboxSection";
import { SiteReportComposer, SiteReportTile } from "./overview/SiteReport";
import { QuickSendPhoto, QuickSendPhotoTile } from "./overview/QuickSendPhoto";
import { PlanningTaskList } from "./overview/PlanningTaskList";
import { PlanningRoomList } from "./overview/PlanningRoomList";
import { HomeownerPlanningView } from "./overview/HomeownerPlanningView";
import { GuestPlanningSection } from "./overview/GuestPlanningSection";
import { ProjectHeader } from "./overview/ProjectHeader";
import { HouseholdRotDialog } from "./overview/HouseholdRotDialog";
import { GUEST_JUST_SAVED_KEY } from "@/services/guestAccount";
import { useTaxDeductionVisible } from "@/hooks/useTaxDeduction";
import { useIsMobile } from "@/hooks/use-mobile";
import { CompletedProjectSummary } from "./overview/CompletedProjectSummary";
import { ReminderSection } from "./overview/ReminderSection";
import { InspirationSection } from "./overview/InspirationSection";
import { normalizeStatus, isQuotePhase } from "@/lib/projectStatus";
import { isTeamV2MaskingEnabled } from "@/lib/featureFlags";
import { supabase } from "@/integrations/supabase/client";
import { updateGuestProject } from "@/services/guestStorageService";
import { useContextualTips } from "@/hooks/useContextualTips";
import { TipList } from "@/components/ui/TipCard";
import type { TipContext } from "@/lib/contextualTips";
import { InviteCustomerPlanningDialog } from "./overview/InviteCustomerPlanningDialog";
import { ProjectCustomerCard } from "./ProjectCustomerCard";
import { QuickActionsRow } from "./overview/QuickActionsRow";
import { layoutOverviewModules, overviewRole } from "./overview/overviewModules";
import type { OverviewProject, OverviewNavigation } from "./overview/types";
import type { FeedComment } from "./feed/types";

function CollapsibleSection({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button className="flex items-center gap-2 w-full text-left py-2 group">
          <ChevronRight
            className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`}
          />
          {icon}
          <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">
            {title}
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 sm:space-y-6 pt-2">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

interface OverviewTabProps {
  project: OverviewProject;
  userType?: string | null;
  isGuest?: boolean;
  isProjectOwner?: boolean;
  isPlanningContributor?: boolean;
  purchasesAccess?: string;
  overviewAccess?: string;
  /** False when the purchases tab is module-gated off for this role (homeowner) —
      hides shortcuts that would land on "Ingen behörighet". */
  purchasesTabEnabled?: boolean;
  onProjectUpdate?: () => void;
  onNavigateToEntity?: (comment: FeedComment) => void;
  onNavigateToPurchases?: (materialId?: string) => void;
  onNavigateToTasks?: (taskId?: string) => void;
  onNavigateToFeed?: () => void;
  onNavigateToBudget?: () => void;
  onNavigateToFiles?: () => void;
  onNavigateToRoom?: (roomId: string) => void;
  /** Opens the drawing (a room, 3D, or Lägg in); absent when the drawing is off for this viewer. */
  onOpenDrawing?: (how: OpenDrawing) => void;
}

const OverviewTab = ({
  project,
  userType,
  isGuest,
  isProjectOwner = false,
  isPlanningContributor = false,
  purchasesAccess = 'none',
  overviewAccess = 'none',
  purchasesTabEnabled = true,
  onProjectUpdate,
  onNavigateToEntity,
  onNavigateToPurchases,
  onNavigateToTasks,
  onNavigateToFeed,
  onNavigateToBudget,
  onNavigateToFiles,
  onNavigateToRoom,
  onOpenDrawing,
}: OverviewTabProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lockStatus } = useProjectLock(isGuest ? undefined : project.id);
  const { showTaxDeduction } = useTaxDeductionVisible(project.country);
  const isHomeowner = userType === "homeowner";
  const [roomsVersion, setRoomsVersion] = useState(0);
  const isInvitedClient = isHomeowner && !isProjectOwner;
  const projectStatus = normalizeStatus(project.status);
  const isPlanning = projectStatus === "planning" || isQuotePhase(projectStatus);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleStatusChange = useCallback(async (newStatus: string) => {
    const { error } = await supabase.from("projects").update({ status: newStatus }).eq("id", project.id);
    if (error) {
      toast.error(t("common.error"));
      return;
    }
    toast.success(t("projectStatus.statusUpdated", "Status uppdaterad"));
    onProjectUpdate?.();
  }, [project.id, onProjectUpdate, t]);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [quoteDialogOpen, setQuoteDialogOpen] = useState(false);
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [invoiceMethodOpen, setInvoiceMethodOpen] = useState(false);
  const [inviteCustomerOpen, setInviteCustomerOpen] = useState(false);
  const [rotPersonnummer, setRotPersonnummer] = useState<string | null>(null);
  const [hasClient, setHasClient] = useState(false);
  const [householdDialogOpen, setHouseholdDialogOpen] = useState(false);
  const [planningActions, setPlanningActions] = useState<React.ReactNode>(null);

  // Check if household ROT dialog should show (once for homeowners)
  useEffect(() => {
    if (!isHomeowner || !isProjectOwner || isGuest) return;
    // Not in the visit where the guest's wall just saved the project: the saved project and its mail come
    // first, the household question the next time (beslut 4 nov, one next thing).
    let justSaved = false;
    try { justSaved = sessionStorage.getItem(GUEST_JUST_SAVED_KEY) === "1"; } catch { /* storage blocked */ }
    if (justSaved) return;
    const checkHousehold = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_asked_household")
        .eq("user_id", user.id)
        .single();
      if (profile && !(profile as Record<string, unknown>).onboarding_asked_household) {
        setHouseholdDialogOpen(true);
      }
    };
    checkHousehold();
  }, [isHomeowner, isProjectOwner, isGuest]);

  // Fetch personnummer for ROT card
  useEffect(() => {
    if (isGuest) return;
    const fetchRotData = async () => {
      if (isHomeowner) {
        // Homeowner: fetch own personnummer
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) return;
        const { data: ownProfile } = await supabase
          .from("profiles")
          .select("personnummer")
          .eq("user_id", authUser.id)
          .maybeSingle();
        if (ownProfile?.personnummer) {
          setRotPersonnummer(ownProfile.personnummer);
        }
      } else {
        // Builder: fetch client's personnummer
        const { data: shares } = await supabase
          .from("project_shares")
          .select("shared_with_user_id")
          .eq("project_id", project.id)
          .eq("role", "client")
          .limit(1);

        const clientProfileId = shares?.[0]?.shared_with_user_id;
        if (clientProfileId) {
          setHasClient(true);
          const { data: clientProfile } = await supabase
            .from("profiles")
            .select("personnummer")
            .eq("id", clientProfileId)
            .maybeSingle();
          if (clientProfile?.personnummer) {
            setRotPersonnummer(clientProfile.personnummer);
          }
        }
      }
    };
    fetchRotData();
  }, [project.id, isHomeowner, isGuest]);

  const {
    taskStats,
    budgetStats,
    orderStats,
    timelineStats,
    viewerMode,
    loading: overviewLoading,
    loaded: overviewLoaded,
    refetch,
  } = useOverviewData(project, isGuest);

  // L9: economy quick-actions (invoice/quote/purchase/payment) must not
  // show to masked viewers. Flag off → unchanged. Flag on → only "full"
  // (owner/co-owner); hidden while viewerMode resolves (fail safe).
  const economyActionsAllowed = !isTeamV2MaskingEnabled() || viewerMode === "full";

  const navigation: OverviewNavigation = {
    onNavigateToTasks: (taskId?: string) => onNavigateToTasks?.(taskId),
    onNavigateToPurchases: () => onNavigateToPurchases?.(),
    onNavigateToFeed: () => onNavigateToFeed?.(),
    onNavigateToBudget: () => onNavigateToBudget?.(),
    onOpenSettings: () => setSettingsOpen(true),
  };

  const handleProjectUpdate = () => {
    onProjectUpdate?.();
    refetch();
  };

  // The overview's tiles: which one is open, and the unpaid invoices two of them share.
  const [openTile, setOpenTile] = useState<string | null>(null);
  const toggleTile = (id: string) => setOpenTile((cur) => (cur === id ? null : id));
  const isMobile = useIsMobile();
  const { data: supplierInvoices = [] } = useUnpaidInvoices(project.id, !isGuest && purchasesTabEnabled);
  // The homeowner's "väntar på dig" (beslut 27 okt § 5): the builder's invoices to pay come first, then any
  // supplier invoice they read in themselves; changes and quotes to answer are their own tile.
  const { data: customerInvoices = [] } = useCustomerInvoicesToPay(project.id, !isGuest && isHomeowner);
  const { data: approvals = [] } = useAwaitingApproval(project.id, !isGuest && isHomeowner);
  const { data: pendingQuotes = [] } = usePendingQuoteRequests(project.id, !isGuest && isHomeowner && isProjectOwner);
  const unpaidInvoices = isHomeowner ? [...customerInvoices, ...supplierInvoices] : supplierInvoices;
  const openUnpaidInvoice = (id: string) => {
    if (customerInvoices.some((inv) => inv.id === id)) navigate(`/invoices/${id}`);
    else onNavigateToPurchases?.(id);
  };

  // ----- Contextual tips -----
  const tipContext: TipContext = {
    projectStatus: projectStatus || undefined,
    userRole: isHomeowner ? "homeowner" : "contractor",
    contexts: isPlanning ? ["planningPhase"] : [],
    showTaxDeduction,
    taskCount: taskStats?.total ?? 0,
    completionPct: taskStats?.percentage ?? 0,
    hasBudget: (project.contract_value ?? 0) > 0,
    hasDeadline: !!project.finish_goal_date,
    hasTeam: hasClient,
    hasPendingQuoteRequest: pendingQuotes.length > 0,
  };
  const { tips, dismiss, isDismissed } = useContextualTips(tipContext);

  // ----- Project reminders (grundfunktioner) -----
  // A guest project lives in this browser only: no reminders to look up.
  const reminderCtx = useMemo(() => isGuest || !overviewLoaded ? null : ({
    projectId: project.id,
    taskCount: taskStats?.total ?? 0,
    completionPct: taskStats?.percentage ?? 0,
    hasBudget: (project.contract_value ?? 0) > 0,
    budgetPct: budgetStats?.percentage ?? 0,
    hasStartDate: !!project.start_date,
    hasFinishDate: !!project.finish_goal_date,
    hasTeam: hasClient,
    isPlanning,
    isHomeowner,
    propertyDesignation: project.property_designation,
    rotPersonnummer,
    showTaxDeduction,
  }), [isGuest, overviewLoaded, project, taskStats, budgetStats, hasClient, isPlanning, isHomeowner, rotPersonnummer, showTaxDeduction]);

  const { reminders, dismissReminder, dismissAll: dismissAllReminders } = useProjectReminders(reminderCtx);

  // Sync reminders to Renaida store. Project identity is owned by ProjectDetail
  // (survives tab switches — Radix unmounts this tab's content); we only own reminders.
  useEffect(() => {
    useRenaidaStore.getState().setReminders(reminders);
    return () => useRenaidaStore.getState().setReminders([]);
  }, [reminders]);

  const handleTipAction = useCallback((target: string) => {
    switch (target) {
      case "tasks": onNavigateToTasks?.(); break;
      case "budget": onNavigateToBudget?.(); break;
      case "chat": onNavigateToFeed?.(); break;
      case "settings": setSettingsOpen(true); break;
      case "floormap": onNavigateToRoom?.(""); break;
    }
  }, [onNavigateToTasks, onNavigateToBudget, onNavigateToFeed, onNavigateToRoom]);

  // Listen for Renaida navigation and dismiss events
  useEffect(() => {
    const navHandler = (e: Event) => {
      handleTipAction((e as CustomEvent).detail);
    };
    const dismissHandler = (e: Event) => {
      dismissReminder((e as CustomEvent).detail);
    };
    // Renaida applied/undid changes → refetch overview cards (they aren't React Query).
    const dataChangedHandler = () => {
      refetch();
    };
    window.addEventListener("renaida-navigate", navHandler);
    window.addEventListener("renaida-dismiss-reminder", dismissHandler);
    window.addEventListener("renaida-data-changed", dataChangedHandler);
    return () => {
      window.removeEventListener("renaida-navigate", navHandler);
      window.removeEventListener("renaida-dismiss-reminder", dismissHandler);
      window.removeEventListener("renaida-data-changed", dataChangedHandler);
    };
  }, [handleTipAction, dismissReminder, refetch]);

  // Guests get planning tools only; returned after every hook so the hooks run in the same order each render.
  // ----- Guest: show planning tools (localStorage-backed) -----
  if (isGuest) {
    const handleActivateProject = () => {
      updateGuestProject(project.id, { status: "active" });
      handleProjectUpdate();
    };

    return (
      <div className="space-y-4 sm:space-y-6">
        <ProjectHeader project={project} onOpenSettings={() => setSettingsOpen(true)} />
        <GuestPlanningSection
          projectId={project.id}
          projectStatus={project.status}
          onActivate={handleActivateProject}
        />
        <ProjectSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          project={project}
          isGuest={isGuest}
          onProjectUpdate={handleProjectUpdate}
        />
      </div>
    );
  }

  const isRfqProject = !!project.source_rfq_project_id;

  // ----- Scope / Planning section (always available for authenticated users) -----
  const planningSection = (isHomeowner && isProjectOwner) || isPlanningContributor ? (
    <HomeownerPlanningView
      projectId={project.id}
      projectName={project.name}
      projectAddress={project.address}
      currency={project.currency}
      onActivate={isPlanningContributor ? undefined : handleProjectUpdate}
      contributorMode={isPlanningContributor}
      reminders={reminders}
      onDismissReminder={dismissReminder}
      onDismissAllReminders={dismissAllReminders}
      onHeaderActions={setPlanningActions}
    />
  ) : (
    <>
      <PlanningTaskList
        projectId={project.id}
        currency={project.currency}
        isHomeowner={isHomeowner}
        onNavigateToTasks={(taskId) => onNavigateToTasks?.(taskId)}
        onCreateQuote={() => setQuoteDialogOpen(true)}
        onActivateProject={handleProjectUpdate}
        locked={lockStatus.isLocked}
        roomsVersion={roomsVersion}
      />
      <PlanningRoomList
        projectId={project.id}
        locked={lockStatus.isLocked}
        onRoomChange={() => setRoomsVersion((v) => v + 1)}
      />
    </>
  );

  // ----- Modules — what exists, of which kind, in which order (Modulregler) -----
  const canEdit = isProjectOwner || overviewAccess === "edit";
  const role = overviewRole({ isHomeowner, isProjectOwner, canEdit });
  const fieldReason = isInvitedClient
    ? "The field talks to the builder; the customer gets what the builder forwards."
    : !canEdit
      ? "Only members who may change the project answer the field."
      : null;

  const layout = layoutOverviewModules(
    [
      {
        id: "completed-summary",
        kind: "status",
        placement: "lead",
        rank: { default: 0 },
        absentReason: projectStatus === "completed" ? null : "Only a finished project leads with what it cost.",
        render: () => (
          <CompletedProjectSummary
            projectId={project.id}
            currency={project.currency}
            isHomeowner={isHomeowner}
            showTaxDeduction={showTaxDeduction}
          />
        ),
      },
      {
        id: "rfq-banner",
        kind: "waiting",
        placement: "lead",
        rank: { default: 10 },
        absentReason:
          isRfqProject && !isHomeowner && isPlanning
            ? null
            : "Only a builder pricing a homeowner's quote request in planning.",
        render: () => (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{t("rfqBanner.title", "Quote request from homeowner")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("rfqBanner.description", "Review the scope below, add your pricing, then create a quote.")}
                </p>
              </div>
              <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setQuoteDialogOpen(true)}>
                <FileText className="h-3.5 w-3.5" />
                {t("rfqBanner.createQuote", "Create quote")}
              </Button>
            </CardContent>
          </Card>
        ),
      },
      {
        // ONE next thing, the first of the reminders that otherwise only lived behind "Påminnelser"
        // (ux-rond 13 nov: "sidan pekar inte ut något"). Gone when there is none; × dismisses it like in the list.
        id: "next-step",
        kind: "waiting",
        placement: "lead",
        rank: { default: 30 },
        absentReason: isProjectOwner ? null : "Only the project's owner is pointed to what to do next.",
        render: () => {
          const next = reminders[0];
          if (!next) return null;
          return (
            <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3" data-testid="overview-next-step">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t(next.titleKey)}</p>
                <p className="text-xs text-muted-foreground">{t(next.bodyKey)}</p>
              </div>
              {next.actionKey && next.actionTarget && (
                <Button
                  size="sm"
                  onClick={() => window.dispatchEvent(new CustomEvent("renaida-navigate", { detail: next.actionTarget }))}
                >
                  {t(next.actionKey)}
                </Button>
              )}
              <button
                type="button"
                onClick={() => dismissReminder(next.id)}
                className="shrink-0 text-muted-foreground hover:text-foreground"
                aria-label={t("common.dismiss", "Stäng")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        },
      },
      {
        // The home first (BACKLOG photos-kept-as-before-2026-12-15): the drawing and the rooms' Före photos.
        // Läget, so it sits under whatever waits; without a drawing it is where the home begins.
        id: "home",
        kind: "status",
        placement: "lead",
        rank: { default: 40 },
        absentReason: onOpenDrawing ? null : "The drawing is off for this viewer.",
        render: () => (
          <HomeBand
            projectId={project.id}
            isMobile={isMobile}
            canAdd={isProjectOwner || overviewAccess === "edit"}
            onOpenDrawing={(how) => onOpenDrawing?.(how)}
          />
        ),
      },
      {
        // What has stopped somebody on site. Renders nothing when nothing waits.
        id: "field-inbox",
        kind: "waiting",
        placement: "lead",
        rank: { default: 20 },
        absentReason: fieldReason,
        render: () => (
          <FieldInboxSection
            projectId={project.id}
            enabled
            currency={project.currency}
            addressLabel={project.address ?? null}
            onNavigateToPurchases={onNavigateToPurchases}
          />
        ),
      },
      {
        // The owner's own report, in the same place they read everyone else's.
        id: "site-report",
        kind: "input",
        placement: "tiles",
        rank: { default: 10, firmaagare: 10, hemagare: 20 },
        // A homeowner planning her own renovation has no site to report from yet (ux-rond 13 nov:
        // "FRÅN BYGGET Rapportera · Klart · Timmar · Beställ" in a project still being planned).
        absentReason:
          fieldReason ??
          (isHomeowner && isProjectOwner && isPlanning
            ? "A homeowner reports from site once the work has started."
            : null),
        render: () => <SiteReportTile open={openTile === "site-report"} onToggle={() => toggleTile("site-report")} />,
        renderPanel: () => <SiteReportComposer projectId={project.id} />,
      },
      {
        // Kilen c: a photo with an instruction to a worker, from the phone on site.
        id: "quick-send",
        kind: "input",
        placement: "tiles",
        rank: { default: 11, firmaagare: 11, hemagare: 21 },
        absentReason:
          isProjectOwner || isGuest ? null : "Only the project's owner sends work to a worker's link.",
        render: () => <QuickSendPhotoTile open={openTile === "quick-send"} onToggle={() => toggleTile("quick-send")} />,
        renderPanel: () => <QuickSendPhoto projectId={project.id} onSent={refetch} isGuest={!!isGuest} />,
      },
      {
        id: "quick-actions",
        kind: "input",
        rank: { default: 20, hemagare: 10 },
        absentReason:
          !isHomeowner && economyActionsAllowed ? null : "Economy shortcuts are the builder's, unmasked only.",
        render: () => (
          <QuickActionsRow
            isPlanning={isPlanning}
            onInvoice={() => setInvoiceMethodOpen(true)}
            onQuote={() =>
              isPlanning
                ? setQuoteDialogOpen(true)
                : navigate(`/quotes/new?projectId=${project.id}&is_ata=true`)
            }
            onPurchase={() => setReceiptModalOpen(true)}
            onPayment={() => setPaymentDialogOpen(true)}
          />
        ),
      },
      {
        id: "pulse",
        kind: "status",
        placement: "tiles",
        rank: { default: 10 },
        absentReason: null,
        render: () => (
          <PulseTiles
            taskStats={taskStats}
            budgetStats={budgetStats}
            orderStats={orderStats}
            timelineStats={timelineStats}
            navigation={navigation}
            currency={project.currency}
            isBuilder={!isHomeowner}
            loading={overviewLoading}
            showOrders={purchasesTabEnabled}
          />
        ),
      },
      {
        // What the homeowner is asked to say yes to: ÄTA and quotes. Vanishes when nothing waits.
        id: "approvals",
        kind: "waiting",
        placement: "tiles",
        rank: { default: 10 },
        absentReason: isHomeowner ? null : "Only the customer approves changes and quotes.",
        render: () => (
          <ApprovalsTile
            items={approvals}
            currency={project.currency}
            open={openTile === "approvals"}
            onToggle={() => toggleTile("approvals")}
          />
        ),
        renderPanel: () =>
          approvals.length > 0 ? (
            <ApprovalsPanel
              items={approvals}
              currency={project.currency}
              onOpen={(item) =>
                item.kind === "ata" ? onNavigateToTasks?.(item.id) : navigate(`/quotes/${item.id}`)
              }
            />
          ) : null,
      },
      {
        // Unpaid invoices are a decision, not orientation. The tile vanishes when none are due.
        // The firm sees its supplier invoices; the homeowner the builder's invoices (inkl. moms, efter ROT).
        id: "upcoming-payments",
        kind: "waiting",
        placement: "tiles",
        rank: { default: 30, hemagare: 20, kund: 20 },
        absentReason:
          purchasesTabEnabled || isHomeowner ? null : "The purchases tab is off for this role.",
        render: () => (
          <UnpaidInvoicesTile
            invoices={unpaidInvoices}
            currency={project.currency}
            open={openTile === "upcoming-payments"}
            onToggle={() => toggleTile("upcoming-payments")}
            amountNote={isHomeowner ? t("common.inclVat", "inkl. moms") : undefined}
          />
        ),
        renderPanel: () =>
          unpaidInvoices.length > 0 ? (
            <UnpaidInvoicesPanel
              projectId={project.id}
              invoices={unpaidInvoices}
              currency={project.currency}
              amountNote={
                !isHomeowner
                  ? undefined
                  : supplierInvoices.length > 0
                    ? t("common.inclVat", "inkl. moms")
                    : t("upcomingPayments.inclVatAfterRot", "inkl. moms, efter ROT")
              }
              onOpenInvoice={openUnpaidInvoice}
              onViewAll={
                isHomeowner
                  ? onNavigateToBudget && (() => onNavigateToBudget())
                  : onNavigateToPurchases && (() => onNavigateToPurchases())
              }
              viewAllLabel={
                isHomeowner ? t("upcomingPayments.viewAllInBudget", "Alla fakturor i Budget") : undefined
              }
            />
          ) : null,
      },
      {
        id: "customer",
        kind: "status",
        rank: { default: 20 },
        absentReason: !isHomeowner && isProjectOwner ? null : "The CRM link is the owning builder's.",
        render: () => <ProjectCustomerCard projectId={project.id} />,
      },
      {
        id: "messages",
        kind: "input",
        placement: "trail",
        rank: { default: 10 },
        absentReason: null,
        render: () => (
          <>
            <h2 className="font-display text-xl font-normal tracking-tight mb-3">
              {t("overview.messagesHeading", "Meddelanden")}
            </h2>
            <ProjectChatSection
              projectId={project.id}
              userType={userType}
              onNavigateToEntity={onNavigateToEntity}
              onNavigateToFiles={onNavigateToFiles}
            />
          </>
        ),
      },
      {
        id: "images",
        kind: "status",
        placement: "trail",
        rank: { default: 20 },
        absentReason: null,
        render: () => (
          <>
            <h2 className="font-display text-xl font-normal tracking-tight mb-3">
              {t("overview.imagesHeading", "Bilder")}
            </h2>
            <InspirationSection projectId={project.id} currency={project.currency || "SEK"} />
          </>
        ),
      },
    ],
    role
  );

  // ----- All phases: unified dashboard view -----
  return (
    <div className="space-y-6">
      <ProjectHeader project={project} onOpenSettings={(isProjectOwner || overviewAccess === 'edit') ? () => setSettingsOpen(true) : undefined} onStatusChange={isProjectOwner ? handleStatusChange : undefined} actions={isPlanning ? planningActions : undefined} />

      {/* Reminders/tips + settings — page chrome, not a module */}
      <div className="flex items-center gap-2 flex-wrap">
              {/* Reminders + tips popover — compact button */}
              {(reminders.length > 0 || tips.length > 0) && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <Bell className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t("reminders.sectionTitle", "Reminders")}</span>
                      <span className="h-4 min-w-4 px-1 rounded-full bg-blue-500 text-white text-[10px] font-medium flex items-center justify-center">
                        {reminders.length + tips.length}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80 p-3 max-h-[400px] overflow-y-auto">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-medium">{t("reminders.sectionTitle", "Reminders")}</p>
                      {reminders.length > 0 && (
                        <Button variant="ghost" size="sm" className="h-6 text-xs text-muted-foreground" onClick={dismissAllReminders}>
                          {t("reminders.dismissAll", "Clear all")}
                        </Button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {reminders.map((r) => (
                        <div key={r.id} className="flex items-start gap-2 text-sm p-2 rounded-md bg-muted/50">
                          <Info className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-xs">{t(r.titleKey)}</p>
                            <p className="text-xs text-muted-foreground">{t(r.bodyKey)}</p>
                          </div>
                          <button onClick={() => dismissReminder(r.id)} className="text-muted-foreground hover:text-foreground shrink-0">
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {tips.map((tip) => (
                        <div key={tip.id} className="flex items-start gap-2 text-sm p-2 rounded-md bg-blue-50/50 dark:bg-blue-950/20">
                          <Info className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-xs">{t(tip.titleKey)}</p>
                            <p className="text-xs text-muted-foreground">{t(tip.bodyKey)}</p>
                          </div>
                          <button onClick={() => dismiss(tip.id)} className="text-muted-foreground hover:text-foreground shrink-0">
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
              {(isProjectOwner || overviewAccess === 'edit') && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden md:flex"
                onClick={() => setSettingsOpen(true)}
              >
                <Settings2 className="h-5 w-5" />
              </Button>
              )}
      </div>

      {layout.lead.map((m) => <div key={m.id}>{m.render()}</div>)}

      {layout.tiles.length > 0 && (() => {
        const panel = layout.tiles.find((m) => m.id === openTile)?.renderPanel?.();
        // On a phone the panel opens right under the row it came from, before
        // the läget tiles; on desktop under the whole grid (the canvas).
        const action = layout.tiles.filter((m) => m.kind !== "status");
        const status = layout.tiles.filter((m) => m.kind === "status");
        const panelBox = panel ? <div className="col-span-full">{panel}</div> : null;
        return (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
            {action.map((m) => <Fragment key={m.id}>{m.render()}</Fragment>)}
            {isMobile && panelBox}
            {status.map((m) => <Fragment key={m.id}>{m.render()}</Fragment>)}
            {!isMobile && panelBox}
          </div>
        );
      })()}

      {/* DOM order is the mobile order (main → side → trail). On desktop the
          side column spans both rows, so main and trail stack on the left
          without waiting for the side column's height. */}
      <div
        className={
          layout.side.length > 0
            ? "space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] lg:gap-6 lg:space-y-0 xl:grid-cols-[minmax(0,1fr)_380px]"
            : "space-y-6"
        }
      >
        {layout.main.length > 0 && (
          <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
            {layout.main.map((m) => <div key={m.id}>{m.render()}</div>)}
          </div>
        )}
        {layout.side.length > 0 && (
          <div className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            {layout.side.map((m) => <div key={m.id}>{m.render()}</div>)}
          </div>
        )}
        {layout.trail.length > 0 && (
          <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-2 lg:self-start">
            {layout.trail.map((m) => <div key={m.id}>{m.render()}</div>)}
          </div>
        )}
      </div>

      {isHomeowner && isProjectOwner && showTaxDeduction && (
        <HouseholdRotDialog
          projectId={project.id}
          open={householdDialogOpen}
          onOpenChange={setHouseholdDialogOpen}
          onInviteCoOwner={() => onNavigateToEntity?.("teams", "")}
        />
      )}

      {/* Documents card removed from Overview — lives on Budget tab.
         Quick action buttons above replace the create buttons. */}

      {/* Planning reference removed from active phase — data already migrated
         to Tasks, Purchases, and Rooms tabs via quote acceptance. Original
         planning is accessible via the accepted quote in Documents section. */}

      <ProjectSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        project={project}
        onProjectUpdate={handleProjectUpdate}
      />

      <QuickReceiptCaptureModal
        projectId={project.id}
        open={receiptModalOpen}
        onOpenChange={setReceiptModalOpen}
        onSuccess={() => {
          refetch();
          onNavigateToPurchases?.();
        }}
      />

      <CreateQuoteDialog
        projectId={project.id}
        open={quoteDialogOpen}
        onOpenChange={setQuoteDialogOpen}
      />

      <RegisterPaymentDialog
        projectId={project.id}
        currency={project.currency}
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onSuccess={refetch}
      />

      <SendCustomerFormDialog
        projectId={project.id}
        projectName={project.name}
        open={customerFormOpen}
        onOpenChange={setCustomerFormOpen}
        onSuccess={() => refetch()}
      />

      <InvoiceMethodDialog
        projectId={project.id}
        open={invoiceMethodOpen}
        onOpenChange={setInvoiceMethodOpen}
      />

      <InviteCustomerPlanningDialog
        projectId={project.id}
        projectName={project.name}
        open={inviteCustomerOpen}
        onOpenChange={setInviteCustomerOpen}
      />
    </div>
  );
};

export default OverviewTab;
