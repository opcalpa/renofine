import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { FolderDropZone } from "@/components/project/FolderDropZone";
import { DropTargetChoiceDialog, type DropTargetChoice } from "@/components/project/DropTargetChoiceDialog";
import { BatchSmartUploadDialog } from "@/components/project/BatchSmartUploadDialog";
import { takeDroppedFolder } from "@/services/agent/droppedFolderHandoff";
import type { DroppedFile } from "@/lib/dropTree";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import { ingestProjectFolder, type PropertyDocCandidate } from "@/services/ingestProjectFolder";
import { HomePapersFoundDialog } from "@/components/property/HomePapersFoundDialog";
import { getManageablePropertyForProject } from "@/services/propertyService";
import { uploadPropertyDocument } from "@/services/propertyDocumentService";
import { ingestOutcomeToProposals } from "@/services/agent/ingestToProposals";
import { emptyDraft } from "@/services/renaidaProjectFlow";
import { modelCallProperties } from "@/lib/modelCalls";
import {
  ensureCategoryFolder,
  ensureFolder,
  importFolderName,
  uploadToCategoryFolder,
} from "@/services/smartUploadService";
import { archiveReceiptAttachments } from "@/services/agent/archiveReceiptAttachments";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useRenaidaStore } from "@/stores/renaidaStore";
import { useGuestMode } from "@/hooks/useGuestMode";
import { useProfileLanguage } from "@/hooks/useProfileLanguage";
import { PUBLIC_DEMO_PROJECT_ID, PUBLIC_DEMO_PROJECT_TYPE } from "@/constants/publicDemo";
import { useProjectPermissions } from "@/hooks/useProjectPermissions";
import { useScrollDirection } from "@/hooks/useScrollDirection";
import { isTeamV2MaskingEnabled } from "@/lib/featureFlags";
import { AppHeader } from "@/components/AppHeader";
import { ProjectSwitcher } from "@/components/project/ProjectSwitcher";
import { Button } from "@/components/ui/button";
import { GuestPlannerGate } from "@/components/project/GuestPlannerGate";
import { ProjectUnavailable } from "@/components/project/ProjectUnavailable";
import { SaveDrawingDialog } from "@/components/demo/SaveDrawingDialog";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, ChevronDown, FolderOpen, Lock, BookOpen, Loader2, MessageSquare, PartyPopper, X, Zap, FileText, LayoutGrid } from "lucide-react";
import { isDemoProject, refreshDemoProjectDates } from "@/services/demoProjectService";
import { normalizeStatus } from "@/lib/projectStatus";
import { rememberLastProject } from "@/lib/autoEntry";
import { ProjectDetailSkeleton } from "@/components/ui/skeleton-screens";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "react-i18next";
import SpacePlannerTab from "@/components/project/SpacePlannerTab";
import TasksTab from "@/components/project/TasksTab";
import OverviewTab from "@/components/project/OverviewTab";
import TeamManagement from "@/components/project/TeamManagement";
import { TeamSharingSwitcher } from "@/components/project/TeamSharingSwitcher";
import PurchaseRequestsTab from "@/components/project/PurchaseRequestsTab";
import BudgetTab from "@/components/project/BudgetTab";
import { TimeTrackingTab } from "@/components/project/TimeTrackingTab";
import { InspectionsTab } from "@/components/project/InspectionsTab";
import ProjectFeedTab from "@/components/project/ProjectFeedTab";
import ProjectFilesTab from "@/components/project/ProjectFilesTab";
import SharingTab from "@/components/project/SharingTab";
import { HomeownerPlanningView } from "@/components/project/overview/HomeownerPlanningView";
import { PlanningTaskList } from "@/components/project/overview/PlanningTaskList";
import { PlanningRoomList } from "@/components/project/overview/PlanningRoomList";
import { CreateQuoteDialog } from "@/components/project/CreateQuoteDialog";
import { CommentsSection } from "@/components/comments/CommentsSection";
import { ProjectChatSection } from "@/components/project/overview/ProjectChatSection";
import { UnifiedTableTab } from "@/components/project/unified-table";
import type { FeedComment } from "@/components/project/feed/types";
import { getContextType } from "@/components/project/feed/utils";
import { MobileBottomNav } from "@/components/project/MobileBottomNav";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { HoverTabMenu } from "@/components/ui/HoverTabMenu";
import { ResponsiveTabBar, type ResponsiveTabDefinition } from "@/components/project/ResponsiveTabBar";
import { RoomsList } from "@/components/floormap/RoomsList";
import { RoomsListV2 } from "@/components/floormap/rooms-list-v2/RoomsListV2";

// Feature flag — flip to false to fall back to v1 list
const USE_ROOMS_LIST_V2 = true;
import { RoomDetailDialog } from "@/components/floormap/RoomDetailDialog";
import { useFloorMapStore } from "@/components/floormap/store";
import { requestImport } from "@/components/floormap/editor/viewJump";
import { useEditorUiStore } from "@/components/floormap/editor/state/uiStore";
import type { OpenDrawing } from "@/components/project/overview/HomeBand";
import { useIsMobile } from "@/hooks/use-mobile";
import { isDrawingFile, useDrawingHandoff } from "@/components/floormap/editor/state/drawingHandoff";
import { useEnabledModules } from "@/hooks/useEnabledModules";
import { useMarket } from "@/hooks/useMarket";
import { FloorMapShape } from "@/components/floormap/types";
import { v4 as uuidv4 } from "uuid";
import { useDemoPreferences } from "@/hooks/useDemoPreferences";
import { DemoRoleModal } from "@/components/demo/DemoRoleModal";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { DemoPageGuide } from "@/components/demo/DemoPageGuide";
import { isOwnSheet } from "@/components/floormap/editor/sync/demoDraft";
import { OPEN_SAVE_DRAWING } from "@/lib/needsAccount";
import {
  getGuestProject,
  getGuestRooms,
  getGuestTasks,
  saveGuestRoom,
  updateGuestRoom,
  deleteGuestRoom as deleteGuestRoomStorage,
  saveGuestTask,
  updateGuestTask,
  deleteGuestTask,
} from "@/services/guestStorageService";
import type { GuestRoom, GuestTask } from "@/types/guest.types";
import { IngestProgressPanel } from "@/components/project/IngestProgressPanel";
import type { IngestProgress } from "@/services/ingestProjectFolder";
import { buildImportSession } from "@/services/agent/buildImportSession";
import { loadPlansFromDB, loadShapesForPlan } from "@/components/floormap/utils/plans";
import { ImportReviewPage } from "@/components/project/import-review/ImportReviewPage";
import { ImportRunsPage } from "@/components/project/import-review/ImportRunsPage";
import { ImportReviewTile, useImportRuns } from "@/components/project/import-review/ImportReviewTile";
import { applyImportSession, mergedRoomCount } from "@/services/agent/applyImportSession";
import type { ImportSession } from "@/services/agent/importSession";
import { loadImportedFingerprints, loadPurchaseKeys, loadTaskKeys } from "@/services/agent/importFingerprint";
import {
  clearImportJournal,
  loadImportJournal,
  loadImportPartials,
  saveImportJournal,
  saveImportJournalSession,
  saveImportPartial,
} from "@/services/agent/importJournal";
import type { JournaledImport } from "@/services/agent/importJournal";
import {
  finishImportRun,
  loadImportRun,
  receiptImagesAreLocal,
  saveImportRun,
  type ImportRunSummary,
} from "@/services/agent/importRuns";
import { peekAttachment } from "@/services/agent/documentCapture";

interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  total_budget: number | null;
  contract_value: number | null;
  spent_amount: number | null;
  start_date: string | null;
  finish_goal_date: string | null;
  project_type?: string | null;
  currency?: string | null;
  address?: string | null;
  cover_image_url?: string | null;
  cover_image_position?: number | null;
  cover_image_zoom?: number | null;
}

/** More drawings than this at once is a project folder, not a few sheets to open in the planner. */
const MAX_PLANNER_DROP = 5;

const NoAccessPlaceholder = () => {
  const { t } = useTranslation();
  return (
    <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center text-center">
      <Lock className="h-12 w-12 text-muted-foreground mb-4" />
      <h2 className="text-xl font-semibold mb-2">{t('access.noAccess')}</h2>
      <p className="text-muted-foreground">{t('access.noAccessDescription')}</p>
    </div>
  );
};

/** The tabs ?tab= may open. */
const VALID_TABS = ["overview", "spaceplanner", "files", "tasks", "purchases", "budget", "timetracking", "table", "team", "sharing", "planning", "chat", "inspections"];

