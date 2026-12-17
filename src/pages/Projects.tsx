import { timeOfDay } from "@/lib/timeOfDay";
import { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import { PendingInvitations } from "@/components/start/PendingInvitations";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGuestMode } from "@/hooks/useGuestMode";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import { useProfileLanguage } from "@/hooks/useProfileLanguage";
import { AppHeader } from "@/components/AppHeader";
import { AppBottomNav } from "@/components/AppBottomNav";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Plus, Users, User, BookOpen, Trash2, Loader2, Sparkles, LayoutGrid, List, Settings2, ShieldCheck, GanttChart, EyeOff, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PortfolioTimeline } from "@/components/project/PortfolioTimeline";
import { TaskEditDialog } from "@/components/project/TaskEditDialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { WelcomeModal, QuickStartChoice } from "@/components/onboarding/WelcomeModal";
import { ColumnToggle } from "@/components/shared/ColumnToggle";
import { GuidedSetupWizard } from "@/components/onboarding/GuidedSetupWizard";
import { takeLandingFiles } from "@/lib/landingFiles";
import { takeGuestIntent } from "@/lib/guestIntent";
import { PageLoadingSkeleton } from "@/components/ui/skeleton-screens";
import { isDemoProject, seedDemoProject, hasDemoProject as userHasDemoProject } from "@/services/demoProjectService";
import { normalizeStatus, STATUS_META } from "@/lib/projectStatus";
import { formatCurrency } from "@/lib/currency";
import { LeadsPipelineSection } from "@/components/pipeline";
import { FinancialAnalysisSection } from "@/components/project/FinancialAnalysisSection";
import { AIProjectImportModal } from "@/components/project/AIProjectImportModal";
import { FolderDropZone } from "@/components/project/FolderDropZone";
import { DropRouterDialog, type DropRoute } from "@/components/project/DropRouterDialog";
import { PropertyFolderDropDialog } from "@/components/property/PropertyFolderDropDialog";
import type { DroppedFile } from "@/lib/dropTree";
import { stashDroppedFolder } from "@/services/agent/droppedFolderHandoff";
import { HomeownerYearlyAnalysis } from "@/components/project/HomeownerYearlyAnalysis";
import { DashboardStrip } from "@/components/project/DashboardStrip";
import { ProjectGridCard } from "@/components/project/ProjectGridCard";
import { AddressListSection } from "@/components/property/AddressListSection";
import { GuestBanner, GuestMigrationDialog } from "@/components/guest";
import { hasGuestProjectsToMigrate } from "@/services/guestMigrationService";
import { isGuestMigrationSnoozed } from "@/services/guestStorageService";
import { CreateIntakeDialog } from "@/components/intake/CreateIntakeDialog";
import {
  getGuestProjects,
  deleteGuestProject,
} from "@/services/guestStorageService";

import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { consumeAutoEntry, getLastProjectId } from "@/lib/autoEntry";
// On permanent chunk-load failure (stale build), clear the A/B sticky flag so
// the user isn't trapped in a broken redesigned dashboard after page reload.
const DashboardRedesign = lazyWithRetry(
  () => import("@/components/dashboard/DashboardRedesign"),
  () => localStorage.removeItem("rf_dashboard_v2"),
);
import { CreateProjectDialog } from "@/components/project/CreateProjectDialog";
import { RenaidaProjectDialog } from "@/components/project/RenaidaProjectDialog";
import { PlanningWizard } from "@/components/project/overview/planning-wizard/PlanningWizard";
import { useProjectsData } from "@/hooks/useProjectsData";
const ContractorStart = lazyWithRetry(() => import("@/pages/contractor/ContractorStart"));
const OwnerStart = lazyWithRetry(() => import("@/pages/owner/OwnerStart"));
import { ResourcePlanningView } from "@/components/project/ResourcePlanningView";
import { useEnabledModules } from "@/hooks/useEnabledModules";
import { useTaxDeductionVisible } from "@/hooks/useTaxDeduction";
import { useMarket } from "@/hooks/useMarket";
import { appLocale } from '@/lib/appLocale';

interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  created_at: string;
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  project_type?: string | null;
  owner_id?: string | null;
  cover_image_url?: string | null;
}

