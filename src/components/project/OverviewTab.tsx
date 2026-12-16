import { HomeBand, type OpenDrawing } from "./overview/HomeBand";
import { Fragment, useRef, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useProjectReminders } from "@/hooks/useProjectReminders";
import { useRenaidaStore } from "@/stores/renaidaStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOverviewData } from "./overview/useOverviewData";
import { PulseTiles } from "./overview/PulseTiles";
import { useUnpaidInvoices } from "./overview/UnpaidInvoices";
import { useAwaitingApproval, useCustomerInvoicesToPay, type ApprovalItem } from "./overview/WaitingForCustomer";
import { WaitingOnYou } from "./overview/WaitingOnYou";
import { waitingEntries } from "./overview/waitingEntries";
import { ImagesTile, MessagesTile, NudgeRow } from "./overview/OverviewTiles";
import { FieldSettledList } from "./overview/FieldSettledList";
import { useHomeBand } from "./overview/useHomeBand";
import { useFieldInbox } from "@/hooks/useFieldInbox";
import { Skeleton } from "@/components/ui/skeleton";
import { usePendingQuoteRequests } from "./overview/pendingQuoteRequests";
// OverviewFeedSection removed — unified into ProjectChatSection
import { ProjectSettingsDialog } from "./overview/ProjectSettingsDialog";
import { QuickReceiptCaptureModal } from "./QuickReceiptCaptureModal";
import { RegisterPaymentDialog } from "./RegisterPaymentDialog";
import { CreateQuoteDialog } from "./CreateQuoteDialog";
import { SendCustomerFormDialog } from "./SendCustomerFormDialog";
import { InvoiceMethodDialog } from "@/components/invoices/InvoiceMethodDialog";
import { SiteReportComposer, SiteReportTile } from "./overview/SiteReport";
import { QuickSendPhoto, QuickSendPhotoTile } from "./overview/QuickSendPhoto";
import { GuestPlanningSection } from "./overview/GuestPlanningSection";
import { ProjectHeader } from "./overview/ProjectHeader";
import { HouseholdRotDialog } from "./overview/HouseholdRotDialog";
import { GUEST_JUST_SAVED_KEY } from "@/services/guestAccount";
import { useTaxDeductionVisible } from "@/hooks/useTaxDeduction";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { CompletedProjectSummary } from "./overview/CompletedProjectSummary";
import { InspirationSection } from "./overview/InspirationSection";
import { normalizeStatus, isQuotePhase } from "@/lib/projectStatus";
import { isTeamV2MaskingEnabled } from "@/lib/featureFlags";
import { supabase } from "@/integrations/supabase/client";
import { updateGuestProject } from "@/services/guestStorageService";
import { useContextualTips } from "@/hooks/useContextualTips";
import type { TipContext } from "@/lib/contextualTips";
import { InviteCustomerPlanningDialog } from "./overview/InviteCustomerPlanningDialog";
import { ProjectCustomerCard } from "./ProjectCustomerCard";
import { QuickActionsRow } from "./overview/QuickActionsRow";
import { layoutOverviewModules, overviewRole } from "./overview/overviewModules";
import type { OverviewProject, OverviewNavigation } from "./overview/types";
import type { FeedComment } from "./feed/types";