const ProjectDetail = () => {
  const { projectId } = useParams();
  const { user, signOut, loading: authLoading } = useAuthSession();
  const { isGuest: isGuestFromContext, refreshStorageUsage } = useGuestMode();

  // For the public demo, we ignore guest mode completely
  const isPublicDemoProject = projectId === PUBLIC_DEMO_PROJECT_ID;
  const isGuest = isPublicDemoProject ? false : isGuestFromContext;
  const [saveDrawingOpen, setSaveDrawingOpen] = useState(false);
  useEffect(() => {
    const open = () => setSaveDrawingOpen(true);
    window.addEventListener(OPEN_SAVE_DRAWING, open);
    return () => window.removeEventListener(OPEN_SAVE_DRAWING, open);
  }, []);
  // The phone only looks at the drawing (Carl 2026-10-20), so there is nothing of the visitor's to save there.
  const isPhone = useIsMobile();
  const demoPrefs = useDemoPreferences();
  const [showDemoRoleModal, setShowDemoRoleModal] = useState(false);
  // Planning tab — contractor-side "Create quote" dialog
  const [quoteDialogOpen, setQuoteDialogOpen] = useState(false);
  const [roomsVersion, setRoomsVersion] = useState(0);
  useProfileLanguage();
  const { t, i18n } = useTranslation();
  const [market] = useMarket();

  // Menu configurations for hover dropdowns
  const menuConfigs = {
    overview: [],
    // The tab is the drawing (beslut 27 okt): Ritning first, the room list under it.
    spaceplanner: [
      { label: t('projectDetail.floorPlan', 'Floor Plan'), value: "floorplan", description: t('projectDetail.floorPlanDesc', 'Design and plan your floor layout') },
      { label: t('projectDetail.rooms', 'Rooms'), value: "rooms", description: t('projectDetail.roomsDesc', 'Manage and configure rooms') },
    ],
    files: [],
    tasks: [],
    purchases: [],
    budget: [],
    team: [],
  };
  const permissions = useProjectPermissions(projectId);
  const headerHidden = useScrollDirection();
  const [profile, setProfile] = useState<any>(null);
  const [project, setProject] = useState<Project | null>(null);
  // Skiva 1: folder-drop routing state.
  const [droppedFiles, setDroppedFiles] = useState<DroppedFile[]>([]);
  const [dropChoiceOpen, setDropChoiceOpen] = useState(false);
  // Skiva 4: headless ingest progress while the folder is being read.
  const [ingestBusy, setIngestBusy] = useState<IngestProgress | null>(null);
  const importSession = useRenaidaStore((st) => st.importSession);
  const [applyingImport, setApplyingImport] = useState(false);
  /**
   * An import found in the journal on load — a read that was never answered
   * because the tab died. Offered, never restored behind the person's back:
   * reopening a review they thought was gone is a surprise either way, and a
   * banner they can dismiss is the honest version of it.
   */
  const [recoverableImport, setRecoverableImport] = useState<JournaledImport | null>(null);
  /**
   * A review the person deliberately closed. The journal is KEPT (closing is
   * not discarding any more), so without this the recovery toast would pop
   * straight back up the moment they clicked away from it.
   */
  const closedImportRef = useRef(false);
  /** Bumped whenever a run is created, applied or discarded, to re-count. */
  const [runsReloadKey, setRunsReloadKey] = useState(0);
  /**
   * P4: home papers found in a mixed drop, waiting on the one question the
   * engine cannot answer — do they belong to the address or to this job? Never
   * folded into the project either way; only their filing place is at stake.
   */
  const [homePapers, setHomePapers] = useState<PropertyDocCandidate[]>([]);
  const [homePapersSaving, setHomePapersSaving] = useState(false);
  /**
   * The folder this drop's unrecognised files share. Held in a ref because the
   * home-papers question is answered AFTER the archiving, and both must file
   * into the same place — a drop that straddles midnight must not split in two.
   */
  const importFolderRef = useRef<string>('');
  const [propertyTarget, setPropertyTarget] = useState<{ id: string; name: string } | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchFiles, setBatchFiles] = useState<DroppedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [leadQuoteId, setLeadQuoteId] = useState<string | null>(null);
  const [guestRole, setGuestRole] = useState<string | null>(() =>
    isGuest ? localStorage.getItem("guest_user_type") : null
  );

  // Derive effective user type:
  // 1. Demo projects → demo role selector
  // 2. Guest → localStorage choice
  // 3. Invited users → project_shares.role_type maps to userType (project-driven)
  // 4. Project owner → profile setting (default)
  const effectiveUserType = isPublicDemoProject
    ? demoPrefs.preferences.role
    : isGuest
      ? guestRole
      : (() => {
          // Project-driven role: if user has a share with role_type, use that
          const rt = permissions.roleType;
          if (rt === "client" || rt === "planning_contributor") return "homeowner";
          // Reviewer (Granskare): runs the normal contractor app shell
          // read-only (persona strips economy); visible tabs narrowed below.
          if (rt === "reviewer") return "contractor";
          if (rt === "contractor" || rt === "project_manager" || rt === "rfq_builder") return "contractor";
          if (rt === "collaborator" || rt === "other") return profile?.onboarding_user_type || "contractor";
          // Project owner, co_owner, or no share (null) — use profile preference
          return profile?.onboarding_user_type || "contractor";
        })();

  // Granskare: invited reviewer (read-only inspector). Sees only
  // Översikt + Filer + Kontroll — explicit per-role gating.
  const isReviewer = !isPublicDemoProject && !isGuest && permissions.roleType === "reviewer";

  const handleGuestRoleChange = useCallback((role: string) => {
    localStorage.setItem("guest_user_type", role);
    setGuestRole(role);
  }, []);

  // L4: economy tabs allowed only for "full" viewers when masking is on.
  // Fail-safe: blocked while viewerMode resolves. Flag off → unchanged.
  // The public demo has no members, so it has no viewer mode: its prices are example numbers, shown on purpose.
  const economyTabAllowed =
    !isTeamV2MaskingEnabled() || isPublicDemoProject || permissions.viewerMode === "full";

  // The demo shown as Hemägare reads the budget the way an invited customer does.
  const isDemoHomeowner = isPublicDemoProject && demoPrefs.preferences.role === "homeowner";

  // Map tab keys to permission keys
  // Guest users: planning-only when status=planning, more tabs when active
  const guestProjectActive = isGuest && project?.status && project.status !== "planning";
  const tabPermissionMap: Record<string, string> = isGuest ? {
    overview: "edit",
    // Shown, so the guest can find the planner; GuestPlannerGate explains
    // what it takes, since the planner itself saves to an account.
    spaceplanner: "edit",
    files: "none",
    tasks: guestProjectActive ? "edit" : "none",
    purchases: "none",
    budget: "none",
    table: "none",
    team: "none",
    sharing: "none",
    planning: "edit",
    chat: "none",
    inspections: "none",
  } : {
    overview: permissions.overview,
    spaceplanner: permissions.spacePlanner,
    files: permissions.files,
    // "tasks" parent tab is accessible if either tasks or timeline has access
    tasks: (permissions.tasks !== 'none' || permissions.timeline !== 'none') ? 'view' : 'none',
    purchases: permissions.purchases,
    // L4: Budget/Table expose profit & cost-centers — masked viewers must
    // not reach the tab even with a legacy budget grant. Flag off → unchanged.
    budget: economyTabAllowed ? permissions.budget : "none",
    table: economyTabAllowed ? permissions.budget : "none",
    team: permissions.teams,
    // Tid saknades i kartan, så isTabBlocked() föll tillbaka på enbart
    // modulflaggan medan skrivbordsfliken ALSO kollade permissions.timeTracking.
    // En medlem utan tidbehörighet hade sett fliken i mobilnavet och landat på
    // "Ingen behörighet". En karta, båda navigeringarna.
    // Hidden from the demo's Hemägare menu, so not reachable by ?tab= either (blind review 22 okt).
    timetracking: isPublicDemoProject && demoPrefs.preferences.role === "homeowner" ? "none" : permissions.timeTracking,
    sharing: (isPublicDemoProject && demoPrefs.preferences.role === "homeowner")
      ? "view"
      : (permissions.customerView || "none"),
    // Planering for anyone but the homeowner who owns the project (or a planning contributor) is the
    // builder's calculation: påslag, resultat, timpris. A customer must never reach it, nor the example
    // shown as Hemägare (blind review 22 okt: the demo's Hemägare saw the margins under Översikt ▾ Planering).
    planning:
      (permissions.isClient && !permissions.isPlanningContributor) ||
      (isPublicDemoProject && demoPrefs.preferences.role === "homeowner")
        ? "none"
        : permissions.overview,
    chat: "view",
    inspections: effectiveUserType === "contractor" ? "view" : "none",
  };

  // Granskare sees a narrow set: Översikt + Filer + Chatt (+ Kontroll,
  // gated separately below). Everything else is hidden regardless of the
  // persona's broader DB grants — UI is the authoritative role gate.
  if (isReviewer) {
    Object.keys(tabPermissionMap).forEach((k) => {
      if (k !== "overview" && k !== "files" && k !== "chat" && k !== "inspections") {
        tabPermissionMap[k] = "none";
      }
    });
  }

  // Module system: determine profile size for defaults
  const profileSize = effectiveUserType === "homeowner" ? "homeowner" as const : "small" as const;
  const { isTabEnabled } = useEnabledModules(profileSize, market);

  const isTabBlocked = (tab: string) => {
    if (tabPermissionMap[tab] === "none") return true;
    // Clients always see sharing tab regardless of module settings
    if (tab === "sharing" && permissions.isClient) return false;
    // The reviewer is invited for the inspections, whatever modules are on.
    if (tab === "inspections" && isReviewer) return false;
    return !isTabEnabled(tab);
  };

  // Sub-tab permission checks
  const isSubTabBlocked = (tab: string, subTab: string) => {
    if (tab === 'tasks') {
      if (subTab === 'tasklist') return permissions.tasks === 'none';
      if (subTab === 'timeline') return permissions.timeline === 'none';
    }
    return false;
  };
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get("tab");
    return tabParam && VALID_TABS.includes(tabParam) ? tabParam : "overview";
  });
  const [openEntityId, setOpenEntityId] = useState<string | null>(() => searchParams.get("entityId"));
  // Declared before the tab/subtab URL-sync effects below (they list it as a
  // dep). Initialized from the URL — otherwise the mirror effect runs on mount
  // with null and strips ?subtab= before the sync effect's state lands.
  const [activeSubTab, setActiveSubTab] = useState<string | null>(() => searchParams.get("subtab"));

  // Renaida: publish project identity for the WHOLE visit (survives tab switches —
  // OverviewTab unmounts on other tabs, so it must not own this). Voice capture,
  // apply/undo and proactive suggestions all key off projectId.
  useEffect(() => {
    if (!project?.id) return;
    useRenaidaStore.getState().setProject(project.id, project.name, project.country);
    rememberLastProject(project.id); // auto-entry + Renaida fallback target
    return () => useRenaidaStore.getState().clearProject();
  }, [project?.id, project?.name, project?.country]);

  // P4: where a home paper could go, if this project sits on an address the
  // user may write to. Resolved once — the question is only worth asking when
  // there is somewhere to say yes to.
  useEffect(() => {
    if (!project?.id) return;
    let cancelled = false;
    getManageablePropertyForProject(project.id).then((target) => {
      if (!cancelled) setPropertyTarget(target);
    });
    return () => { cancelled = true; };
  }, [project?.id]);

  // Pending scroll anchor (e.g. "chat" → scroll to #project-chat after tab renders)
  const [pendingSection, setPendingSection] = useState<string | null>(null);

  // Deep link to a room's detail dialog (?room= — e.g. Renaida's receipt after
  // creating a room). Fetched fresh by id: roomsData may predate the creation.
  useEffect(() => {
    const roomParam = searchParams.get("room");
    if (!roomParam || !project?.id) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("room");
      return next;
    }, { replace: true });
    supabase
      .from("rooms")
      .select("*")
      .eq("id", roomParam)
      .eq("project_id", project.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setSelectedRoom(data);
          setShowRoomDialog(true);
        }
      });
  }, [searchParams, project?.id, setSearchParams]);

  // Sync ?tab=, ?subtab=, ?section=, and ?entityId= search params (handles navigation from notifications, etc.)
  // Only a CHANGED URL is followed: re-running on a tab change read the old ?tab= before the new one landed
  // and bounced the change back (blind review 19 okt: the floor planner's Tillbaka needed two clicks).
  const followedSearch = useRef<string | null>(null);
  useEffect(() => {
    const search = searchParams.toString();
    if (search === followedSearch.current) return;
    followedSearch.current = search;
    const tabParam = searchParams.get("tab");
    const subtabParam = searchParams.get("subtab");
    const sectionParam = searchParams.get("section");
    const entityParam = searchParams.get("entityId");

    if (tabParam && VALID_TABS.includes(tabParam)) {
      // subtab is part of the restorable location (e.g. spaceplanner+floorplan
      // over a reload) — only re-handle when it actually differs, and never
      // strip it from the URL (the old strip sent reloads to Rumshantering).
      const keptParams = subtabParam
        ? { tab: tabParam, subtab: subtabParam }
        : { tab: tabParam };
      if (tabParam !== activeTab || (subtabParam && subtabParam !== activeSubTab)) {
        setActiveTab(tabParam);
        // Handle subtab navigation (e.g., spaceplanner + rooms)
        if (subtabParam) {
          setActiveSubTab(subtabParam);
        }
        setOpenEntityId(entityParam);
        if (sectionParam) setPendingSection(sectionParam);
        // Strip the transient deep-link params but KEEP ?tab= (+ ?subtab=) —
        // clearing tab meant a reload always landed on Översikt (round-10 flag).
        setSearchParams(keptParams, { replace: true });
      } else if (entityParam || sectionParam) {
        // Deep link within the CURRENT tab (e.g. Renaida's receipt links while
        // already on Arbeten) — same handling, no tab switch needed.
        setOpenEntityId(entityParam);
        if (sectionParam) setPendingSection(sectionParam);
        setSearchParams(keptParams, { replace: true });
      }
    } else if (entityParam) {
      setOpenEntityId(entityParam);
      setSearchParams(activeTab !== "overview" ? { tab: activeTab } : {}, { replace: true });
    }
  }, [searchParams, activeTab, activeSubTab, setSearchParams]);

  // Mirror the active tab (+ spaceplanner subtab) into the URL so a reload
  // restores where you were — including the floorplan sub-view.
  // replace (not push) — tab switches shouldn't pollute back-button history.
  useEffect(() => {
    const current = searchParams.get("tab") ?? "overview";
    const currentSub = searchParams.get("subtab");
    const desiredSub = activeTab === "spaceplanner" ? activeSubTab : null;
    if (current === activeTab && (currentSub ?? null) === desiredSub) return;
    const params: Record<string, string> = {};
    if (activeTab !== "overview") params.tab = activeTab;
    if (desiredSub) params.subtab = desiredSub;
    setSearchParams(params, { replace: true });
  }, [activeTab, activeSubTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atomic tab navigation: update state AND the URL in the same commit. A bare
  // setActiveTab() while ?tab=/?subtab= still point at the old tab makes the
  // URL→state sync effect above see a mismatch and bounce the change straight
  // back (the "dead Tillbaka button in the floor planner" bug). Any programmatic
  // tab jump from a tab that carries URL params MUST go through this helper.
  const navigateToTab = (tab: string, subTab: string | null = null) => {
    setActiveTab(tab);
    setActiveSubTab(subTab);
    const params: Record<string, string> = {};
    if (tab !== "overview") params.tab = tab;
    if (tab === "spaceplanner" && subTab) params.subtab = subTab;
    setSearchParams(params, { replace: true });
  };

  // Client in quote phase → redirect to quote (they can only see the quote until accepted)
  const isQuotePhase = ["planning", "quote_created", "quote_sent"].includes(project?.status ?? "");
  useEffect(() => {
    if (!permissions.loading && permissions.isClient && isQuotePhase && leadQuoteId) {
      navigate(`/quotes/${leadQuoteId}`, { replace: true });
    }
  }, [permissions.loading, permissions.isClient, isQuotePhase, leadQuoteId]);

  // Planning contributor → force planning tab
  useEffect(() => {
    if (!permissions.loading && permissions.isPlanningContributor && activeTab !== "planning") {
      setActiveTab("planning");
    }
  }, [permissions.loading, permissions.isPlanningContributor, activeTab]);

  // Client on active project: lands on Mitt projekt, and never stays on a blocked tab (preserve pendingSection).
  // The landing happens once per project: Översikt has no ?tab=, so asking "no tab?" on every change sent each
  // click from Översikt back to Mitt projekt (blind review 15 dec).
  const clientLandedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!permissions.loading && project && permissions.isClient && !isQuotePhase) {
      const landing = clientLandedOn.current !== project.id && !searchParams.get("tab");
      clientLandedOn.current = project.id;
      if (landing || isTabBlocked(activeTab)) setActiveTab("sharing");
    }
  }, [project?.id, permissions.loading, permissions.isClient, isQuotePhase, activeTab, effectiveUserType]);

  // Scroll to anchor element after tab switch (e.g. section=chat → #project-chat)
  useEffect(() => {
    if (!pendingSection) return;
    const anchorId = pendingSection === "chat" ? "project-chat" : pendingSection;
    const timer = setTimeout(() => {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setPendingSection(null);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [pendingSection, activeTab]);

  const [selectedRoom, setSelectedRoom] = useState<any>(null);
  const [showRoomDialog, setShowRoomDialog] = useState(false);
  const [showCreateRoomDialog, setShowCreateRoomDialog] = useState(false);
  // Track previous tab for "Back" navigation from floor planner
  const getTabLabelKey = (tab: string): string => {
    const map: Record<string, string> = {
      overview: 'nav.mobileNav.overview',
      sharing: 'nav.mobileNav.sharing',
      tasks: 'nav.mobileNav.tasks',
      purchases: 'nav.mobileNav.purchases',
      files: 'nav.mobileNav.files',
      budget: 'nav.mobileNav.budget',
      team: 'nav.mobileNav.team',
      feed: 'nav.mobileNav.feed',
      spaceplanner: 'projectDetail.rooms',
    };
    return map[tab] || 'common.back';
  };
  const [previousTab, setPreviousTab] = useState<{ tab: string; subTab: string | null; label: string }>({
    tab: 'overview',
    subTab: null,
    label: 'nav.mobileNav.overview',
  });
  const [roomsData, setRoomsData] = useState<any[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);

  // Welcome banner for invited users
  const isInvitedWelcome = searchParams.get("welcome") === "invited";
  const welcomeDismissKey = `renofine_invited_welcome_dismissed_${projectId}`;
  const [showInvitedWelcome, setShowInvitedWelcome] = useState(() => {
    if (!isInvitedWelcome) return false;
    return !localStorage.getItem(welcomeDismissKey);
  });
  const dismissInvitedWelcome = () => {
    setShowInvitedWelcome(false);
    localStorage.setItem(welcomeDismissKey, "true");
  };
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    // Don't redirect while auth is still loading
    if (authLoading) return;

    // Auth redirect handled by RequireAuth wrapper in App.tsx
    // Public demo is accessible to everyone
    if (isPublicDemoProject) {
      loadPublicDemoData();
    } else if (isGuest) {
      loadGuestData();
    } else {
      loadData();
    }
  }, [user, projectId, authLoading, isGuest, isPublicDemoProject]);

  // Show demo role modal on first visit (no role chosen yet)
  useEffect(() => {
    if (isPublicDemoProject && !loading && !demoPrefs.hasChosenRole && !user) {
      setShowDemoRoleModal(true);
    }
  }, [isPublicDemoProject, loading, demoPrefs.hasChosenRole, user]);

  // Demo project always shows as active (planning is a separate tab now)
  const effectiveProject = (isPublicDemoProject && demoPrefs.preferences.role === "contractor" && project)
    ? { ...project, status: "in_progress" }
    : project;

  const loadGuestData = () => {
    if (!projectId) return;
    try {
      const guestProject = getGuestProject(projectId);
      // Not in this browser: the page explains instead of bouncing to the start page (CW-F02/F03).
      if (!guestProject) return;

      setProject({
        id: guestProject.id,
        name: guestProject.name,
        description: guestProject.description,
        status: guestProject.status,
        total_budget: guestProject.total_budget || null,
        contract_value: null,
        spent_amount: null,
        start_date: guestProject.start_date || null,
        finish_goal_date: null,
        project_type: guestProject.project_type,
        currency: 'SEK',
      });

      // Load guest rooms
      const guestRooms = getGuestRooms(projectId);
      setRoomsData(guestRooms.map((r) => ({
        id: r.id,
        project_id: r.project_id,
        name: r.name,
        room_type: r.room_type,
        status: r.status,
        area_sqm: r.area_sqm,
        floor_number: r.floor_number,
        notes: r.notes,
        created_at: r.created_at,
      })));

      setRoomsLoading(false);
      refreshStorageUsage();
    } catch (error) {
      console.error("Error loading guest project:", error);
      navigate("/start");
    } finally {
      setLoading(false);
    }
  };

  const loadPublicDemoData = async () => {
    if (!projectId) return;
    try {
      // Fetch public demo project (RLS allows anonymous access to public_demo projects)
      const { data: projectData, error: projectError } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projectId)
        .eq("project_type", PUBLIC_DEMO_PROJECT_TYPE)
        .single();

      if (projectError || !projectData) {
        console.error("Error loading public demo:", projectError);
        navigate("/");
        return;
      }

      setProject(projectData);

      // Fetch rooms for the public demo
      const { data: roomsResult } = await supabase
        .from("rooms")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });

      setRoomsData(roomsResult || []);
      setRoomsLoading(false);

      // If user is logged in, also fetch their profile for the header
      if (user) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", user.id)
          .single();
        setProfile(profileData);

      }
    } catch (error) {
      console.error("Error loading public demo:", error);
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  // Hide main header when in Floor Plan edit mode
  // SpacePlannerTopBar will be the only visible header (industry standard UX)
  useEffect(() => {
    if (activeTab === "spaceplanner" && activeSubTab === "floorplan") {
      setIsHeaderVisible(false);
    } else {
      setIsHeaderVisible(true);
    }
  }, [activeTab, activeSubTab]);

  const loadData = async () => {
    try {
      // First fetch profile
      const { data: profileData } = await supabase.from("profiles").select("*").eq("user_id", user?.id).single();

      setProfile(profileData);

      // Then fetch project
      const { data: projectData, error: projectError } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projectId)
        .single();

      if (projectError) throw projectError;
      setProject(projectData);

      // If this is a personal demo project (not the shared public_demo), refresh task dates
      // This ensures the timeline always shows relevant example data
      // Note: We don't refresh public_demo dates - that's a shared project managed by admins
      if (projectData?.project_type === 'demo_project' && profileData?.id) {
        refreshDemoProjectDates(profileData.id);
      }

      // For projects in quote phase, the client lands on the main quote the firm sent: never a draft or an ÄTA
      // (nattprov 3 nov: the newest row was an ÄTA draft without an answer button). None sent, no redirect.
      const quotePhases = ["planning", "quote_created", "quote_sent"];
      if (quotePhases.includes(projectData?.status)) {
        const { data: quoteData } = await supabase
          .from("quotes")
          .select("id")
          .eq("project_id", projectId)
          .eq("status", "sent")
          .eq("is_ata", false)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (quoteData) {
          setLeadQuoteId(quoteData.id);
        }
      }

    } catch (error: unknown) {
      // No row: not shared with this account. The page says so and gives the way on (CW-F02/F03).
      if ((error as { code?: string })?.code === "PGRST116") return;
      toast({
        title: t('common.error'),
        description: error instanceof Error ? error.message : String(error),
        variant: "destructive",
      });
      navigate("/start");
    } finally {
      setLoading(false);
    }
  };

  // Handle room interactions
  const handleRoomClick = (room: any) => {
    setSelectedRoom(room);
    setShowRoomDialog(true);
  };

  const handleAddRoom = () => {
    setSelectedRoom(null);
    setShowCreateRoomDialog(true);
  };

  // Skiva 1: a folder dropped on the project list and routed to THIS project —
  // the files rode an in-memory stash across the navigation. Single-shot.
  useEffect(() => {
    if (!project?.id) return;
    if (searchParams.get("ingest") !== "folder") return;
    const files = takeDroppedFolder(project.id);
    // Always drop the marker so a reload can't re-trigger an empty ingest.
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("ingest");
      return next;
    }, { replace: true });
    if (!files || files.length === 0) return;
    void runIngestIntoProject(files.map((d) => d.file));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, searchParams, setSearchParams]);

  const handleRoomUpdated = () => {
    // Refresh data if needed
    loadData();
    // Uppdatera rooms data
    loadRoomsData().then((data) => {
      setRoomsData(data);
      setRoomsLoading(false);
    }).catch(() => {
      setRoomsLoading(false);
    });
  };

  const handleRoomCreated = () => {
    // Uppdatera rooms data efter att ett nytt rum skapats
    loadRoomsData().then((data) => {
      setRoomsData(data);
      setRoomsLoading(false);
    }).catch(() => {
      setRoomsLoading(false);
    });
  };

  const loadRoomsData = async () => {
    // Guest mode: load from localStorage
    if (isGuest && projectId && !isPublicDemoProject) {
      const guestRooms = getGuestRooms(projectId);
      return guestRooms.map((r) => ({
        id: r.id,
        project_id: r.project_id,
        name: r.name,
        room_type: r.room_type,
        status: r.status,
        area_sqm: r.area_sqm,
        floor_number: r.floor_number,
        notes: r.notes,
        created_at: r.created_at,
      }));
    }

    try {
      const { data, error } = await supabase
        .from("rooms")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error("Error loading rooms:", error);
      return [];
    }
  };

  // Load rooms data when component mounts
  useEffect(() => {
    if (projectId) {
      setRoomsLoading(true);
      loadRoomsData().then((data) => {
        setRoomsData(data);
        setRoomsLoading(false);
      }).catch(() => {
        setRoomsData([]);
        setRoomsLoading(false);
      });
    }
  }, [projectId]);

  const handleDeleteRoom = async (roomId: string) => {
    // Hitta rummet för att visa namnet i bekräftelsen
    const room = roomsData.find(r => r.id === roomId);

    if (!room) return;

    if (!confirm(t('projectDetail.confirmDeleteRoom', { name: room.name }))) {
      return;
    }

    try {
      // Guest mode: delete from localStorage
      if (isGuest && projectId) {
        const success = deleteGuestRoomStorage(projectId, roomId);
        if (!success) throw new Error("Failed to delete room");

        toast({
          title: t('projectDetail.roomDeleted'),
          description: t('projectDetail.roomDeletedDescription', { name: room.name }),
        });

        setRoomsData(prev => prev.filter(r => r.id !== roomId));
        refreshStorageUsage();
        return;
      }

      // Authenticated mode: delete from Supabase
      const { error } = await supabase
        .from("rooms")
        .delete()
        .eq("id", roomId);

      if (error) throw error;

      // Remove the room's canvas shape + rebuild auto-walls so no ghost outline
      // lingers on the planner. No-op when the canvas isn't loaded (shape absent).
      const { shapes, deleteShapes, regenerateAutoWalls } = useFloorMapStore.getState();
      const roomShape = shapes.find((s) => s.roomId === roomId && s.type === "room");
      if (roomShape) {
        deleteShapes([roomShape.id]);
        regenerateAutoWalls();
      }

      toast({
        title: t('projectDetail.roomDeleted'),
        description: t('projectDetail.roomDeletedDescription', { name: room.name }),
      });

      // Uppdatera rooms state direkt istället för att hämta från databasen
      setRoomsData(prev => prev.filter(r => r.id !== roomId));
      setRoomsLoading(false);

    } catch (error: unknown) {
      console.error("Error deleting room:", error);
      toast({
        title: t('common.error'),
        description: (error as Error).message || t('projectDetail.failedToDeleteRoom'),
        variant: "destructive",
      });
    }
  };

  // Callback för när ett rum har raderats från listan
  const handleRoomDeleted = () => {
    // Uppdatera rooms state genom att hämta från databasen
    loadRoomsData().then((data) => {
      setRoomsData(data);
      setRoomsLoading(false);
    }).catch(() => {
      setRoomsLoading(false);
    });
  };

  // Handle menu item selection
  const handleMenuSelect = (menuId: string, itemValue: string) => {
    if (menuId !== "sharing" && isTabBlocked(menuId)) return;
    if (isSubTabBlocked(menuId, itemValue)) return;

    // Save current tab before navigating to floor planner (for Back button)
    if (menuId === 'spaceplanner' && (itemValue === 'floorplan' || !itemValue)) {
      // Only save if we're not already in spaceplanner
      if (activeTab !== 'spaceplanner') {
        setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
      }
    }

    setActiveTab(menuId);

    // Handle sub-tabs for menus with sub-items
    if (menuId === 'overview') {
      if (menuConfigs.overview.find(item => item.value === itemValue)) {
        setActiveSubTab(itemValue === 'overview' ? null : itemValue);
      } else {
        setActiveSubTab(null);
      }
    } else if (menuId === 'spaceplanner') {
      if (menuConfigs.spaceplanner.find(item => item.value === itemValue)) {
        setActiveSubTab(itemValue);
      } else {
        setActiveSubTab('rooms');
      }
    } else if (menuId === 'tasks') {
      setActiveSubTab(null);
    } else {
      setActiveSubTab(null);
    }
  };

  // Handle using an image as canvas background
  /**
   * The import review was cancelled. The files are already in Files, so this
   * only throws away the reading — nothing the person has to undo.
   */
  /**
   * Look for an unanswered import once the project is known.
   *
   * Carl, 2026-09-01: he dropped 112 receipts, switched tabs, and Brave
   * discarded the page. Coming back to an app that shows no trace of ~100 paid
   * model calls is the failure this exists to end. A browser's memory saver
   * cannot be prevented from the page — only outlived.
   */
  useEffect(() => {
    if (!project?.id || importSession || closedImportRef.current) return;
    let cancelled = false;
    void loadImportJournal(project.id).then((found) => {
      if (!cancelled && found) setRecoverableImport(found);
    });
    return () => {
      cancelled = true;
    };
  }, [project?.id, importSession]);

  /**
   * Journal the review as it is made, not just as it was read.
   *
   * `importSession` is replaced on every edit, so this effect re-arms on each
   * one and only fires once the person pauses — a debounce without a debounce
   * helper. Session only: the full save reads every receipt blob, and doing
   * that per keystroke would freeze the page.
   *
   * Carl lost an hour of review on a 39-receipt batch this way (2026-09-04):
   * the tab reloaded, the journal handed back the reading, and every
   * correction, room and unticked row was gone. The reading surviving while
   * the work on it does not is the gap this closes.
   */
  useEffect(() => {
    if (!importSession) return;
    const id = window.setTimeout(() => {
      void saveImportJournalSession(importSession);
    }, 1200);
    // The server copy follows on a longer pause. Written only at drop and on
    // close, a run opened in another browser showed the review as it was READ,
    // without an hour of corrections made since.
    const serverId = window.setTimeout(() => {
      void saveImportRun(importSession, { folderLabel: importFolderRef.current });
    }, 5000);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(serverId);
    };
  }, [importSession]);

  /**
   * Warn before a DELIBERATE reload while a read is running or a review is
   * unanswered. This does nothing for a discarded tab — browsers ignore it
   * there, which is exactly why the journal above is the real fix — but it
   * catches the accidental Cmd+R and the closed window.
   */
  useEffect(() => {
    if (!ingestBusy && !importSession) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [ingestBusy, importSession]);

  /** Reopen a journaled import on the review page, exactly as it was left. */
  const handleResumeImport = () => {
    if (!recoverableImport) return;
    useRenaidaStore.getState().setImportSession(recoverableImport.session);
    setRecoverableImport(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'files');
      next.set('subtab', 'import');
      return next;
    });
  };

  /**
   * Open a run from the Importer list.
   *
   * `imagesMissing` is true when the receipt blobs are not in THIS browser —
   * the run was read somewhere else. The review still works (every number the
   * reading produced is in the session), but "check my reading against the
   * photo" does not, and that has to be said before the person starts
   * accepting rows they believe they verified.
   */
  const handleOpenRun = (session: ImportSession, imagesMissing: boolean) => {
    closedImportRef.current = false;
    useRenaidaStore.getState().setImportSession(session);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'files');
      next.set('subtab', 'import');
      return next;
    });
    if (imagesMissing) {
      toast({
        title: t('importRuns.imagesElsewhere', 'Kvittobilderna finns inte på den här datorn'),
        description: t(
          'importRuns.imagesElsewhereBody',
          'Importen lästes i en annan webbläsare. Siffrorna är kvar, men du kan inte jämföra mot kvittofotot här — och godkänner du raderna sparas de utan bild.',
        ),
      });
    }
  };

  // The Files tab's "Att stämma av" tile: the newest run still waiting.
  const importRuns = useImportRuns(project?.id ?? '', runsReloadKey);
  const waitingRun = importRuns.find((r) => r.status === 'reviewing') ?? null;
  const [openingRun, setOpeningRun] = useState(false);
  const openWaitingRun = async (run: ImportRunSummary) => {
    setOpeningRun(true);
    try {
      const session = await loadImportRun(run.id);
      if (!session) {
        toast({ title: t('importRuns.openFailed', 'Kunde inte öppna importen'), variant: 'destructive' });
        return;
      }
      handleOpenRun(session, !receiptImagesAreLocal(session));
    } finally {
      setOpeningRun(false);
    }
  };
  const showImportHistory = () => {
    setActiveSubTab('imports');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'files');
      next.set('subtab', 'imports');
      return next;
    });
  };

  /** "Kasta importen" from the tile: the run, and this browser's copy of it. */
  const discardWaitingRun = async (run: ImportRunSummary) => {
    await finishImportRun(run.id, 'discarded');
    if (project?.id) {
      const journal = await loadImportJournal(project.id);
      if (journal?.session.runId === run.id) await clearImportJournal(project.id);
    }
    if (recoverableImport?.session.runId === run.id) setRecoverableImport(null);
    setRunsReloadKey((k) => k + 1);
    toast({
      title: t('importRuns.discarded', 'Importen är kastad'),
      description: t('importRuns.discardedHint', 'Filerna ligger kvar i Filer.'),
    });
  };

  /** Throw away a journaled import. The files are already in Files either way. */
  const handleDiscardRecoverableImport = () => {
    if (project?.id) void clearImportJournal(project.id);
    // The run is marked discarded rather than deleted: "what happened to those
    // 56 receipts" has to be answerable even when the answer is "you threw
    // them away".
    const runId = recoverableImport?.session.runId;
    if (runId) void finishImportRun(runId, 'discarded').then(() => setRunsReloadKey((k) => k + 1));
    setRecoverableImport(null);
  };

  /** The receipt images a session's purchases still need, for the journal. */
  const collectAttachments = (session: ImportSession): Map<string, File> => {
    const out = new Map<string, File>();
    for (const p of session.proposals) {
      if (p.action.type !== 'import_purchase') continue;
      const key = p.action.attachmentKey;
      // peek, never take: the apply step has to find these where it left them.
      const file = peekAttachment(key);
      if (key && file) out.set(key, file);
    }
    return out;
  };

  /**
   * Close the review WITHOUT throwing the reading away.
   *
   * This used to call `clearImportJournal`, and the toast said "filerna ligger
   * kvar i Filer" — which reads as harmless, because the files really do stay.
   * What it actually deleted was the reading: a hundred paid model calls, gone
   * on a button most people press to mean "close this and look at something
   * else". Carl lost a batch that way (2026-09-02).
   *
   * Closing now keeps both copies and says where to find them. Discarding is
   * its own, explicit action.
   */
  const handleCancelImport = () => {
    const session = useRenaidaStore.getState().importSession;
    closedImportRef.current = true;
    // Persist the review work done so far — the run was written when the
    // reading finished, before any of the person's corrections existed.
    if (session) {
      void saveImportRun(session, { folderLabel: importFolderRef.current }).then(() =>
        setRunsReloadKey((k) => k + 1),
      );
    }
    useRenaidaStore.getState().setImportSession(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('subtab');
      return next;
    });
    toast({
      title: t('importReview.closed', 'Importen är sparad'),
      description: t(
        'importReview.closedBody',
        'Du hittar den under Filer › Importer och kan fortsätta granska när du vill.',
      ),
    });
  };

  /** Carry out the reviewed import, then offer to place the new rooms. */
  const handleApplyImport = async (session: ImportSession) => {
    setApplyingImport(true);
    try {
      const result = await applyImportSession(session);
      const merged = mergedRoomCount(session);
      // A partial apply is a designed state — `applyProposals` collects errors
      // and carries on — but everything downstream used to treat it as done:
      // review closed, journal cleared, run marked applied. The only way back
      // was to reopen the run, which still offered every row ticked against a
      // project that already had most of them (2026-09-04). So: when something
      // failed, the review STAYS, holding only what did not land.
      const retry = result.retrySession;

      if (retry) {
        useRenaidaStore.getState().setImportSession(retry);
        void saveImportJournal(retry, collectAttachments(retry));
        void saveImportRun(retry, { folderLabel: importFolderRef.current }).then(() =>
          setRunsReloadKey((k) => k + 1),
        );
      } else {
        useRenaidaStore.getState().setImportSession(null);
        // Applied — the journal has nothing left to offer, and leaving it would
        // suggest resuming an import that already happened.
        if (project?.id) void clearImportJournal(project.id);
        // The run stays, with the verdict on it. This is the row that answers
        // "which import did these purchases come from?" months later.
        if (session.runId) {
          void finishImportRun(session.runId, 'applied', result.applied.length).then(() =>
            setRunsReloadKey((k) => k + 1),
          );
        }
      }
      handleRoomUpdated();

      const notes = [
        t('importReview.done', '{{count}} ändringar gjorda.', { count: result.applied.length }),
        merged > 0
          ? t('importReview.doneMerged', '{{count}} rum slogs ihop med rum du redan hade.', { count: merged })
          : null,
        result.filesMoved > 0
          ? t('importReview.doneMoved', '{{count}} filer flyttades till mappen du valde.', {
              count: result.filesMoved,
            })
          : null,
        result.documentsSaved > 0
          ? t('importReview.doneDocuments', '{{count}} filer sparades som dokument i Filer.', {
              count: result.documentsSaved,
            })
          : null,
        // A paper the person deliberately rescued and that did NOT land is the
        // one failure here that must be named, not counted — it is the very
        // document they pressed the button to keep.
        result.documentsFailed.length > 0
          ? t('importReview.doneDocumentsFailed', 'Dessa kunde inte sparas: {{names}}', {
              names: result.documentsFailed.join(', '),
            })
          : null,
        // Named, not counted. "3 misslyckades" out of 39 receipts tells the
        // person nothing they can act on, and the review used to be closed by
        // the time they read it.
        result.failedNames.length > 0
          ? t('importReview.doneFailedNamed', 'Dessa gick inte in: {{names}}', {
              names: result.failedNames.join(', '),
            })
          : null,
        // The order is booked but its paper is not in Files: an upload that
        // failed, or a run opened away from the browser that read it. Silent,
        // this looked exactly like success.
        result.receiptsNotSavedNames.length > 0
          ? t('importReview.doneNoReceipt', 'Bokförda utan kvittobild i Filer: {{names}}', {
              names: result.receiptsNotSavedNames.join(', '),
            })
          : null,
        retry
          ? t(
              'importReview.doneRetry',
              'Granskningen är kvar med bara det som saknas — tryck Genomför igen när du vill försöka om.',
            )
          : null,
      ].filter(Boolean);
      toast({
        title: notes.join(' '),
        variant:
          result.failed.length > 0 ||
          result.documentsFailed.length > 0 ||
          result.receiptsNotSavedNames.length > 0
            ? 'destructive'
            : undefined,
      });

      // New rooms exist but sit nowhere. Queue them for the canvas so they can
      // be dragged onto the drawing instead of being invisible on the plan.
      if (result.placeableRooms.length > 0) {
        useFloorMapStore.getState().setPendingPlaceRooms(result.placeableRooms);
      }

      // Staying put is the point when a retry is waiting: the `else` below
      // drops `subtab`, which is what closes the review.
      if (!retry) {
        const goToPlanner = result.placeableRooms.length > 0 || result.targetPlanId;
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (goToPlanner) {
            next.set('tab', 'spaceplanner');
            next.set('subtab', 'floorplan');
          } else {
            next.delete('subtab');
          }
          return next;
        });
      }
    } catch (e) {
      console.error('ProjectDetail: import apply failed', e);
      toast({
        title: t('importReview.failed', 'Kunde inte genomföra importen'),
        variant: 'destructive',
      });
    } finally {
      setApplyingImport(false);
    }
  };

  const handleUseAsBackground = (imageUrl: string, fileName: string) => {
    // Get currentPlanId from store
    const { addShape, currentPlanId } = useFloorMapStore.getState();

    // Create an image shape with low zIndex to place behind other shapes
    const imageShape: FloorMapShape = {
      id: uuidv4(),
      type: 'image',
      planId: currentPlanId || undefined,
      coordinates: {
        x: 500, // Start position on canvas (in pixels/mm)
        y: 500,
        width: 0, // Will be auto-sized based on image dimensions
        height: 0,
      },
      imageUrl,
      imageOpacity: 0.5,
      locked: false,
      zIndex: -100, // Negative zIndex to ensure it's behind other shapes
      name: fileName,
    };

    // Add the shape to the store
    addShape(imageShape);

    // Save current tab before navigating to floor planner
    setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });

    // Navigate to Floor Plan tab
    setActiveTab('spaceplanner');
    setActiveSubTab('floorplan');

    toast({
      title: t('projectDetail.imageAdded'),
      description: t('projectDetail.imageAddedDescription', { name: fileName }),
    });
  };

  const handleFeedNavigate = async (comment: FeedComment) => {
    const type = getContextType(comment);
    switch (type) {
      case "task":
        setActiveTab("tasks");
        setActiveSubTab("tasklist");
        if (comment.task_id) setOpenEntityId(comment.task_id);
        break;
      case "material":
        setActiveTab("purchases");
        setActiveSubTab(null);
        if (comment.material_id) setOpenEntityId(comment.material_id);
        break;
      case "room":
        setActiveTab("spaceplanner");
        setActiveSubTab("rooms");
        if (comment.entity_id) {
          const { data: room } = await supabase
            .from("rooms")
            .select("*")
            .eq("id", comment.entity_id)
            .single();
          if (room) {
            setSelectedRoom(room);
            setShowRoomDialog(true);
          }
        }
        break;
      case "drawing_object":
        // Save current tab before navigating to floor planner
        setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
        setActiveTab("spaceplanner");
        setActiveSubTab("floorplan");
        break;
    }
  };

  // Handle navigating to a room that's placed on the floor plan
  const handleNavigateToRoom = (room: { id: string; name: string }) => {
    // Save current tab before navigating to floor planner
    setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });

    // Navigate to floor plan first
    setActiveTab('spaceplanner');
    setActiveSubTab('floorplan');

    // Center on the room after delays to ensure canvas is fully rendered
    // First attempt after 300ms (for fast renders)
    setTimeout(() => {
      const { centerOnRoom, shapes } = useFloorMapStore.getState();
      const roomShape = shapes.find(s => s.roomId === room.id && s.type === 'room');
      if (roomShape) {
        centerOnRoom(room.id);
      }
    }, 300);

    // Second attempt after 600ms (fallback for slower renders)
    setTimeout(() => {
      const { centerOnRoom, shapes, selectedShapeIds } = useFloorMapStore.getState();
      const roomShape = shapes.find(s => s.roomId === room.id && s.type === 'room');
      // Only center if room exists and isn't already selected
      if (roomShape && !selectedShapeIds.includes(roomShape.id)) {
        centerOnRoom(room.id);
      }
    }, 600);

    toast({
      title: t('projectDetail.navigatingToRoom'),
      description: t('projectDetail.showingRoomOnDrawing', { name: room.name }),
    });
  };

  const handleNavigateToRoomById = (roomId: string) => {
    const room = roomsData.find((r: { id: string }) => r.id === roomId);
    if (room) {
      handleNavigateToRoom(room);
    }
  };

  // Översikt's band (photos-kept-as-before-2026-12-15): the drawing, at a room, in 3D, or with Lägg in open.
  const handleOpenDrawing = (how: OpenDrawing) => {
    if (how.add) requestImport(how.add.link);
    if (how.view === '3d') {
      const shape = how.roomId ? useFloorMapStore.getState().shapes.find((s) => s.roomId === how.roomId && s.type === 'room') : undefined;
      useEditorUiStore.getState().setFocusRoomId(shape?.id ?? null);
      useFloorMapStore.getState().setViewMode('3d');
    }
    if (how.roomId && how.view !== '3d') return handleNavigateToRoomById(how.roomId);
    setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
    setActiveTab('spaceplanner');
    setActiveSubTab('floorplan');
  };

  // Handle placing an unplaced room on the floor plan
  const handlePlaceRoom = (room: { id: string; name: string }) => {
    const { setPendingRoomPlacement } = useFloorMapStore.getState();

    // Set the pending room placement
    setPendingRoomPlacement({
      roomId: room.id,
      roomName: room.name,
    });

    // Save current tab before navigating to floor planner
    setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });

    // Navigate to floor plan
    setActiveTab('spaceplanner');
    setActiveSubTab('floorplan');

    toast({
      title: t('projectDetail.placeRoom'),
      description: t('projectDetail.clickToPlaceRoom', { name: room.name }),
    });
  };

  // E3: place a room_items entry onto the floor plan. Arms object placement +
  // remembers which item to link once the object lands on the canvas.
  const handlePlaceRoomItem = (args: { itemId: string; roomId: string; subtype: string }) => {
    const { setPendingItemPlacement } = useFloorMapStore.getState();
    setPendingItemPlacement(args);

    setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
    setActiveTab('spaceplanner');
    setActiveSubTab('floorplan');

    toast({
      title: t('roomItems.placeOnPlan', 'Placera på ritning'),
      description: t('roomItems.clickToPlace', 'Klicka på ritningen för att placera objektet'),
    });
  };

  // A visitor's own sheet has no rooms in the project: its room list would show the demo flat's rooms.
  // Back to her drawing. (Before the early returns: a hook must run on every render.)
  useEffect(() => {
    if (isPublicDemoProject && activeTab === "spaceplanner" && activeSubTab === "rooms" && isOwnSheet()) setActiveSubTab("floorplan");
  }, [isPublicDemoProject, activeTab, activeSubTab]);

  // Show loading while auth or data is loading
  if (authLoading || loading || permissions.loading) {
    return <ProjectDetailSkeleton />;
  }

  if (!project) {
    return <ProjectUnavailable signedIn={!!user && !isGuest} />;
  }

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const isDemo = project ? isDemoProject(project.project_type) : false;
  const isPersonalDemo = isDemo && !isPublicDemoProject;
  // The visitor's own sheet in the demo's planner: hers, so it is "Min ritning", not the demo flat.
  const ownSheet = isPublicDemoProject && activeTab === "spaceplanner" && isOwnSheet();
  const projectStatus = normalizeStatus(effectiveProject?.status);

  // ── Skiva 1: folder drop on the project page ──────────────────────────────
  // Read-only surfaces (public demo, guests, view-only members) never offer it.
  const canIngestFolder =
    !!project?.id && !isPublicDemoProject && !isGuest && permissions.isOwner;

  const handleFolderDropped = (files: DroppedFile[]) => {
    setDroppedFiles(files);
    setDropChoiceOpen(true);
    analytics.capture(AnalyticsEvents.FOLDER_DROP_STARTED, {
      surface: 'project_detail',
      file_count: files.length,
    });
  };

  const handleDropChoice = (choice: DropTargetChoice) => {
    analytics.capture(AnalyticsEvents.FOLDER_DROP_ROUTED, {
      surface: 'project_detail',
      choice,
    });
    if (choice === 'planner') {
      useDrawingHandoff.getState().hand(droppedFiles.map((d) => ({ kind: 'file' as const, file: d.file, via: 'folder_drop' as const })));
      setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
      setActiveTab('spaceplanner');
      setActiveSubTab('floorplan');
    } else if (choice === 'renaida') {
      void runIngestIntoProject(droppedFiles.map((d) => d.file));
    } else {
      setBatchFiles(droppedFiles);
      setBatchOpen(true);
    }
  };

  /**
   * Skiva 4: read the folder headlessly, then hand the result to Renaida as a
   * proposal batch. Nothing is written until the user confirms in ConfirmDiff —
   * an existing project must never be mutated by a drag gesture alone.
   */
  const runIngestIntoProject = async (files: File[]) => {
    if (!project?.id || files.length === 0) return;
    setIngestBusy({ phase: 'read', done: 0, total: files.length });
    importFolderRef.current = importFolderName(new Date());
    try {
      // What the project already holds, fetched BEFORE reading anything. Files
      // it recognises are skipped whole — no extraction, no classification, no
      // parsing — which is the only saving that removes a call rather than
      // making it cheaper. Re-dropping a folder to add three files should cost
      // three files, not a hundred.
      const [alreadyImported, existingTaskKeys, existingPurchaseKeys, resumeContributions] =
        await Promise.all([
          loadImportedFingerprints(project.id),
          loadTaskKeys(project.id),
          loadPurchaseKeys(project.id),
          // Anything a previous, interrupted read got through. Dropping the
          // same folder again is then a comparison, not a re-read: those files
          // cost nothing and their results are folded in as they were.
          loadImportPartials(project.id),
        ]);

      if (resumeContributions.size > 0) {
        toast({
          title: t('renaidaFlow.folder.resuming', 'Fortsätter där läsningen avbröts'),
          description: t(
            'renaidaFlow.folder.resumingBody',
            '{{count}} filer var redan lästa och läses inte om.',
            { count: resumeContributions.size },
          ),
        });
      }

      const outcome = await ingestProjectFolder(files, emptyDraft(), i18n.language, {
        collectPurchases: true,
        isContractor: effectiveUserType === 'contractor',
        onProgress: (progress) => setIngestBusy(progress),
        alreadyImported,
        resumeContributions,
        // Journal each result as it lands: the tab can be discarded mid-read,
        // and every call paid for before that must stay paid for.
        onFileRead: (fileName, contribution) => {
          void saveImportPartial(project.id, fileName, contribution);
        },
      });

      const proposals = ingestOutcomeToProposals(
        outcome,
        {
          existingRooms: roomsData.map((r: { id: string; name: string }) => ({ id: r.id, name: r.name })),
          existingTaskKeys,
          existingPurchaseKeys,
        },
        {
          labelFor: (wt) => t(`intake.workType.${wt}`, wt),
          copy: {
            room: (name) => t('folderDrop.proposal.room', 'Lägg till rummet {{name}}', { name }),
            task: (title) => t('folderDrop.proposal.task', 'Lägg till arbetet {{title}}', { title }),
            purchase: (vendor, total) =>
              t('folderDrop.proposal.purchase', 'Bokför inköp från {{vendor}} ({{total}} kr)', {
                vendor,
                total: Math.round(total).toLocaleString('sv-SE'),
              }),
            sketch: (fileName, roomCount) =>
              t('folderDrop.proposal.sketch', 'Rita in ritningen {{file}} ({{count}} rum)', {
                file: fileName,
                count: roomCount,
              }),
            planName: (fileName) =>
              t('renaidaFlow.folder.drawingPlanName', 'Ritning – {{file}}', { file: fileName }),
          },
        },
      );

      // P4: papers about the HOME never entered the draft. Where they get FILED
      // is the one thing only the person can decide, so ask — but only when
      // there is an address to say yes to. Without one they ride along into
      // Files like everything else, and the toast says so.
      const candidates = outcome.propertyDocuments;
      if (candidates.length > 0 && propertyTarget) {
        setHomePapers(candidates);
      } else if (candidates.length > 0) {
        outcome.archiveFiles.push(
          ...candidates.map((c) => ({ file: c.file, category: 'other' as const })),
        );
      }

      // File the originals regardless of what the user accepts — the archive is
      // a separate promise from the data extraction (Skiva 2).
      //
      // And a promise that quietly breaks is worse than one never made: this
      // used to swallow every failure, so "the files are saved in Files" could
      // be said about files that were not. Count what actually landed.
      let archiveFailed = 0;
      /** file name → where it landed in Files, for the review preview. */
      const archivedPaths = new Map<string, string>();
      if (outcome.archiveFiles.length > 0) {
        try {
          const importFolder = importFolderRef.current;
          for (const cat of new Set(outcome.archiveFiles.map((a) => a.category))) {
            await ensureCategoryFolder(project.id, cat);
          }
          // Everything the reader could not place shares one dated folder
          // instead of scattering across the project's root.
          if (outcome.archiveFiles.some((a) => a.category === 'other')) {
            await ensureFolder(project.id, importFolder);
          }
          // Uploading 100 originals is minutes of its own. It used to run
          // silently after the reading finished, which is the gap that made
          // the drop look frozen right before the summary appeared.
          const total = outcome.archiveFiles.length;
          let done = 0;
          setIngestBusy({ phase: 'archive', done, total });
          const results = await Promise.all(
            outcome.archiveFiles.map(async (a) => {
              const path = await uploadToCategoryFolder(project.id, a.file, a.category, importFolder);
              done += 1;
              setIngestBusy({ phase: 'archive', done, total, fileName: a.file.name });
              // Keep the path: the review page previews the ORIGINAL, which is
              // the only way to check what the app thought it read.
              if (path) archivedPaths.set(a.file.name, path);
              return path;
            }),
          );
          archiveFailed = results.filter((r) => !r).length;
        } catch (e) {
          console.error('ProjectDetail: archiving dropped files failed', e);
          archiveFailed = outcome.archiveFiles.length;
        }
      }

      // Receipts and invoices that became purchases: filed now, not at
      // Genomför — so the photos exist outside this browser from the start.
      const receiptArchive = await archiveReceiptAttachments(
        project.id,
        proposals,
        importFolderRef.current,
        (done, total, fileName) => setIngestBusy({ phase: 'archive', done, total, fileName }),
      );
      receiptArchive.archived.forEach((path, name) => archivedPaths.set(name, path));
      archiveFailed += receiptArchive.failed;

      // Nothing silent: a file that changed nothing still gets named.
      const inertNotes: string[] = [];
      if (archiveFailed > 0) {
        inertNotes.push(
          t('folderDrop.archiveFailed', {
            count: archiveFailed,
            defaultValue: '{{count}} filer kunde inte sparas i Filer — släpp dem igen eller ladda upp dem manuellt.',
          }),
        );
      }
      // A HEIC the browser could not decode is NOT "understood nothing" — it is
      // a format problem the person can act on, and saying which is the whole
      // difference between a bad photo and an unopened one.
      if (outcome.heicFailedCount > 0) {
        inertNotes.push(
          t('folderDrop.heicFailed', {
            count: outcome.heicFailedCount,
            defaultValue:
              '{{count}} iPhone-bilder kunde inte öppnas av din webbläsare — spara om dem som JPEG och släpp dem igen.',
          }),
        );
      }
      if (outcome.notUnderstoodCount > 0) {
        inertNotes.push(
          t('folderDrop.notUnderstoodFolder', {
            count: outcome.notUnderstoodCount,
            folder: importFolderRef.current.replace(/^\//, ''),
            defaultValue:
              '{{count}} filer visste jag inte vad de var — de ligger i {{folder}} och rör inget i projektet.',
          }),
        );
      }
      // A document cut off for length is the one case where a MISSING room and
      // an absent room look identical. Say which happened.
      if (outcome.truncatedDocCount > 0) {
        inertNotes.push(
          t('folderDrop.truncatedDocs', {
            count: outcome.truncatedDocCount,
            defaultValue:
              '{{count}} dokument var så långa att jag bara hann läsa början — kolla att inget rum saknas.',
          }),
        );
      }
      if (outcome.photosFiledCount > 0) {
        inertNotes.push(
          t('folderDrop.photosFiled', {
            count: outcome.photosFiledCount,
            defaultValue: '{{count}} bilder sparade i Filer utan att tolkas.',
          }),
        );
      }
      // A throttled upstream is not a verdict about the documents. Saying so is
      // the difference between "your receipts held nothing" and "try again".
      if (outcome.quotaExhausted) {
        // The only failure the person can act on, so it gets its own words.
        // "Try again in a moment" is worse than useless here.
        inertNotes.push(
          t(
            'folderDrop.quotaExhausted',
            'AI-krediterna är slut, så inget kunde läsas. Fyll på hos OpenAI och släpp mappen igen — filerna ligger kvar i Filer så länge.',
          ),
        );
      } else {
        if (outcome.classifyFailures > 0) {
          inertNotes.push(
            t('folderDrop.classifyFailed', {
              count: outcome.classifyFailures,
              defaultValue:
                '{{count}} bilder kunde inte läsas just nu (tjänsten var överbelastad) — släpp mappen igen om en stund, de redan lästa filerna kostar inget.',
            }),
          );
        }
        // The reads are the bigger half of a receipt batch's calls (110–220 of
        // them for 56 receipts, ceiling 400/h), and until now the ONLY phase
        // whose throttling was invisible: the row just said "Inget nytt".
        if (outcome.receiptReadFailures > 0) {
          inertNotes.push(
            t('folderDrop.receiptReadFailed', {
              count: outcome.receiptReadFailures,
              defaultValue:
                '{{count}} kvitton kunde inte läsas just nu (tjänsten var överbelastad) — släpp dem igen om en stund, de är sparade i Filer så länge.',
            }),
          );
        }
      }

      if (proposals.length === 0) {
        const throttled = outcome.classifyFailures > 0 || outcome.receiptReadFailures > 0;
        toast({
          title: outcome.quotaExhausted
            ? t('folderDrop.nothingFoundNoQuota', 'AI-krediterna är slut — filerna är sparade i Filer.')
            : throttled
            ? t(
                'folderDrop.nothingFoundThrottled',
                'Jag kom inte åt att läsa filerna — de är sparade i Filer så länge.',
              )
            : archiveFailed === outcome.archiveFiles.length && archiveFailed > 0
              ? t('folderDrop.nothingFoundNothingSaved', 'Jag hittade inget att lägga till, och filerna kunde inte sparas heller.')
              : t('folderDrop.nothingFound', 'Jag hittade inget att lägga till — filerna är sparade i Filer.'),
          description: inertNotes.length > 0 ? inertNotes.join(' ') : undefined,
          variant: archiveFailed > 0 || throttled ? 'destructive' : undefined,
        });
        return;
      }
      if (inertNotes.length > 0) {
        toast({ title: inertNotes.join(' ') });
      }

      // The cost rides along with the outcome, so "the import got cheaper" is a
      // curve rather than a claim. Without this the number lives only in the
      // moment the person happens to be looking at the review page.
      analytics.capture(AnalyticsEvents.FOLDER_INGEST_PROPOSED, {
        surface: 'project_detail',
        count: proposals.length,
        files_seen: outcome.filesSeen,
        files_skipped: outcome.alreadyImportedNames?.length ?? 0,
        truncated_docs: outcome.truncatedDocCount,
        ...modelCallProperties(outcome.modelCalls, outcome.filesRead),
      });
      // A whole folder is a reconciliation, not a checklist: it needs the room
      // it might duplicate, the file it came from, and somewhere to say "this
      // is the Badrum I already have". That does not fit the panel.
      const [plans, roomsForSession] = await Promise.all([
        loadPlansFromDB(project.id),
        supabase
          .from('rooms')
          .select('id, name, dimensions')
          .eq('project_id', project.id)
          .then(({ data }) => (data ?? []) as Array<{ id: string; name: string; dimensions: { area_sqm?: number } | null }>),
      ]);

      const planShapeCounts = await Promise.all(
        plans.map(async (plan) => ({
          id: plan.id,
          name: plan.name,
          hasShapes: (await loadShapesForPlan(plan.id)).length > 0,
        })),
      );

      const session = buildImportSession({
        projectId: project.id,
        outcome,
        proposals: receiptArchive.proposals,
        existingRooms: roomsForSession.map((r) => ({
          id: r.id,
          name: r.name,
          areaSqm: r.dimensions?.area_sqm ?? null,
        })),
        existingPlans: planShapeCounts,
        archivedPaths,
        importFolder: importFolderRef.current,
      });

      useRenaidaStore.getState().setImportSession(session);
      closedImportRef.current = false;
      // The review can sit unanswered for a long time, and a discarded tab
      // takes it with everything it cost. Journaled here, it comes back.
      void saveImportJournal(session, collectAttachments(session));
      // And on the server, where it survives the browser itself — the journal
      // is one profile's IndexedDB, which a storage sweep takes without asking.
      void saveImportRun(session, { folderLabel: importFolderRef.current }).then(() =>
        setRunsReloadKey((k) => k + 1),
      );
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', 'files');
        next.set('subtab', 'import');
        return next;
      });
    } catch (e) {
      console.error('ProjectDetail: folder ingest failed', e);
      toast({
        title: t('renaidaFlow.folder.failed', 'Kunde inte läsa mappen'),
        variant: "destructive",
      });
    } finally {
      setIngestBusy(null);
      setDroppedFiles([]);
    }
  };

  /**
   * "Put them on the address." The documents move to the home and touch nothing
   * else — no room, no task, no amount. Correctable there afterwards, like
   * every other paper on that address.
   */
  const handleHomePapersToProperty = async () => {
    if (!propertyTarget || homePapers.length === 0) return;
    setHomePapersSaving(true);
    let saved = 0;
    for (const candidate of homePapers) {
      const result = await uploadPropertyDocument({
        propertyId: propertyTarget.id,
        file: candidate.file,
        category: candidate.category,
      });
      if (result) saved += 1;
    }
    const failed = homePapers.length - saved;
    setHomePapersSaving(false);
    setHomePapers([]);
    toast({
      title: t('folderDrop.homePapers.saved', {
        count: saved,
        address: propertyTarget.name,
        defaultValue: '{{count}} dokument sparade på {{address}}',
      }),
      // A partial save is never left for the user to discover on their own.
      description:
        failed > 0
          ? t('folderDrop.homePapers.savedPartial', {
              count: failed,
              defaultValue: '{{count}} kunde inte sparas — de ligger kvar där de var.',
            })
          : undefined,
      variant: failed > 0 ? 'destructive' : undefined,
    });
  };

  /** "Keep them here." Filed in this drop's import folder, still not part of
   * the project. */
  const handleHomePapersKeep = async () => {
    if (!project?.id || homePapers.length === 0) {
      setHomePapers([]);
      return;
    }
    setHomePapersSaving(true);
    try {
      const importFolder = importFolderRef.current || importFolderName(new Date());
      await ensureFolder(project.id, importFolder);
      await Promise.all(
        homePapers.map((c) =>
          uploadToCategoryFolder(project.id, c.file, 'other', importFolder),
        ),
      );
    } catch (e) {
      console.error('ProjectDetail: filing home papers in the project failed', e);
    }
    const count = homePapers.length;
    setHomePapersSaving(false);
    setHomePapers([]);
    toast({
      title: t('folderDrop.homePapers.kept', {
        count,
        defaultValue: '{{count}} filer sparade i Filer under Övrigt.',
      }),
    });
  };

  const demoBannerContent = isPersonalDemo ? (
    <>
      <BookOpen className="h-4 w-4" />
      <span className="font-medium">Demo</span>
      <span className="text-primary-foreground/80">– {t("demoProject.description")}</span>
      {/* Owners have full edit on their personal demo — only badge actual view-only access */}
      {permissions.tasks === "view" && (
        <span className="ml-2 px-2 py-0.5 bg-primary-foreground/20 rounded text-xs font-medium">
          {t("common.viewOnly", "Endast visning")}
        </span>
      )}
    </>
  ) : null;

  return (
    <FolderDropZone
      onDropped={handleFolderDropped}
      // The v2 planner takes dropped drawings itself, where they are let go.
      disabled={activeTab === "files" || !canIngestFolder || (activeTab === "spaceplanner" && activeSubTab === "floorplan")}
      title={t('folderDrop.projectTitle', 'Släpp filerna här')}
      subtitle={t('folderDrop.projectSubtitle', 'Renaida läser dem — eller så sparar vi dem bara i Filer.')}
    >
    <div className={cn("bg-background md:pb-0", isHeaderVisible ? "pb-[calc(4rem+env(safe-area-inset-bottom))]" : "pb-0")}>
      {/* Unified Header - Hidden in Floor Plan edit mode */}
      {isHeaderVisible && (
        <div
          className={cn(
            "sticky top-0 z-50 transition-transform duration-200 will-change-transform",
            headerHidden ? "-translate-y-full" : "translate-y-0",
          )}
        >
        <AppHeader
          userName={isPublicDemoProject && !user ? t('guest.visitor', 'Visitor') : isGuest ? t('guest.guestUser', 'Guest') : profile?.name}
          userEmail={isPublicDemoProject && !user ? t('guest.publicDemo', 'Public demo') : isGuest ? t('guest.localMode', 'Local mode') : (profile?.email || user?.email)}
          avatarUrl={(!user || isGuest) ? undefined : profile?.avatar_url}
          onSignOut={(!user || isGuest) ? undefined : handleSignOut}
          isGuest={isGuest || (isPublicDemoProject && !user)}
          guestUserType={isGuest ? guestRole : null}
          onGuestRoleChange={isGuest ? handleGuestRoleChange : undefined}
        >
          {/* Navigation: back button + project name + tabs */}
          <div className="flex items-center gap-3 min-w-0 w-full">
            {/* Back button — always visible */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => navigate(user ? "/start" : "/")}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            {/* Project name — visible on xl+ screens where tabs have enough room */}
            {project?.name && (
              <ProjectSwitcher
                projectId={project.id}
                projectName={project.name}
                enabled={!!user && !isGuest}
                className="hidden xl:inline-flex shrink-0"
              />
            )}
            {(() => {
              const responsiveTabs: ResponsiveTabDefinition[] = [];

              // Kundvy — first tab for clients
              if (!isTabBlocked("sharing") && permissions.isClient) {
                responsiveTabs.push({
                  key: 'sharing-client',
                  label: t("nav.mobileNav.customerView", "My Project"),
                  active: activeTab === "sharing",
                  onClick: () => handleMenuSelect('sharing', 'sharing'),
                });
              }

              // Planering is a free-standing top-level tab only during the
              // planning/quote phase. Once the project is active it folds into
              // the Översikt dropdown (still one click away, less top clutter).
              const planningStandalone =
                !isTabBlocked("planning") && !permissions.isClient && isQuotePhase;
              const planningInOverview =
                !isTabBlocked("planning") && !permissions.isClient && !isQuotePhase;

              if (planningStandalone) {
                responsiveTabs.push({
                  key: 'planning',
                  label: t("projectDetail.planning", "Planering"),
                  active: activeTab === "planning",
                  onClick: () => handleMenuSelect('planning', 'planning'),
                });
              }

              if (!isTabBlocked("overview")) {
                const overviewItems = planningInOverview
                  ? [
                      { label: t("projectDetail.overview"), value: "overview" },
                      { label: t("projectDetail.planning", "Planering"), value: "planning" },
                    ]
                  : menuConfigs.overview;
                responsiveTabs.push({
                  key: 'overview',
                  label: t("projectDetail.overview"),
                  active:
                    activeTab === "overview" ||
                    (planningInOverview && activeTab === "planning"),
                  items: overviewItems,
                  onMainClick: () => handleMenuSelect('overview', 'overview'),
                  onSelect: (v) =>
                    v === "planning"
                      ? handleMenuSelect('planning', 'planning')
                      : handleMenuSelect('overview', v),
                  activeValue:
                    activeTab === "planning"
                      ? "planning"
                      : activeTab === "overview"
                        ? (activeSubTab || "overview")
                        : undefined,
                });
              }

              if (!isTabBlocked("tasks")) {
                responsiveTabs.push({
                  key: 'tasks',
                  label: t("projectDetail.tasks"),
                  active: activeTab === "tasks",
                  items: menuConfigs.tasks,
                  onMainClick: () => handleMenuSelect('tasks', 'tasks'),
                  onSelect: (v) => handleMenuSelect('tasks', v),
                  activeValue: activeTab === "tasks" ? "tasks" : undefined,
                });
              }

              if (!isTabBlocked("purchases")) {
                responsiveTabs.push({
                  key: 'purchases',
                  label: t('projectDetail.purchases'),
                  active: activeTab === "purchases",
                  items: menuConfigs.purchases,
                  onMainClick: () => handleMenuSelect('purchases', 'purchases'),
                  onSelect: (v) => handleMenuSelect('purchases', v),
                  activeValue: activeTab === "purchases" ? (activeSubTab || "purchases") : undefined,
                });
              }

              if (!isTabBlocked("budget")) {
                responsiveTabs.push({
                  key: 'budget',
                  label: t('common.budget'),
                  active: activeTab === "budget",
                  items: menuConfigs.budget,
                  onMainClick: () => handleMenuSelect('budget', 'budget'),
                  onSelect: (v) => handleMenuSelect('budget', v),
                  activeValue: activeTab === "budget" ? "budget" : undefined,
                });
              }

              if (permissions.timeTracking !== "none" && isTabEnabled("timetracking")) {
                responsiveTabs.push({
                  key: 'timetracking',
                  label: t('timeTracking.tabLabel'),
                  active: activeTab === "timetracking",
                  onClick: () => setActiveTab("timetracking"),
                });
              }

              if (!isTabBlocked("spaceplanner")) {
                responsiveTabs.push({
                  key: 'spaceplanner',
                  // Ritning, as on the phone: the word opens the drawing (beslut 27 okt; "Yta" led to the room list).
                  label: t('nav.mobileNav.drawing', 'Ritning'),
                  active: activeTab === "spaceplanner",
                  items: menuConfigs.spaceplanner,
                  onMainClick: () => handleMenuSelect('spaceplanner', 'floorplan'),
                  onSelect: (v) => handleMenuSelect('spaceplanner', v),
                  activeValue: activeTab === "spaceplanner" ? (activeSubTab || "rooms") : undefined,
                });
              }

              if (!isTabBlocked("files")) {
                responsiveTabs.push({
                  key: 'files',
                  label: t('projectDetail.files'),
                  active: activeTab === "files",
                  items: menuConfigs.files,
                  onMainClick: () => handleMenuSelect('files', 'files'),
                  onSelect: (v) => handleMenuSelect('files', v),
                  activeValue: activeTab === "files" ? "files" : undefined,
                });
              }

              if (!isTabBlocked("team")) {
                // Delning lives as a sub-item under Team for owners/proffs.
                // Clients keep their own top-level Kundvy entry (sharing-client).
                const showSharingInTeam =
                  !isTabBlocked("sharing") && !permissions.isClient;
                const teamItems = showSharingInTeam
                  ? [
                      { label: t('projectDetail.team'), value: 'team' },
                      { label: t('sharing.tabTitle', 'Sharing'), value: 'sharing' },
                    ]
                  : menuConfigs.team;
                responsiveTabs.push({
                  key: 'team',
                  label: t('projectDetail.team'),
                  active:
                    activeTab === "team" ||
                    (showSharingInTeam && activeTab === "sharing"),
                  items: teamItems,
                  onMainClick: () => handleMenuSelect('team', 'team'),
                  onSelect: (v) =>
                    v === 'sharing'
                      ? handleMenuSelect('sharing', 'sharing')
                      : handleMenuSelect('team', 'team'),
                  activeValue:
                    activeTab === "sharing"
                      ? "sharing"
                      : activeTab === "team"
                        ? (activeSubTab || "team")
                        : undefined,
                });
              }

              if (!isTabBlocked("inspections")) {
                responsiveTabs.push({
                  key: 'inspections',
                  label: t("inspections.tabLabel", "Kontroll"),
                  active: activeTab === "inspections",
                  onClick: () => setActiveTab("inspections"),
                });
              }

              return (
                <div className="hidden md:flex flex-1 min-w-0 items-center">
                  <ResponsiveTabBar tabs={responsiveTabs} />
                </div>
              );
            })()}
          </div>
        </AppHeader>
        {/* Public demo banner with role/phase stepper */}
        {isPublicDemoProject && (
          <DemoBanner
            role={demoPrefs.preferences.role}
            phase={demoPrefs.preferences.phase}
            onPhaseChange={demoPrefs.setPhase}
            onRoleChange={demoPrefs.setRole}
            infoText={demoPrefs.preferences.role === "homeowner"
              ? (activeTab === "sharing"
                ? t("demo.homeownerContext.customerView", "You are viewing the Client View — this is what you see when a builder invites you to follow your project.")
                : t("demo.homeownerContext.overview", "You are viewing your own project — this is how it looks when you manage a renovation yourself."))
              : undefined}
          />
        )}
        {/* Personal demo banner */}
        {isPersonalDemo && (
          <div className="bg-primary text-primary-foreground px-4 py-2.5 flex items-center justify-center gap-2 text-sm">
            {demoBannerContent}
          </div>
        )}
        </div>
      )}

      {/* Demo banner in floorplan mode — fixed below SpacePlannerTopBar */}
      {!isHeaderVisible && isPublicDemoProject && (
        <div className="fixed top-14 left-0 right-0 z-[59]">
          <DemoBanner
            role={demoPrefs.preferences.role}
            phase={demoPrefs.preferences.phase}
            onPhaseChange={demoPrefs.setPhase}
            onRoleChange={demoPrefs.setRole}
            onSaveDrawing={activeTab === "spaceplanner" && !isPhone ? () => setSaveDrawingOpen(true) : undefined}
            ownSheet={ownSheet}
          />
          <SaveDrawingDialog open={saveDrawingOpen} onOpenChange={setSaveDrawingOpen} />
        </div>
      )}
      {!isHeaderVisible && isPersonalDemo && (
        <div className="fixed top-14 left-0 right-0 z-[59] bg-primary text-primary-foreground px-4 py-2.5 flex items-center justify-center gap-2 text-sm">
          {demoBannerContent}
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>

        {/* Demo page guide — contextual onboarding modal for demo visitors. The visitor's own sheet
            gets none: its empty view already says "Rita ett rum, eller släpp en ritning här" (Carl 3 nov). */}
        {isPublicDemoProject && !user && demoPrefs.preferences.role && !ownSheet && (
          <DemoPageGuide pageKey={activeTab} role={demoPrefs.preferences.role} />
        )}

        <TabsContent value="overview" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("overview") ? null : activeSubTab === 'feed' ? (
            <div className="container py-4 md:py-8">
              <ProjectFeedTab projectId={project.id} onNavigateToEntity={handleFeedNavigate} />
            </div>
          ) : (
            <div className="container py-4 md:py-8">
              {showInvitedWelcome && (
                <Card className="mb-4 border-primary/20 bg-primary/5">
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <PartyPopper className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                      <div className="flex-1">
                        <p className="font-medium">{t("onboarding.invitedWelcome.title", "Welcome to your project!")}</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          {t("onboarding.invitedWelcome.description", "Here you can follow the progress, view photos, and communicate with your project team.")}
                        </p>
                      </div>
                      <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8" onClick={dismissInvitedWelcome}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
              <OverviewTab
                project={effectiveProject!}
                userType={effectiveUserType}
                isGuest={isGuest}
                isProjectOwner={permissions.isOwner}
                isPlanningContributor={permissions.isPlanningContributor}
                purchasesAccess={permissions.purchases}
                overviewAccess={permissions.overview}
                purchasesTabEnabled={!isTabBlocked("purchases")}
                onProjectUpdate={isGuest ? loadGuestData : loadData}
                onNavigateToEntity={handleFeedNavigate}
                onNavigateToPurchases={(materialId?: string) => {
                  setActiveTab('purchases');
                  setActiveSubTab(null);
                  if (materialId) setOpenEntityId(materialId);
                }}
                onNavigateToTasks={(taskId?: string) => {
                  setActiveTab('tasks');
                  setActiveSubTab(null);
                  if (taskId) setOpenEntityId(taskId);
                }}
                onNavigateToFeed={() => {
                  setActiveTab('overview');
                  setActiveSubTab('feed');
                }}
                onNavigateToBudget={() => {
                  setActiveTab('budget');
                  setActiveSubTab(null);
                }}
                onNavigateToFiles={() => {
                  setActiveTab('files');
                  setActiveSubTab(null);
                }}
                onNavigateToRoom={handleNavigateToRoomById}
                onOpenDrawing={isTabBlocked("spaceplanner") ? undefined : handleOpenDrawing}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="spaceplanner" className="m-0 h-screen">
          <ErrorBoundary>
          {isGuest ? (
            <GuestPlannerGate />
          ) : isTabBlocked("spaceplanner") ? (
            <NoAccessPlaceholder />
          ) : (
            <>
              {activeSubTab === 'floorplan' && (
                <SpacePlannerTab
                  projectId={project.id}
                  projectName={ownSheet ? t("guestSheet.name", "Min ritning") : project.name}
                  onBack={() => {
                    // Her own sheet sits on the example's address; behind it lies the example, not hers (ux-rond 13 nov).
                    if (ownSheet) {
                      navigate("/");
                      return;
                    }
                    // Restore previous tab (where user was before entering floor
                    // planner) — atomically, or the URL sync bounces us back here
                    navigateToTab(previousTab.tab, previousTab.subTab);
                  }}
                  backLabel={previousTab.label}
                  isReadOnly={permissions.spacePlanner === 'view'}
                  isDemo={isDemo}
                />
              )}
              {(!activeSubTab || activeSubTab === 'rooms') && (
                <div className="container py-4 md:py-8">
                  <h2 className="text-2xl font-bold mb-4">{t('projectDetail.roomManagement')}</h2>
                  <p className="text-muted-foreground mb-6">{t('projectDetail.roomManagementDescription')}</p>
                  {roomsLoading ? (
                    <div className="flex items-center justify-center h-64">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : USE_ROOMS_LIST_V2 ? (
                    <RoomsListV2
                      projectId={project.id}
                      rooms={roomsData}
                      onRoomClick={handleRoomClick}
                      onAddRoom={handleAddRoom}
                      onDeleteRoom={handleDeleteRoom}
                      onNavigateToRoom={handleNavigateToRoom}
                      onPlaceRoom={handlePlaceRoom}
                      onRoomUpdated={handleRoomDeleted}
                    />
                  ) : (
                    <RoomsList
                      projectId={project.id}
                      rooms={roomsData}
                      onRoomClick={handleRoomClick}
                      onAddRoom={handleAddRoom}
                      onDeleteRoom={handleDeleteRoom}
                      onRoomDeleted={handleRoomDeleted}
                      onNavigateToRoom={handleNavigateToRoom}
                      onPlaceRoom={handlePlaceRoom}
                    />
                  )}
                </div>
              )}
            </>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="files" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("files") ? (
            <NoAccessPlaceholder />
          ) : importSession && activeSubTab === 'import' ? (
            // A dropped folder is being reconciled — the review takes over the
            // Files tab until it is applied or closed.
            <ImportReviewPage
              session={importSession}
              applying={applyingImport}
              onChange={(next) => useRenaidaStore.getState().setImportSession(next)}
              onCancel={handleCancelImport}
              onApply={handleApplyImport}
            />
          ) : activeSubTab === 'imports' ? (
            // The history: every reading this project has had, and its verdict.
            <ImportRunsPage
              projectId={project.id}
              onOpen={handleOpenRun}
              onDiscarded={(runId) => {
                if (recoverableImport?.session.runId === runId) setRecoverableImport(null);
              }}
              onBack={() => {
                setActiveSubTab(null);
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.delete('subtab');
                  return next;
                });
              }}
            />
          ) : (
            <>
            <ProjectFilesTab
              projectId={project.id}
              projectName={project.name}
              importTile={
                waitingRun ? (
                  <ImportReviewTile
                    run={waitingRun}
                    opening={openingRun}
                    onOpen={openWaitingRun}
                    onShowHistory={showImportHistory}
                    onDiscard={permissions.isOwner ? discardWaitingRun : undefined}
                  />
                ) : undefined
              }
              onShowImports={importRuns.length > 0 ? showImportHistory : undefined}
              isDemo={isDemo}
              onShowRoomPhotos={
                isTabBlocked("spaceplanner") || isSubTabBlocked("spaceplanner", "rooms")
                  ? undefined
                  : () => navigateToTab("spaceplanner", "rooms")
              }
              filesAccess={permissions.files as "none" | "view" | "upload" | "edit"}
              onNavigateToFloorPlan={() => {
                // Save current tab before navigating to floor planner
                setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
                setActiveTab('spaceplanner');
                setActiveSubTab('floorplan');
              }}
              onUseAsBackground={handleUseAsBackground}
            />
            </>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="tasks" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("tasks") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container pt-4 md:pt-8 pb-24 md:pb-8">
              <TasksTab
                projectId={project.id}
                forCustomer={permissions.isClient}
                projectName={project.name}
                projectStatus={effectiveProject?.status}
                tasksScope={permissions.tasksScope as 'all' | 'assigned'}
                tasksAccess={permissions.tasks as 'none' | 'view' | 'edit'}
                openEntityId={activeTab === "tasks" ? openEntityId : null}
                onEntityOpened={() => setOpenEntityId(null)}
                onNavigateToRoom={handleNavigateToRoomById}
                onOpenRoomDetails={(roomId) => {
                  const room = roomsData.find((r: { id: string }) => r.id === roomId);
                  if (room) handleRoomClick(room);
                }}
                showTimeline={permissions.timeline !== 'none'}
                userType={effectiveUserType}
                currency={project?.currency}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="purchases" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("purchases") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              <PurchaseRequestsTab projectId={project.id} openEntityId={activeTab === "purchases" ? openEntityId : null} onEntityOpened={() => setOpenEntityId(null)} currency={project?.currency} onNavigateTab={(tab) => navigateToTab(tab)} />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="budget" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("budget") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              <BudgetTab
                projectId={project.id}
                currency={project?.currency}
                isReadOnly={permissions.budget === "view" || isDemoHomeowner}
                readOnlyReader={permissions.isClient || isDemoHomeowner ? "customer" : "firm"}
                userType={effectiveUserType}
                country={project?.country}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="timetracking" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("timetracking") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              <TimeTrackingTab
                projectId={project.id}
                isReadOnly={permissions.timeTracking === "view"}
                userType={effectiveUserType}
                openEntityId={openEntityId}
                onEntityOpened={() => setOpenEntityId(null)}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="table" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("table") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              <UnifiedTableTab
                projectId={project.id}
                currency={project?.currency}
                isReadOnly={permissions.budget === "view"}
                userType={effectiveUserType}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="planning" className="m-0">
          <ErrorBoundary>
          {isTabBlocked("planning") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              {/* Role split (mirrors OverviewTab.planningSection):
                  - Homeowner project-owner OR planning contributor → wizard + estimate-friendly view
                  - Everyone else (contractor, project manager, RFQ builder) → task/room tables with "Create quote" CTA */}
              {((effectiveUserType === "homeowner" && permissions.isOwner) || permissions.isPlanningContributor) ? (
                <HomeownerPlanningView
                  projectId={project.id}
                  projectName={project.name}
                  projectAddress={project.address}
                  currency={project.currency}
                  onActivate={permissions.isPlanningContributor ? undefined : () => {
                    // Activation = the project's big moment: land on the new
                    // Översikt instead of staying on the now-locked Planering
                    (isGuest ? loadGuestData : loadData)();
                    navigateToTab("overview");
                  }}
                  contributorMode={permissions.isPlanningContributor}
                  locked={!isQuotePhase}
                  canOpenPurchases={!isTabBlocked("purchases")}
                  onNavigateTab={(tab) => navigateToTab(tab)}
                />
              ) : (
                <div className="space-y-6">
                  <PlanningTaskList
                    projectId={project.id}
                    currency={project.currency}
                    isHomeowner={false}
                    onCreateQuote={() => setQuoteDialogOpen(true)}
                    onActivateProject={() => {
                      (isGuest ? loadGuestData : loadData)();
                      navigateToTab("overview"); // land on Översikt after activation
                    }}
                    locked={!isQuotePhase}
                    roomsVersion={roomsVersion}
                  />
                  <PlanningRoomList
                    projectId={project.id}
                    locked={!isQuotePhase}
                    onRoomChange={() => setRoomsVersion((v) => v + 1)}
                  />
                  <CreateQuoteDialog
                    projectId={project.id}
                    open={quoteDialogOpen}
                    onOpenChange={setQuoteDialogOpen}
                  />
                </div>
              )}
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="sharing" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("sharing") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              {!permissions.isClient && (
                <TeamSharingSwitcher
                  active="sharing"
                  onChange={(v) => handleMenuSelect(v, v)}
                />
              )}
              <SharingTab
                projectId={project.id}
                projectName={project.name}
                projectStartDate={project.start_date}
                projectFinishDate={project.finish_goal_date}
                currency={project.currency}
                userType={effectiveUserType}
                address={project.address}
                description={project.description}
                status={project.status}
                contractValue={
                  permissions.isClient || economyTabAllowed
                    ? project.contract_value
                    : null
                }
                coverImageUrl={project.cover_image_url}
                isClient={permissions.isClient}
                onOpenTask={(taskId) => {
                  setActiveTab("tasks");
                  setActiveSubTab(null);
                  setOpenEntityId(taskId);
                }}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="chat" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("chat") ? (
            <NoAccessPlaceholder />
          ) : (
            <div className="container py-4 md:py-8">
              <ProjectChatSection
                projectId={project.id}
                userType={effectiveUserType}
                onNavigateToEntity={handleFeedNavigate}
              />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="team" className="m-0 pb-8">
          <ErrorBoundary>
          {isTabBlocked("team") || isGuest ? (
            isGuest ? (
              <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center text-center">
                <Lock className="h-12 w-12 text-muted-foreground mb-4" />
                <h2 className="text-xl font-semibold mb-2">{t('guest.featureDisabled', 'This feature requires an account')}</h2>
                <p className="text-muted-foreground mb-4">{t('guest.teamFeatureDescription', 'Sign in to invite team members and collaborate on your project.')}</p>
                <Button onClick={() => navigate("/auth")}>
                  {t('common.signIn')}
                </Button>
              </div>
            ) : (
              <NoAccessPlaceholder />
            )
          ) : (
            <div className="container pt-4 md:pt-8 pb-24 md:pb-8">
              {!permissions.isClient && (
                <TeamSharingSwitcher
                  active="team"
                  onChange={(v) => handleMenuSelect(v, v)}
                />
              )}
              <TeamManagement projectId={project.id} isOwner={permissions.isOwner} canManageTeam={permissions.isOwner || permissions.teams === "invite"} />
            </div>
          )}
          </ErrorBoundary>
        </TabsContent>

        <TabsContent value="inspections" className="m-0 pb-8">
          {!isTabBlocked("inspections") ? (
            <div className="container py-4 md:py-8">
              <InspectionsTab projectId={project.id} rooms={roomsData} />
            </div>
          ) : (
            <NoAccessPlaceholder />
          )}
        </TabsContent>
      </Tabs>

      {/* Room Detail Dialog */}
      <RoomDetailDialog
        room={selectedRoom}
        projectId={project.id}
        open={showRoomDialog}
        onOpenChange={setShowRoomDialog}
        onRoomUpdated={handleRoomUpdated}
        showPinterest={effectiveUserType === "homeowner"}
        onPlaceItemOnPlan={handlePlaceRoomItem}
      />

      {/* Create Room Dialog */}
      <RoomDetailDialog
        room={null}
        projectId={project.id}
        open={showCreateRoomDialog}
        onOpenChange={setShowCreateRoomDialog}
        onRoomUpdated={handleRoomCreated}
        isCreateMode={true}
        showPinterest={effectiveUserType === "homeowner"}
      />

      {isHeaderVisible && (
        <MobileBottomNav
          activeTab={activeTab}
          activeSubTab={activeSubTab}
          onTabChange={(tab, subTab) => {
            // Save where we came from before entering the floor planner so its
            // Tillbaka button can restore it (desktop's handleMenuSelect already
            // does this; mobile previously always fell back to Översikt)
            if (tab === "spaceplanner" && activeTab !== "spaceplanner") {
              setPreviousTab({ tab: activeTab, subTab: activeSubTab, label: getTabLabelKey(activeTab) });
            }
            navigateToTab(tab, subTab ?? null);
          }}
          isTabBlocked={isTabBlocked}
          isQuotePhase={isQuotePhase}
          userRole={
            permissions.isOwner
              ? "owner"
              : permissions.isClient
                ? "client"
                : permissions.tasks === "edit" || permissions.spacePlanner === "edit"
                  ? "editor"
                  : "viewer"
          }
        />
      )}

      {/* Demo role selection modal */}
      <DemoRoleModal
        open={showDemoRoleModal}
        onComplete={(role, language) => {
          demoPrefs.setRole(role);
          demoPrefs.setLanguage(language);
          setShowDemoRoleModal(false);
          if (role === "homeowner") {
            setActiveTab("sharing");
          } else {
            setActiveTab("overview");
          }
        }}
        onDismiss={() => {
          // Default to contractor experience if dismissed without choosing
          demoPrefs.setRole("contractor");
          setShowDemoRoleModal(false);
        }}
      />

      {/* Skiva 4: reading a dropped folder blocks nothing, but it must not look
          like nothing is happening — it can take minutes. */}
      {ingestBusy && <IngestProgressPanel progress={ingestBusy} variant="floating" />}

      {/* An import the tab died on. Offered on the way back in, so a reading
          that was paid for is never silently thrown away. */}
      {recoverableImport && !ingestBusy && (
        <div className="fixed bottom-4 left-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border bg-background p-4 shadow-lg">
          <p className="text-sm font-medium">
            {t('importReview.recovered.title', 'Du har en oavslutad import')}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              'importReview.recovered.body',
              '{{files}} filer lästa, {{changes}} ändringar att granska. Sidan laddades om innan du hann godkänna.',
              {
                files: recoverableImport.session.outcome.filesRead,
                changes: recoverableImport.session.proposals.length,
              },
            )}
            {/* `attachmentsDropped` alone stopped being enough once the journal
                started being re-saved during review: a run opened from the
                server in ANOTHER browser now writes a journal row with no
                blobs at all, and that row is not "dropped for size" — it never
                had them. Asking the registry is the answer that is true either
                way. */}
            {recoverableImport.attachmentsDropped
              ? ` ${t('importReview.recovered.someImagesLost', 'Några kvittobilder kunde inte sparas och behöver skannas om.')}`
              : !receiptImagesAreLocal(recoverableImport.session)
                ? ` ${t('importReview.recovered.noImagesHere', 'Kvittobilderna finns inte i den här webbläsaren — siffrorna är kvar, men du kan inte jämföra mot fotot.')}`
                : ''}
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={handleResumeImport}>
              {t('importReview.recovered.open', 'Öppna granskningen')}
            </Button>
            <Button size="sm" variant="ghost" onClick={handleDiscardRecoverableImport}>
              {t('importReview.recovered.discard', 'Kasta')}
            </Button>
          </div>
        </div>
      )}

      {/* Skiva 1: folder dropped on the project page → read it or file it. */}
      {/* P4: mixed folder — the one question the engine cannot answer. */}
      <HomePapersFoundDialog
        candidates={homePapers}
        propertyName={propertyTarget?.name ?? ''}
        open={homePapers.length > 0}
        onOpenChange={(open) => { if (!open && !homePapersSaving) void handleHomePapersKeep(); }}
        onPutOnProperty={() => void handleHomePapersToProperty()}
        onKeepInProject={() => void handleHomePapersKeep()}
        saving={homePapersSaving}
      />

      <DropTargetChoiceDialog
        open={dropChoiceOpen}
        onOpenChange={(o) => { setDropChoiceOpen(o); if (!o) setDroppedFiles([]); }}
        fileCount={droppedFiles.length}
        onChoose={handleDropChoice}
        offerPlanner={
          droppedFiles.length > 0 && droppedFiles.length <= MAX_PLANNER_DROP &&
          droppedFiles.every((d) => isDrawingFile(d.file)) && !isPhone
        }
      />
      {project?.id && batchFiles.length > 0 && (
        <BatchSmartUploadDialog
          open={batchOpen}
          onOpenChange={(o) => { setBatchOpen(o); if (!o) { setBatchFiles([]); setDroppedFiles([]); } }}
          files={batchFiles}
          projectId={project.id}
          currentFolder=""
          onComplete={() => { setBatchOpen(false); setBatchFiles([]); }}
        />
      )}
    </div>
    </FolderDropZone>
  );
};

export default ProjectDetail;