const Projects = () => {
  const { user, signOut } = useAuthSession();
  const { isGuest, refreshStorageUsage } = useGuestMode();
  useProfileLanguage();
  const { t, i18n } = useTranslation();
  const [market] = useMarket();
  const {
    profile, projects, sharedProjectIds, ownerNames, projectFinancials,
    loading, authLoading, needsWelcomeModal, refetch,
  } = useProjectsData();
  const [showAdminProjects, setShowAdminProjects] = useState(false);

  const [guestRole, setGuestRole] = useState<string | null>(() =>
    isGuest ? localStorage.getItem("guest_user_type") : null
  );

  const handleGuestRoleChange = useCallback((role: string) => {
    localStorage.setItem("guest_user_type", role);
    setGuestRole(role);
  }, []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);

  // Sync welcome modal trigger from data hook
  useEffect(() => {
    if (needsWelcomeModal) setShowWelcomeModal(true);
  }, [needsWelcomeModal]);

  // Safety net: a signed-in user with guest projects left in localStorage
  // (e.g. signed up via email link or OAuth, where the Auth-page migration
  // never ran) gets offered migration here instead of losing their work.
  const [renaidaOpen, setRenaidaOpen] = useState(false);
  const [showGuestMigration, setShowGuestMigration] = useState(false);
  useEffect(() => {
    // Not over the new-project card: a guest who gives an e-mail there becomes a user mid-card.
    if (!authLoading && !isGuest && profile?.id && !showWelcomeModal && !renaidaOpen && hasGuestProjectsToMigrate() && !isGuestMigrationSnoozed()) {
      setShowGuestMigration(true);
    }
  }, [authLoading, isGuest, profile?.id, showWelcomeModal, renaidaOpen]);
  const [showGuidedSetup, setShowGuidedSetup] = useState(false);
  /** Set when the visitor typed/tapped what they want on the landing page. */
  const [guestIntent, setGuestIntent] = useState<string | null>(null);
  /** The wizard reached its plan — the dialog is no longer asking questions. */
  const [wizardShowingPlan, setWizardShowingPlan] = useState(false);
  const [planWizardOpen, setPlanWizardOpen] = useState(false);
  const [showAIImport, setShowAIImport] = useState(false);
  // Skiva 1: a folder dropped on this page → route it (new / existing project).
  const [droppedFiles, setDroppedFiles] = useState<DroppedFile[]>([]);
  const [dropRouterOpen, setDropRouterOpen] = useState(false);
  /** The third door (P4): a folder routed to a home rather than a project. */
  const [propertyDrop, setPropertyDrop] = useState<{
    propertyId: string;
    propertyName: string;
    files: File[];
  } | null>(null);
  const [renaidaFiles, setRenaidaFiles] = useState<File[] | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteCounts, setDeleteCounts] = useState<{
    quotes: number;
    invoices: number;
    teamMembers: number;
    hasNonDraftInvoices: boolean;
  } | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [expandedDescriptions, setExpandedDescriptions] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [viewMode, setViewMode] = useState<"grid" | "list" | "resource" | "timeline">(() => {
    const saved = localStorage.getItem("projects_view_mode");
    if (saved === "grid") return "grid";
    if (saved === "timeline") return "timeline";
    if (saved === "resource") return "resource"; // will be clamped to "list" for homeowners below
    return "list";
  });
  const [editorialDashboard, setEditorialDashboard] = useState(() =>
    localStorage.getItem("rf_dashboard_v2") === "true"
  );
  const [hideDemo, setHideDemo] = useState(() =>
    localStorage.getItem("rf_hide_demo") === "true"
  );
  // Task drawer from timeline
  const [drawerTask, setDrawerTask] = useState<{ projectId: string; taskId: string } | null>(null);
  const ALL_LIST_COLS = ["status", "tasks", "budget", "progress", "date", "description", "owner", "address"] as const;
  const DEFAULT_HIDDEN_COLS: ListColKey[] = ["description", "owner", "address"];
  type ListColKey = typeof ALL_LIST_COLS[number];
  const [listColumnOrder, setListColumnOrder] = useState<ListColKey[]>(() => {
    try {
      const saved = localStorage.getItem("projects_list_cols_v2");
      if (saved) {
        const parsed = JSON.parse(saved) as { order: string[]; hidden: string[] };
        const order = (parsed.order || []).filter((k: string) => ALL_LIST_COLS.includes(k as ListColKey)) as ListColKey[];
        // Append any new keys not in saved order
        ALL_LIST_COLS.forEach((k) => { if (!order.includes(k)) order.push(k); });
        return order;
      }
    } catch { /* ignore */ }
    return [...ALL_LIST_COLS];
  });
  const [hiddenListCols, setHiddenListCols] = useState<Set<ListColKey>>(() => {
    try {
      const saved = localStorage.getItem("projects_list_cols_v2");
      if (saved) {
        const parsed = JSON.parse(saved) as { order: string[]; hidden: string[] };
        return new Set((parsed.hidden || []).filter((k: string) => ALL_LIST_COLS.includes(k as ListColKey)) as ListColKey[]);
      }
    } catch { /* ignore */ }
    return new Set<ListColKey>(DEFAULT_HIDDEN_COLS);
  });
  const [draggedCol, setDraggedCol] = useState<ListColKey | null>(null);

  const saveListColPrefs = (order: ListColKey[], hidden: Set<ListColKey>) => {
    localStorage.setItem("projects_list_cols_v2", JSON.stringify({ order, hidden: [...hidden] }));
  };

  const visibleListCols = listColumnOrder.filter((k) => !hiddenListCols.has(k));

  const colLabels: Record<ListColKey, string> = useMemo(() => ({
    address: t("projects.address"),
    description: t("projects.colDescription", "Beskrivning"),
    budget: t("projects.totalBudget"),
    tasks: t("projects.colTasks", "Arbeten"),
    progress: t("projects.colProgress", "Framsteg"),
    status: t("projects.colStatus", "Status"),
    date: t("projects.colDate", "Skapad"),
    owner: t("projects.colOwner", "Ägare"),
  }), [t]);

  const isAdmin = !!(profile as Record<string, unknown> | null)?.is_system_admin;
  const profileId = (profile as Record<string, unknown> | null)?.id as string | undefined;

  const visibleProjects = useMemo(() => {
    if (!isAdmin || showAdminProjects) return projects;
    // Filter to only own + shared projects
    return projects.filter(
      (p) => p.owner_id === profileId || sharedProjectIds.has(p.id)
    );
  }, [projects, isAdmin, showAdminProjects, profileId, sharedProjectIds]);

  const hasDemoProject = visibleProjects.some((p) => isDemoProject(p.project_type));

  // Projects actually shown in the list (respects hideDemo toggle)
  const displayProjects = useMemo(
    () => hideDemo ? visibleProjects.filter((p) => !isDemoProject(p.project_type)) : visibleProjects,
    [visibleProjects, hideDemo]
  );

  const filteredProjects = useMemo(() => {
    if (statusFilter === "all") return displayProjects;
    if (statusFilter === "active") return displayProjects.filter((p) => p.status !== "completed" && p.status !== "archived");
    return displayProjects.filter((p) => p.status === "completed");
  }, [displayProjects, statusFilter]);

  // How many live projects share each address. Derived from the list we
  // already hold, so the card hint costs no extra query.
  const addressCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of visibleProjects) {
      if (!p.property_id || isDemoProject(p.project_type)) continue;
      counts.set(p.property_id, (counts.get(p.property_id) ?? 0) + 1);
    }
    return counts;
  }, [visibleProjects]);

  // Exclude demo projects from financial/tax aggregations
  const nonDemoProjects = useMemo(
    () => visibleProjects.filter((p) => !isDemoProject(p.project_type)),
    [visibleProjects]
  );

  const [createIntakeOpen, setCreateIntakeOpen] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Auto-entry (Carl 2026-07-07): a fresh app load that lands here continues
  // into the last visited (else newest) real project. Explicit navigation back
  // to Start stays put — consumeAutoEntry is true only once, on initial load.
  useEffect(() => {
    if (authLoading || loading) return;
    if (!consumeAutoEntry()) return;
    if (isGuest || !profileId || nonDemoProjects.length === 0) return;
    const remembered = getLastProjectId();
    const target = nonDemoProjects.find((p) => p.id === remembered) ?? nonDemoProjects[0];
    navigate(`/projects/${target.id}`, { replace: true });
  }, [authLoading, loading, isGuest, profileId, nonDemoProjects, navigate]);

  // Data fetching handled by useProjectsData hook

  // Show welcome toast after email confirmation, or auth error toast
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace("#", "?"));

    if (params.get("confirmed") === "true") {
      toast({
        title: "✅ Email verified — welcome to Renofine!",
        description: "Your account is ready. Let's get started!",
      });
      window.history.replaceState({}, "", "/start");
    }

    // Handle OAuth errors (e.g. Google sign-in failure)
    const error = params.get("error") || hashParams.get("error");
    const errorDesc = params.get("error_description") || hashParams.get("error_description");
    if (error) {
      toast({
        title: t("auth.loginFailed", "Sign in failed"),
        description: errorDesc
          ? decodeURIComponent(errorDesc)
          : t("auth.tryAgain", "Please try again or use email sign in."),
        variant: "destructive",
      });
      window.history.replaceState({}, "", "/start");
    }
  }, []);

  // The phone's "Lägg in planritningen" on the landing page: the plan she picked opens the card (ux-rond 13 nov).
  useEffect(() => {
    const files = takeLandingFiles();
    if (!files) return;
    setRenaidaFiles(files);
    setRenaidaOpen(true);
  }, []);

  // The landing page's "Vad ska du renovera?" hands the answer over here. Read
  // once (takeGuestIntent clears as it reads): the Nytt projekt card opens with
  // the words in Vad, the way in every other button takes (onboarding betyg 1 nov).
  useEffect(() => {
    const intent = takeGuestIntent();
    if (!intent) return;
    setGuestIntent(intent.description);
    setRenaidaOpen(true);
  }, []);

  // Hidden A/B access to the legacy creation wizards (removed from the main UI
  // in favour of Renaida). Reachable only via ?setup=guided / ?setup=planning
  // so a future A/B test can route a cohort to the old flow. Code is retained.
  useEffect(() => {
    const setup = new URLSearchParams(window.location.search).get("setup");
    if (setup === "guided") setShowGuidedSetup(true);
    else if (setup === "planning") setPlanWizardOpen(true);
  }, []);


  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const handleWelcomeComplete = async (userType: "homeowner" | "contractor", quickStart?: QuickStartChoice) => {
    setShowWelcomeModal(false);

    if (isGuest) {
      // Guest mode: refresh guest projects
      refetch();
    } else {
      await refetch();
    }

    // Handle quick start choice: the Nytt projekt card, the one way in (onboarding betyg 1 nov).
    if (quickStart === "new") {
      setRenaidaOpen(true);
    } else if (quickStart === "guided") {
      // Open the guided setup wizard
      setShowGuidedSetup(true);
    } else if (quickStart === "blank") {
      // Open the create project dialog
      setDialogOpen(true);
    } else if (quickStart === "import") {
      // Open AI project import modal directly
      setShowAIImport(true);
    } else if (quickStart === "explore" && !isGuest && profileId) {
      // Actually seed the per-user demo (was dead code: the only seeding call
      // site lived in the unrouted OwnerStart, so this choice used to show a
      // toast about a demo that never existed) — then take the user into it.
      const demoId = (await userHasDemoProject(profileId))
        ? null
        : await seedDemoProject(profileId, i18n.language);
      await refetch();
      if (demoId) {
        navigate(`/projects/${demoId}`);
      } else {
        toast({
          title: t("demoProject.badge"),
          description: t("demoProject.description"),
        });
      }
    }
  };

  // Fetch entity counts when delete target is set
  useEffect(() => {
    if (!deleteTarget || isGuest) {
      setDeleteCounts(null);
      return;
    }
    setLoadingCounts(true);
    setDeleteCounts(null);

    Promise.all([
      supabase.from("quotes").select("id", { count: "exact", head: true }).eq("project_id", deleteTarget.id),
      supabase.from("invoices").select("id, status").eq("project_id", deleteTarget.id),
      supabase.from("project_shares").select("id", { count: "exact", head: true }).eq("project_id", deleteTarget.id).is("plan_link_id", null),
    ]).then(([quotesRes, invoicesRes, sharesRes]) => {
      const invoices = invoicesRes.data || [];
      const hasNonDraft = invoices.some((inv) => inv.status !== "draft");
      setDeleteCounts({
        quotes: quotesRes.count ?? 0,
        invoices: invoices.length,
        teamMembers: sharesRes.count ?? 0,
        hasNonDraftInvoices: hasNonDraft,
      });
      setLoadingCounts(false);
    });
  }, [deleteTarget, isGuest]);

  const handleDeleteProject = async () => {
    if (!deleteTarget) return;
    // Block deletion if non-draft invoices exist
    if (deleteCounts?.hasNonDraftInvoices) return;
    setDeleting(true);
    try {
      // Guest mode: delete from localStorage
      if (isGuest) {
        const success = deleteGuestProject(deleteTarget.id);
        if (!success) throw new Error("Failed to delete project");

        toast({
          title: t("projects.deleteSuccess"),
          description: t("projects.deleteSuccessDescription", { name: deleteTarget.name }),
        });
        setDeleteTarget(null);
        refetch();
        return;
      }

      // Authenticated mode: soft delete (set deleted_at)
      const { error } = await supabase
        .from("projects")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", deleteTarget.id);

      if (error) throw error;

      toast({
        title: t("projects.deleteSuccess"),
        description: t("projects.deleteSuccessDescription", { name: deleteTarget.name }),
      });
      setDeleteTarget(null);
      refetch();
    } catch (error: unknown) {
      toast({
        title: t("common.error"),
        description: (error as Error).message,
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const isContractor = (profile?.onboarding_user_type as string) === "contractor";
  const { isSectionEnabled } = useEnabledModules(isContractor ? "small" : "homeowner", market);
  const { showTaxDeduction } = useTaxDeductionVisible();

  // Homeowners should never see resource planning — clamp to list
  const effectiveViewMode = (!isContractor && viewMode === "resource") || (viewMode === "resource" && !isSectionEnabled("resource_planning")) ? "list" : viewMode;

  const handleFolderDropped = useCallback((files: DroppedFile[]) => {
    setDroppedFiles(files);
    setDropRouterOpen(true);
    analytics.capture(AnalyticsEvents.FOLDER_DROP_STARTED, { surface: 'projects', file_count: files.length });
  }, []);

  const handleDropRoute = useCallback((route: DropRoute) => {
    analytics.capture(AnalyticsEvents.FOLDER_DROP_ROUTED, { surface: 'projects', choice: route.kind });
    if (route.kind === 'new') {
      setRenaidaFiles(droppedFiles.map((d) => d.file));
      setRenaidaOpen(true);
      return;
    }
    if (route.kind === 'property') {
      // The home's papers never enter a project: no navigation, no draft, no
      // ingest engine. Read → propose → save on the address itself.
      setPropertyDrop({
        propertyId: route.propertyId,
        propertyName: route.propertyName,
        files: droppedFiles.map((d) => d.file),
      });
      return;
    }
    // Existing project: the files ride an in-memory stash across the navigation.
    stashDroppedFolder(route.projectId, droppedFiles);
    navigate(`/projects/${route.projectId}?ingest=folder`);
  }, [droppedFiles, navigate]);

  // Show loading while auth or data is loading
  if (authLoading || loading) {
    return <PageLoadingSkeleton />;
  }

  // Dispatch: contractors with 0 projects get setup start page.
  // Homeowners share this same body — gated sections (LeadsPipeline,
  // FinancialAnalysis, ResourcePlanning) already check isContractor/module
  // visibility, and HomeownerYearlyAnalysis renders for them below.
  // Same suppression as the homeowner branch below: the quick-start dialogs
  // render inside THIS page, so returning early while one is open unmounts it
  // and the contractor's choice is swallowed — they land back on the checklist
  // wondering what happened.
  if (
    !isGuest && isContractor && profile && nonDemoProjects.length === 0 &&
    !showWelcomeModal && !showGuidedSetup && !dialogOpen && !showAIImport &&
    !createIntakeOpen && !showGuestMigration && !renaidaOpen
  ) {
    return (
      <Suspense fallback={<PageLoadingSkeleton />}>
        <ContractorStart />
      </Suspense>
    );
  }

  // Homeowners with no real projects get their start page (mirrors ContractorStart).
  // Suppressed while any onboarding dialog is open — the welcome modal's quick-start
  // choices (wizard/blank/import) render inside this page's dialogs.
  const isHomeowner = (profile?.onboarding_user_type as string) === "homeowner";
  if (
    !isGuest && isHomeowner && profile && nonDemoProjects.length === 0 &&
    !showWelcomeModal && !showGuidedSetup && !dialogOpen && !showAIImport &&
    !createIntakeOpen && !showGuestMigration && !renaidaOpen
  ) {
    return (
      <Suspense fallback={<PageLoadingSkeleton />}>
        <OwnerStart />
      </Suspense>
    );
  }

  return (
    <FolderDropZone onDropped={handleFolderDropped}>
    <div className="min-h-screen bg-background">
      <AppHeader
        userName={isGuest ? t('guest.guestUser', 'Guest') : profile?.name}
        userEmail={isGuest ? t('guest.localMode', 'Local mode') : (profile?.email || user?.email)}
        avatarUrl={isGuest ? undefined : profile?.avatar_url}
        onSignOut={isGuest ? undefined : handleSignOut}
        isGuest={isGuest}
        guestUserType={isGuest ? guestRole : null}
        onGuestRoleChange={isGuest ? handleGuestRoleChange : undefined}
      />

      {/* Guest mode banner - sticky below header */}
      {isGuest && <GuestBanner compact />}

      {/* A/B: Editorial dashboard */}
      {editorialDashboard && !isGuest && user?.id && (
        <Suspense fallback={<div className="container py-8 text-center text-muted-foreground">Laddar ny design...</div>}>
          <DashboardRedesign
            userId={user.id}
            userName={profile?.name as string | undefined}
            onNewProject={() => setRenaidaOpen(true)}
            onToggleBack={() => {
              setEditorialDashboard(false);
              localStorage.setItem("rf_dashboard_v2", "false");
            }}
          />
        </Suspense>
      )}

      <main className={`container py-4 sm:py-8 ${editorialDashboard && !isGuest ? "hidden" : ""}`}>

        {/* Personal greeting */}
        {!isGuest && profile?.name && (
          <section className="mb-8 pb-6 border-b border-border">
            <p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground mb-3">
              {t("dashboard.myStart", "My start")} · {new Date().toLocaleDateString(i18n.language === "sv" ? "sv-SE" : i18n.language, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-normal tracking-tight leading-[1.05] mb-2.5">
              {(() => {
                const key = timeOfDay();
                const firstName = (profile.name as string | null)?.split(" ")[0];
                return firstName ? `${t(`dashboard.greeting.${key}`)}, ${firstName}.` : `${t(`dashboard.greeting.${key}`)}.`;
              })()}
            </h1>
            {/* Task count was a hardcoded literal 0 — dropped rather than fake it. */}
            <p className="text-[15px] text-muted-foreground leading-relaxed">
              {t("dashboard.summaryPrefix", "You have")}{" "}
              <strong className="text-foreground">{nonDemoProjects.length} {t("dashboard.summaryProjects", "active projects")}</strong>.
            </p>
          </section>
        )}

        {!isGuest && <PendingInvitations />}

        {/* Pipeline Section - Leads & Quotes (hidden in guest mode, for homeowners, or when quotes module disabled) */}
        {!isGuest && isSectionEnabled("pipeline") && (
          <section id="pipeline">
            <LeadsPipelineSection
              onRefetch={refetch}
              userType={profile?.onboarding_user_type as string | null}
              onQuickQuote={() => setRenaidaOpen(true)}
            />
          </section>
        )}

        <section id="projekt" className="scroll-mt-20">
        <div className="mb-4">
          <h2 className="text-2xl font-display font-normal tracking-tight">{t('projects.title')}</h2>
        </div>

        {/* Dashboard strip — reminders, right below header (excludes demo project) */}
        {nonDemoProjects.length > 0 && (
          <DashboardStrip
            projectIds={nonDemoProjects.map((p) => p.id)}
            currency={nonDemoProjects[0]?.currency || "SEK"}
          />
        )}

        {/* View controls + new project — directly above the project list */}
        <div className="flex items-center gap-2 flex-wrap mb-4">
              {/* Status filter tabs */}
              {displayProjects.length > 0 && (
                <div className="flex items-center border rounded-md mr-auto">
                  {([
                    { key: "all" as const, label: t("projects.filterAll", "Alla") },
                    { key: "active" as const, label: t("projects.filterActive", "Pågående") },
                    { key: "completed" as const, label: t("projects.filterCompleted", "Avslutade") },
                  ]).map((f, i, arr) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setStatusFilter(f.key)}
                      className={`px-2.5 py-1.5 text-xs font-medium transition-colors ${i === 0 ? "rounded-l-md" : ""} ${i === arr.length - 1 ? "rounded-r-md" : ""} ${statusFilter === f.key ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
              {displayProjects.length > 0 && !editorialDashboard && (
                <div className="flex items-center border rounded-md">
                  <button
                    type="button"
                    onClick={() => { setViewMode("grid"); localStorage.setItem("projects_view_mode", "grid"); }}
                    className={`p-1.5 rounded-l-md transition-colors ${effectiveViewMode === "grid" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    title={t("projects.gridView", "Card view")}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setViewMode("list"); localStorage.setItem("projects_view_mode", "list"); }}
                    className={`p-1.5 transition-colors ${effectiveViewMode === "list" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    title={t("projects.listView", "List view")}
                  >
                    <List className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setViewMode("timeline"); localStorage.setItem("projects_view_mode", "timeline"); }}
                    className={`p-1.5 transition-colors ${!isContractor || !isSectionEnabled("resource_planning") ? "rounded-r-md" : ""} ${effectiveViewMode === "timeline" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    title={t("projects.timelineView", "Timeline")}
                  >
                    <GanttChart className="h-4 w-4" />
                  </button>
                  {isContractor && isSectionEnabled("resource_planning") && (
                    <button
                      type="button"
                      onClick={() => { setViewMode("resource"); localStorage.setItem("projects_view_mode", "resource"); }}
                      className={`p-1.5 rounded-r-md transition-colors ${viewMode === "resource" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                      title={t("resourcePlanning.title", "Resource planning")}
                    >
                      <Users className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !editorialDashboard;
                    setEditorialDashboard(next);
                    localStorage.setItem("rf_dashboard_v2", String(next));
                  }}
                  className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    editorialDashboard
                      ? "bg-emerald-100 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                  title="Testa ny dashboard (A/B)"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ny design</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAdminProjects((v) => !v)}
                  className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    showAdminProjects
                      ? "bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                  title={t("projects.adminToggle", "Show all projects (admin)")}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{showAdminProjects ? t("projects.adminOn", "Admin") : t("projects.adminOff", "Admin")}</span>
                </button>
              )}
              {hasDemoProject && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !hideDemo;
                    setHideDemo(next);
                    localStorage.setItem("rf_hide_demo", String(next));
                  }}
                  className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                    hideDemo
                      ? "bg-muted border-border text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                  title={t("projects.hideDemo", "Hide demo project")}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Demo</span>
                </button>
              )}
              {effectiveViewMode === "list" && (
                <ColumnToggle
                  columns={listColumnOrder}
                  labels={colLabels}
                  visible={new Set(listColumnOrder.filter(k => !hiddenListCols.has(k)))}
                  onChange={(vis) => {
                    const hidden = new Set(listColumnOrder.filter(k => !vis.has(k)));
                    setHiddenListCols(hidden);
                    saveListColPrefs(listColumnOrder, hidden);
                  }}
                  trigger={
                    <Button variant="ghost" size="icon" className="h-7 w-7" title={t("declaration.columns", "Kolumner")}>
                      <Settings2 className="h-3.5 w-3.5" />
                    </Button>
                  }
                />
              )}
              {/* Renaida-led creation is the single visible path. The legacy
                  wizards (GuidedSetupWizard / PlanningWizard) are kept in code
                  but hidden — reachable only via ?setup=guided / ?setup=planning
                  for a future A/B test against external users. */}
              <Button onClick={() => setRenaidaOpen(true)}>
                <Sparkles className="mr-2 h-4 w-4" />
                {t('projects.newProject', 'Nytt projekt')}
              </Button>
              <RenaidaProjectDialog
                open={renaidaOpen}
                onOpenChange={(o) => { setRenaidaOpen(o); if (!o) setRenaidaFiles(undefined); }}
                userType={
                  (isGuest ? guestRole : profile?.onboarding_user_type) === 'contractor'
                    ? 'contractor'
                    : 'homeowner'
                }
                isGuest={isGuest}
                initialDroppedFiles={renaidaFiles}
                initialWhat={guestIntent ?? undefined}
              />
              <CreateProjectDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                isGuest={isGuest}
                isContractor={isContractor}
                refreshStorageUsage={refreshStorageUsage}
                onOpenAIImport={() => setShowAIImport(true)}
                onOpenIntake={() => setCreateIntakeOpen(true)}
              />
          </div>

        {displayProjects.length === 0 && !showAdminProjects ? (
          // Tom-vy, not a second primary (onboarding betyg 1 nov): "Nytt projekt" above is the one way in.
          <div className="mx-auto max-w-md space-y-4 py-16 text-center" data-testid="projects-empty">
            <p className="text-lg text-foreground">{t('onboarding.emptyTitle', 'Här är tomt än.')}</p>
            <p className="text-sm text-muted-foreground">
              {t('onboarding.emptyLine', 'Beskriv jobbet eller släpp en mapp med offerter och ritningar, så gör Renaida ett projekt av det.')}
            </p>
            <Button variant="outline" onClick={() => setRenaidaOpen(true)} data-testid="projects-empty-new">
              <Plus className="mr-2 h-4 w-4" />
              {t('projects.newProject', 'Nytt projekt')}
            </Button>
          </div>
        ) : effectiveViewMode === "timeline" ? (
          /* ---- Timeline view ---- */
          <div className="rounded-lg border bg-card overflow-hidden">
            <PortfolioTimeline
              projectIds={filteredProjects.map((p) => p.id)}
              onProjectClick={(id) => navigate(`/projects/${id}`)}
              onTaskClick={(projectId, taskId) => setDrawerTask({ projectId, taskId })}
            />
          </div>
        ) : effectiveViewMode === "resource" ? (
          /* ---- Resource planning view ---- */
          <ResourcePlanningView projectIds={filteredProjects.map(p => p.id)} />
        ) : effectiveViewMode === "list" ? (
          /* ---- List view ---- */
          (() => {
            const colAlign: Partial<Record<ListColKey, "right">> = { budget: "right", tasks: "right" };

            const renderListCell = (col: ListColKey, project: Project) => {
              const fin = projectFinancials[project.id];
              const projectStatus = normalizeStatus(project.status);
              const statusMeta = STATUS_META[projectStatus];
              switch (col) {
                case "address":
                  return <span className="truncate block max-w-[180px]">{[project.address, project.city].filter(Boolean).join(", ") || "—"}</span>;
                case "description":
                  return (
                    <span className="truncate block max-w-[200px] text-muted-foreground">
                      {project.description ? (project.description.length > 60 ? project.description.slice(0, 60).trim() + "..." : project.description) : "—"}
                    </span>
                  );
                case "tasks":
                  return fin ? (
                    <span className="tabular-nums text-sm">
                      <span className="font-medium">{fin.tasksDone}</span>
                      <span className="text-muted-foreground"> / {fin.tasksTotal}</span>
                    </span>
                  ) : <span className="text-muted-foreground">—</span>;
                case "budget":
                  if (!fin || fin.budget === 0) return <span className="text-muted-foreground">—</span>;
                  return (
                    <span className="tabular-nums text-sm">
                      <span className="font-medium">{fin.spentAmount > 0 ? formatCurrency(fin.spentAmount) : "0"}</span>
                      <span className="text-muted-foreground"> / {formatCurrency(fin.budget)}</span>
                    </span>
                  );
                case "progress": {
                  const progress = fin && fin.tasksTotal > 0 ? Math.round((fin.tasksDone / fin.tasksTotal) * 100) : 0;
                  return (
                    <div className="flex items-center gap-2 min-w-[80px]">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${progress === 100 ? "bg-muted-foreground" : "bg-primary"}`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span className="tabular-nums text-xs text-muted-foreground min-w-[28px] text-right">{progress}%</span>
                    </div>
                  );
                }
                case "status":
                  return (
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusMeta.color}`}>
                      {t(statusMeta.labelKey)}
                    </span>
                  );
                case "date":
                  return <span className="tabular-nums text-muted-foreground">{new Date(project.created_at).toLocaleDateString(appLocale())}</span>;
                case "owner":
                  return (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <User className="h-3 w-3" />
                      {project.owner_id === profileId ? t("projects.ownerYou", "You") : project.owner_id ? ownerNames[project.owner_id] || "..." : "—"}
                    </span>
                  );
                default: return null;
              }
            };

            const handleColDragStart = (col: ListColKey) => { setDraggedCol(col); };
            const handleColDragOver = (e: React.DragEvent) => { e.preventDefault(); };
            const handleColDrop = (targetCol: ListColKey) => {
              if (!draggedCol || draggedCol === targetCol) { setDraggedCol(null); return; }
              const newOrder = listColumnOrder.filter((k) => k !== draggedCol);
              const targetIdx = newOrder.indexOf(targetCol);
              newOrder.splice(targetIdx, 0, draggedCol);
              setListColumnOrder(newOrder);
              saveListColPrefs(newOrder, hiddenListCols);
              setDraggedCol(null);
            };

            return (
              <div className="rounded-lg border bg-card overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="bg-muted border-b">
                        <th className="px-3 py-2.5 text-left kicker whitespace-nowrap">{t("projects.colName", "Namn")}</th>
                        {visibleListCols.map((col) => {
                          // Hide less important columns on smaller viewports
                          const responsiveHide =
                            col === "owner" ? "hidden xl:table-cell" :
                            col === "date" ? "hidden lg:table-cell" :
                            col === "description" ? "hidden md:table-cell" :
                            col === "address" ? "hidden lg:table-cell" : "";
                          return (
                            <th
                              key={col}
                              draggable
                              onDragStart={() => handleColDragStart(col)}
                              onDragOver={handleColDragOver}
                              onDrop={() => handleColDrop(col)}
                              onDragEnd={() => setDraggedCol(null)}
                              className={`px-3 py-2.5 kicker whitespace-nowrap select-none ${
                                colAlign[col] === "right" ? "text-right" : "text-left"
                              } ${draggedCol === col ? "opacity-40" : ""} ${responsiveHide}`}
                            >
                              {colLabels[col]}
                            </th>
                          );
                        })}
                        <th className="px-2 py-2.5 w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProjects.map((project) => {
                        const isDemo = isDemoProject(project.project_type);
                        return (
                          <tr
                            key={project.id}
                            className={`border-b last:border-b-0 hover:bg-muted/30 transition-colors cursor-pointer ${isDemo ? "bg-primary/5" : ""}`}
                            onClick={() => navigate(`/projects/${project.id}`)}
                          >
                            <td className="px-3 py-2.5 max-w-[240px]">
                              <div className="flex items-center gap-2 min-w-0">
                                {isDemo && <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />}
                                <span className="font-medium truncate">{project.name}</span>
                              </div>
                            </td>
                            {visibleListCols.map((col) => {
                              const responsiveHide =
                                col === "owner" ? "hidden xl:table-cell" :
                                col === "date" ? "hidden lg:table-cell" :
                                col === "description" ? "hidden md:table-cell" :
                                col === "address" ? "hidden lg:table-cell" : "";
                              return (
                                <td
                                  key={col}
                                  className={`px-3 py-2.5 whitespace-nowrap ${colAlign[col] === "right" ? "text-right" : "text-left"} ${responsiveHide}`}
                                >
                                  {renderListCell(col, project)}
                                </td>
                              );
                            })}
                            <td className="px-2 py-2.5">
                              {(isGuest || (profileId && project.owner_id === profileId)) && !isDemo && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteTarget(project);
                                      }}
                                    >
                                      <Trash2 className="mr-2 h-3.5 w-3.5" />
                                      {t("projects.deleteProject", "Ta bort projekt")}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
            );
          })()
        ) : (
          /* ---- Grid / card view ---- */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredProjects.map((project) => {
              const isDemo = isDemoProject(project.project_type);
              const addressProjectCount = project.property_id
                ? addressCounts.get(project.property_id) ?? 0
                : 0;
              const projectStatus = normalizeStatus(project.status);
              const statusMeta = STATUS_META[projectStatus];
              const fin = projectFinancials[project.id];
              return (
                <ProjectGridCard
                  key={project.id}
                  project={project}
                  isDemo={isDemo}
                  statusLabel={t(statusMeta.labelKey)}
                  statusColor={statusMeta.color}
                  budget={fin?.budget ?? 0}
                  profit={fin?.profit ?? 0}
                  ownerName={
                    project.owner_id === profileId
                      ? t("projects.ownerYou", "You")
                      : ownerNames[project.owner_id ?? ""] || t("common.loading")
                  }
                  isOwnProject={!!(isGuest || (profileId && project.owner_id === profileId))}
                  isContractor={isContractor}
                  currency={project.currency || "SEK"}
                  addressProjectCount={addressProjectCount}
                  onDelete={() => setDeleteTarget(project)}
                />
              );
            })}
          </div>
        )}
        </section>

        {/* Addresses - homeowners only. A builder's many customer sites are a
            different concept and stay out of v1 (property epic). */}
        {!isContractor && !isGuest && <AddressListSection />}

        {/* Financial Analysis - contractors only, at the bottom */}
        {isContractor && !isGuest && nonDemoProjects.length > 0 && isSectionEnabled("financial_analysis") && (
          <section className="mt-6 sm:mt-8">
            <FinancialAnalysisSection
              projects={nonDemoProjects}
              financials={projectFinancials}
              currency={(profile?.currency as string) ?? null}
            />
          </section>
        )}

        {!isGuest && !isContractor && showTaxDeduction && nonDemoProjects.length > 0 && (
          <section id="deklaration" className="mt-10 sm:mt-14 scroll-mt-20">
            <HomeownerYearlyAnalysis
              projects={nonDemoProjects}
              currency={(profile?.currency as string) ?? null}
            />
          </section>
        )}
      </main>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("projects.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <span className="block">
                  {t("projects.deleteWarning", { name: deleteTarget?.name })}
                </span>
                {loadingCounts && (
                  <span className="block text-muted-foreground text-sm">
                    {t("projects.deleteCountsLoading", "Checking project contents...")}
                  </span>
                )}
                {deleteCounts && (deleteCounts.quotes > 0 || deleteCounts.invoices > 0 || deleteCounts.teamMembers > 0) && (
                  <span className="block text-sm">
                    {t("projects.deleteCounts", {
                      quotes: deleteCounts.quotes,
                      invoices: deleteCounts.invoices,
                      members: deleteCounts.teamMembers,
                    })}
                  </span>
                )}
                {deleteCounts?.hasNonDraftInvoices ? (
                  <span className="block font-medium text-destructive">
                    {t("projects.deleteBlockedByInvoices", "Cannot delete: this project has sent or paid invoices. Cancel or revert them to draft first.")}
                  </span>
                ) : (
                  <span className="block text-sm text-muted-foreground">
                    {t("projects.deleteConfirmSoftDelete", "The project will be archived and hidden from all views.")}
                  </span>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteProject}
              disabled={deleting || loadingCounts || !!deleteCounts?.hasNonDraftInvoices}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("common.loading") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Welcome modal for new users (authenticated & guests) */}
      <WelcomeModal
        open={showWelcomeModal}
        profileId={profile?.id as string | undefined}
        onComplete={handleWelcomeComplete}
        onDismiss={() => setShowWelcomeModal(false)}
      />

      {/* Safety net: offer migration of leftover guest projects */}
      {profile?.id && (
        <GuestMigrationDialog
          open={showGuestMigration}
          onOpenChange={setShowGuestMigration}
          profileId={profile.id as string}
          onComplete={() => {
            setShowGuestMigration(false);
            refetch();
          }}
        />
      )}

      {/* Create Intake Dialog (send customer form) */}
      <CreateIntakeDialog open={createIntakeOpen} onOpenChange={setCreateIntakeOpen} onCreated={() => { /* intake created from dialog */ }} />

      {/* Guided Setup Wizard */}
      <Dialog open={showGuidedSetup} onOpenChange={setShowGuidedSetup}>
        <DialogContent className="md:max-w-4xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {wizardShowingPlan ? t("renovationPlan.title", "Din renoveringsplan") : t("guidedSetup.title")}
            </DialogTitle>
            <DialogDescription>
              {wizardShowingPlan
                ? t("renovationPlan.dialogDesc", "Projektet är skapat. Så här ser planen ut.")
                : t("guidedSetup.titleDesc")}
            </DialogDescription>
          </DialogHeader>
          {(profile?.id || isGuest) && (
            <GuidedSetupWizard
              userType={((isGuest ? guestRole : profile?.onboarding_user_type) as "homeowner" | "contractor") || "homeowner"}
              profileId={profile?.id as string | undefined}
              isGuest={isGuest}
              initialDescription={guestIntent ?? undefined}
              onPlanShown={() => setWizardShowingPlan(true)}
              onComplete={(projectId) => {
                setShowGuidedSetup(false);
                setGuestIntent(null);
                setWizardShowingPlan(false);
                refreshStorageUsage?.();
                navigate(`/projects/${projectId}`);
              }}
              onCancel={() => {
                setShowGuidedSetup(false);
                setGuestIntent(null);
                setWizardShowingPlan(false);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      {/* Co-existence: the planner wizard as a full-screen create-new flow. */}
      {planWizardOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
          <div className="mx-auto max-w-3xl px-4 py-6">
            <PlanningWizard
              onComplete={(newId) => {
                setPlanWizardOpen(false);
                if (newId) navigate(`/projects/${newId}`);
              }}
              onSkip={() => setPlanWizardOpen(false)}
            />
          </div>
        </div>
      )}
      {/* AI Project Import Modal */}
      <AIProjectImportModal
        open={showAIImport}
        onOpenChange={setShowAIImport}
        onProjectCreated={(projectId) => {
          setShowAIImport(false);
          navigate(`/projects/${projectId}`);
        }}
      />
      {/* Task drawer from timeline */}
      <TaskEditDialog
        taskId={drawerTask?.taskId ?? null}
        projectId={drawerTask?.projectId ?? ""}
        open={drawerTask !== null}
        onOpenChange={(open) => { if (!open) setDrawerTask(null); }}
        variant="sheet"
      />

      {/* Skiva 1: page-level folder drop → "nytt eller befintligt?" */}
      <DropRouterDialog
        open={dropRouterOpen}
        onOpenChange={(o) => { setDropRouterOpen(o); if (!o) setDroppedFiles([]); }}
        files={droppedFiles}
        isGuest={isGuest}
        isContractor={isContractor}
        onRoute={handleDropRoute}
      />

      {/* P4: the dropped folder belongs to a home, not a renovation. */}
      <PropertyFolderDropDialog
        propertyId={propertyDrop?.propertyId ?? null}
        propertyName={propertyDrop?.propertyName ?? ''}
        files={propertyDrop?.files ?? []}
        onOpenChange={(open) => {
          if (!open) {
            setPropertyDrop(null);
            setDroppedFiles([]);
          }
        }}
      />

      {/* Mobile bottom navigation */}
      <AppBottomNav />
    </div>
    </FolderDropZone>
  );
};

export default Projects;