const NONE: ApprovalItem[] = [];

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
  onNavigateToMessages?: () => void;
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
  onNavigateToMessages,
  onNavigateToBudget,
  onNavigateToFiles,
  onNavigateToRoom,
  onOpenDrawing,
}: OverviewTabProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showTaxDeduction } = useTaxDeductionVisible(project.country);
  const isHomeowner = userType === "homeowner";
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
  const { data: supplierInvoices = [], isLoading: supplierInvoicesLoading } = useUnpaidInvoices(project.id, !isGuest && purchasesTabEnabled);
  // The homeowner's "väntar på dig" (beslut 27 okt § 5): the builder's invoices to pay come first, then any
  // supplier invoice they read in themselves; changes and quotes to answer are their own tile.
  const { data: customerInvoices = [], isLoading: customerInvoicesLoading } = useCustomerInvoicesToPay(project.id, !isGuest && isHomeowner);
  const { data: awaiting = [], isLoading: approvalsLoading } = useAwaitingApproval(project.id, !isGuest && isHomeowner);
  // The firm's preview of the customer's page reads the same list: the firm never answers its own quote.
  const approvals = isHomeowner ? awaiting : NONE;
  const { data: pendingQuotes = [] } = usePendingQuoteRequests(project.id, !isGuest && isHomeowner && isProjectOwner);
  const canEdit = isProjectOwner || overviewAccess === "edit";
  const fieldReason = isInvitedClient
    ? "The field talks to the builder; the customer gets what the builder forwards."
    : !canEdit
      ? "Only members who may change the project answer the field."
      : null;
  const answersField = !isGuest && fieldReason === null;
  const field = useFieldInbox(project.id, answersField);
  // A purchase answered in the field's card is gone there at once, while the count is from when the page was read:
  // without this the answered one came back as "1 inköp att godkänna".
  const fieldPurchases = field.cards.flatMap((c) => c.parts).filter((p) => p.kind === "purchase").length;
  const counted = useRef({ stats: orderStats, most: 0 });
  if (counted.current.stats !== orderStats) counted.current = { stats: orderStats, most: 0 };
  counted.current.most = Math.max(counted.current.most, fieldPurchases);
  const pendingOrders = purchasesTabEnabled && canEdit ? Math.max(0, orderStats.pendingCount - (counted.current.most - fieldPurchases)) : 0;
  const { data: homeBand } = useHomeBand(project.id, !isGuest && !!onOpenDrawing);
  const hasDrawing = (homeBand?.plan?.rooms.length ?? 0) + (homeBand?.plan?.walls.length ?? 0) > 0;
  const unpaidInvoices = isHomeowner ? [...customerInvoices, ...supplierInvoices] : supplierInvoices;
  // Nothing moves once it is on the page: the card and the drawing beside it wait for each other.
  const waitingIsRead = field.ready && !approvalsLoading && !customerInvoicesLoading && !supplierInvoicesLoading && (overviewLoaded || !overviewLoading);
  const somethingWaits =
    waitingEntries({ cards: field.cards, approvals, invoices: unpaidInvoices, pendingOrders }).length > 0;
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
  const { tips, dismiss } = useContextualTips(tipContext);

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

  const { reminders, dismissReminder } = useProjectReminders(reminderCtx);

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

  // ----- Modules — what exists, of which kind, in which order (Modulregler) -----
  const role = overviewRole({ isHomeowner, isProjectOwner, canEdit });
  const homeLast = isMobile && role === "firmaagare";
  // The firm's drawing stands beside what waits; with nothing waiting, or no drawing yet, the home has the row to itself.
  const homeBeside = somethingWaits && !isMobile && role === "firmaagare" && hasDrawing;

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
        // Everything that needs this person's answer, in one card: the site, the customer's yes, the money.
        id: "waiting",
        kind: "waiting",
        placement: "lead",
        rank: { default: 20 },
        absentReason: somethingWaits ? null : "Nothing waits for this person's answer.",
        render: () => (
          <WaitingOnYou
            projectId={project.id}
            currency={project.currency || "SEK"}
            field={answersField ? field : undefined}
            approvals={approvals}
            invoices={unpaidInvoices}
            pendingOrders={pendingOrders}
            onOpenQuote={(id) => navigate(`/quotes/${id}`)}
            onOpenInvoice={openUnpaidInvoice}
            onOpenOrders={() => onNavigateToPurchases?.()}
          />
        ),
      },
      {
        // The home (BACKLOG photos-kept-as-before-2026-12-15): the drawing and the rooms' Före photos. On the
        // firm's phone it comes after the tiles: on site the numbers and the answers are what you reach for.
        id: "home",
        kind: "status",
        placement: homeLast ? "column" : "lead",
        rank: { default: homeLast ? 10 : 40 },
        absentReason: onOpenDrawing ? null : "The drawing is off for this viewer.",
        render: () => (
          <HomeBand
            projectId={project.id}
            isMobile={isMobile}
            canAdd={isProjectOwner || overviewAccess === "edit"}
            onOpenDrawing={(how) => onOpenDrawing?.(how)}
            compact={homeBeside}
            currency={project.currency || "SEK"}
            quiet={somethingWaits}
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
        renderPanel: () => (
          <div className="space-y-5">
            <SiteReportComposer projectId={project.id} />
            <FieldSettledList items={field.settled} />
          </div>
        ),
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
        id: "pulse",
        kind: "status",
        placement: "tiles",
        rank: { default: 10 },
        absentReason: null,
        render: () => (
          <PulseTiles
            taskStats={taskStats}
            budgetStats={budgetStats}
            timelineStats={timelineStats}
            navigation={navigation}
            currency={project.currency}
            isBuilder={!isHomeowner}
            loading={overviewLoading}
          />
        ),
      },
      {
        id: "messages",
        kind: "status",
        placement: "tiles",
        rank: { default: 20 },
        absentReason: null,
        render: () => <MessagesTile projectId={project.id} onOpen={() => onNavigateToMessages?.()} />,
      },
      {
        id: "images",
        kind: "status",
        placement: "tiles",
        rank: { default: 30 },
        // The home band shows the photos and has "Alla bilder": one way to the same thing.
        absentReason: onOpenDrawing && hasDrawing && !homeBeside ? "The home band shows the photos." : null,
        render: () => <ImagesTile projectId={project.id} open={openTile === "images"} onToggle={() => toggleTile("images")} />,
        renderPanel: () => <InspirationSection projectId={project.id} currency={project.currency || "SEK"} />,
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
        id: "customer",
        kind: "status",
        rank: { default: 20 },
        absentReason: !isHomeowner && isProjectOwner ? null : "The CRM link is the owning builder's.",
        render: () => <ProjectCustomerCard projectId={project.id} />,
      },
      {
        // ONE thing that would help, the first of the reminders and tips: the only place they are shown.
        id: "next-step",
        kind: "status",
        placement: "foot",
        rank: { default: 10 },
        absentReason: !isProjectOwner
          ? "Only the project's owner is pointed to what to do next."
          : reminders.length + tips.length === 0
            ? "Nothing is missing."
            : null,
        render: () => {
          const reminder = reminders[0];
          if (reminder) {
            return (
              <NudgeRow
                text={t(reminder.bodyKey)}
                action={reminder.actionKey ? t(reminder.actionKey) : undefined}
                onAction={reminder.actionTarget ? () => handleTipAction(reminder.actionTarget!) : undefined}
                onDismiss={() => dismissReminder(reminder.id)}
              />
            );
          }
          const tip = tips[0];
          return <NudgeRow text={t(tip.bodyKey)} onDismiss={() => dismiss(tip.id)} />;
        },
      },
    ],
    role
  );

  // ----- All phases: unified dashboard view -----
  return (
    <div className="space-y-6">
      <ProjectHeader project={project} onOpenSettings={(isProjectOwner || overviewAccess === 'edit') ? () => setSettingsOpen(true) : undefined} onStatusChange={isProjectOwner ? handleStatusChange : undefined} />

      {waitingIsRead ? (
        homeBeside ? (
          <>
            {layout.lead.filter((m) => m.id !== "waiting" && m.id !== "home").map((m) => <div key={m.id}>{m.render()}</div>)}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              {layout.lead.filter((m) => m.id === "waiting" || m.id === "home").map((m) => (
                <div key={m.id} className="min-w-0">{m.render()}</div>
              ))}
            </div>
          </>
        ) : (
          layout.lead.map((m) => <div key={m.id}>{m.render()}</div>)
        )
      ) : (
        <Skeleton className="h-[300px] w-full rounded-xl" />
      )}

      {layout.tiles.length > 0 && (() => {
        const panel = layout.tiles.find((m) => m.id === openTile)?.renderPanel?.();
        // On a phone the panel opens right under the row it came from, before
        // the läget tiles; on desktop under the whole grid (the canvas).
        const action = layout.tiles.filter((m) => m.kind !== "status");
        const status = layout.tiles.filter((m) => m.kind === "status");
        const panelBox = panel ? <div className="col-span-full">{panel}</div> : null;
        return (
          <div
            className={cn(
              "grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(165px,1fr))]",
              // A phone with an odd tile left lets it fill its row; an open panel is one child more.
              panel ? "max-md:[&>*:last-child:nth-child(even)]:col-span-2" : "max-md:[&>*:last-child:nth-child(odd)]:col-span-2",
            )}
            data-testid="overview-tiles"
          >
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
      </div>

      {layout.foot.map((m) => <div key={m.id}>{m.render()}</div>)}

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
