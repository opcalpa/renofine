import { useSetLanguage } from '@/hooks/useSetLanguage';
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus, Layers, Sparkles, Trash2, Pencil, Copy, Pin, PinOff, MoreVertical, Home, User, LogOut, Globe, LayoutDashboard, CheckSquare, ShoppingCart, Users, Eye, History, FileDown, FileText, Keyboard, Calculator } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useFloorMapStore } from "./store";
import { useState, useEffect, type ReactNode } from "react";
import { MoodboardDialog } from "./moodboard/MoodboardDialog";
import { ProposalsPill } from "./editor/proposals/ProposalReview";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { createPlanInDB, deletePlanFromDB, loadShapesForPlan, pinnedFirst, pinPlan, saveShapesForPlan, updatePlanInDB } from "./utils/plans";
import { copyPlanShapes } from "./editor/core/planCopy";
import { writesToProject } from "./editor/sync/projectWrites";
import { useVersionsStore } from "./editor/versions/versionsStore";
import { ViewMenu } from "./editor/ViewMenu";
import { InstructionsToggle } from "./editor/instructions/InstructionsToggle";
import { ShareMenu } from "./share/ShareMenu";
import { useIsMobile } from "@/hooks/use-mobile";
import { activeSheet } from "./editor/sheets";
import { useEditorUiStore } from "./editor/state/uiStore";
import { InheritPlanSection } from "./InheritPlanSection";
import { PlannerViewSwitch } from "./PlannerViewSwitch";
import type { FloorMapPlan } from "./types";
import { explainNeedsAccount } from '@/lib/needsAccount';
import { isPlannerHome } from './editor/sync/plannerHomeEvents';
import { isOwnSheet } from './editor/sync/demoDraft';
import { PUBLIC_DEMO_PROJECT_ID } from '@/constants/publicDemo';

interface SpacePlannerTopBarProps {
  projectId: string;
  projectName?: string;
  onBack?: () => void;
  backLabel?: string;
  isReadOnly?: boolean;
  /** A visitor through a shared link: no menu into the project, no way back into it, the home's name always shown. */
  isGuest?: boolean;
  /** The link visitor's few words at the right ("Ändra på datorn" on a phone). */
  guestAside?: ReactNode;
  /** The owner's planner: what people with the link changed waits here ("Anna har ändrat 3 saker"). */
  reviewsProposals?: boolean;
}

export const SpacePlannerTopBar = ({ projectId, projectName, onBack, backLabel, isReadOnly, isGuest, guestAside, reviewsProposals }: SpacePlannerTopBarProps) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [currentLanguage, setCurrentLanguage] = useState(i18n.language || 'sv');

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const setLanguage = useSetLanguage();
  const handleLanguageChange = (lang: string) => {
    void setLanguage(lang);
    setCurrentLanguage(lang);
  };
  const {
    viewMode,
    setViewMode,
    plans,
    currentPlanId,
    setCurrentPlanId,
    addPlan,
    updatePlan,
    deletePlan,
    shapes,
  } = useFloorMapStore();
  const isPhone = useIsMobile();
  const [showNewPlanDialog, setShowNewPlanDialog] = useState(false);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [planToDelete, setPlanToDelete] = useState<string | null>(null);
  const [planToRename, setPlanToRename] = useState<string | null>(null);
  const [renamePlanName, setRenamePlanName] = useState("");

  // No auto-hide - always visible for better UX
  // This matches industry standard design tools (Figma, Canva, etc.)

  const handleCreateNewPlan = async () => {
    if (!newPlanName.trim()) {
      toast({
        title: t('floormap.nameRequired', 'Name required'),
        description: t('floormap.enterPlanName', 'Enter a name for the new plan'),
        variant: "destructive",
      });
      return;
    }

    // The example has one plan: say so instead of a red "Kunde inte skapa" (blind review 22 okt).
    if (isPlannerHome()) {
      setShowNewPlanDialog(false);
      explainNeedsAccount();
      return;
    }

    try {
      // Create plan in database
      const newPlan = await createPlanInDB(projectId, newPlanName.trim());
      
      if (!newPlan) {
        throw new Error(t('floormap.couldNotCreatePlan', 'Could not create plan'));
      }

      // Add to store
      addPlan(newPlan);
      setCurrentPlanId(newPlan.id);
      setShowNewPlanDialog(false);
      setNewPlanName("");
      setNewPlanDescription("");

      toast({
        title: t('floormap.newPlanCreated', 'New plan created!'),
        description: t('floormap.planCreatedDescription', { name: newPlan.name, defaultValue: `"${newPlan.name}" has been created and is now active` }),
      });
    } catch (error: unknown) {
      console.error('Error creating plan:', error);
      toast({
        title: t('floormap.errorCreating', 'Error creating plan'),
        description: error.message || t('floormap.couldNotCreatePlan', 'Could not create plan'),
        variant: "destructive",
      });
    }
  };

  /**
   * A plan copied from an earlier renovation at this address (S6). The rows are
   * already written, so this only has to put it in the store and switch to it —
   * selecting the plan is what makes the canvas load its shapes.
   */
  const handleInheritedPlan = (plan: FloorMapPlan) => {
    addPlan(plan);
    setCurrentPlanId(plan.id);
    setShowNewPlanDialog(false);
    setNewPlanName("");
    setNewPlanDescription("");

    toast({
      title: t('floormap.inherit.copied', 'Ritningen är kopierad'),
      description: t('floormap.inherit.copiedDescription', {
        name: plan.name,
        defaultValue: `"${plan.name}" är nu din egen plan i det här projektet`,
      }),
    });
  };

  /** Pin a plan: it stands first in the menu and opens first, for everyone in the project. A second click unpins. */
  const [pinningPlanId, setPinningPlanId] = useState<string | null>(null);
  const handleTogglePin = async (plan: FloorMapPlan) => {
    if (pinningPlanId) return;
    if (isPlannerHome() || !writesToProject()) {
      explainNeedsAccount();
      return;
    }
    const pin = !plan.isDefault;
    setPinningPlanId(plan.id);
    const ok = await pinPlan(projectId, pin ? plan.id : null);
    setPinningPlanId(null);
    if (!ok) return;
    const store = useFloorMapStore.getState();
    store.setPlans(pinnedFirst(store.plans.map((p) => ({ ...p, isDefault: pin && p.id === plan.id }))));
    toast({
      title: pin
        ? t('floormap.planPin.pinned', { name: plan.name, defaultValue: `"${plan.name}" ligger överst och öppnas först` })
        : t('floormap.planPin.unpinned', { name: plan.name, defaultValue: `"${plan.name}" är inte fäst längre` }),
    });
  };

  /** "Skapa en kopia": the whole drawing on a new plan, opened at once. It draws and never touches the project (planCopy.ts). */
  const [copyingPlanId, setCopyingPlanId] = useState<string | null>(null);
  const handleCopyPlan = async (plan: FloorMapPlan) => {
    if (copyingPlanId) return;
    if (isPlannerHome() || !writesToProject()) {
      explainNeedsAccount();
      return;
    }
    setCopyingPlanId(plan.id);
    try {
      const store = useFloorMapStore.getState();
      // The open plan as it stands, edits not yet saved included.
      const source = plan.id === store.currentPlanId ? store.shapes.filter((s) => !s.planId || s.planId === plan.id) : await loadShapesForPlan(plan.id);
      // A second copy is "kopia 2", never a second plan with the same name.
      const first = t('floormap.planCopy.name', { name: plan.name, defaultValue: `${plan.name} – kopia` });
      const taken = new Set(useFloorMapStore.getState().plans.map((p) => p.name));
      let name = first;
      for (let n = 2; taken.has(name); n++) name = `${first} ${n}`;
      const created = await createPlanInDB(projectId, name, { quiet: true, viewSettings: plan.viewSettings });
      if (!created) return;
      const saved = await saveShapesForPlan(created.id, copyPlanShapes(source, created.id));
      addPlan(created);
      setCurrentPlanId(created.id);
      if (!saved) {
        toast({ title: t('floormap.planCopy.failed', 'Kopian skapades men ritningen kunde inte sparas i den'), variant: "destructive" });
        return;
      }
      toast({
        title: t('floormap.planCopy.done', { name, defaultValue: `"${name}" är skapad och öppen` }),
        description: t('floormap.planCopy.doneHint', 'Kopian räknas inte i projektet: rum, arbeten, inköp och budget är orörda. Ett rum i kopian blir ett eget rum när du väljer det i rummets meny.'),
      });
    } finally {
      setCopyingPlanId(null);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    // Prevent deleting if it's the last plan
    if (plans.length <= 1) {
      toast({
        title: t('floormap.cannotDelete', 'Cannot delete'),
        description: t('floormap.mustHaveOnePlan', 'You must have at least one plan. Create a new one before deleting this.'),
        variant: "destructive",
      });
      return;
    }

    try {
      // Delete from database
      const success = await deletePlanFromDB(planId);
      
      if (!success) {
        throw new Error(t('floormap.couldNotDeletePlan', 'Could not delete plan from database'));
      }

      // If we're deleting the current plan, switch to another one
      if (currentPlanId === planId) {
        const otherPlan = plans.find(p => p.id !== planId);
        if (otherPlan) {
          setCurrentPlanId(otherPlan.id);
        }
      }

      // Remove from store
      deletePlan(planId);
      setPlanToDelete(null);

      const deletedPlan = plans.find(p => p.id === planId);
      toast({
        title: t('floormap.planDeleted', 'Plan deleted'),
        description: t('floormap.planDeletedDescription', { name: deletedPlan?.name, defaultValue: `"${deletedPlan?.name}" has been deleted` }),
      });
    } catch (error: unknown) {
      console.error('Error deleting plan:', error);
      toast({
        title: t('floormap.errorDeleting', 'Error deleting plan'),
        description: error.message || t('floormap.couldNotDeletePlan', 'Could not delete plan from database'),
        variant: "destructive",
      });
    }
  };

  const handleRenamePlan = async () => {
    if (!planToRename || !renamePlanName.trim()) return;

    const trimmedName = renamePlanName.trim();
    const plan = plans.find(p => p.id === planToRename);
    if (!plan || plan.name === trimmedName) {
      setPlanToRename(null);
      return;
    }

    try {
      const success = await updatePlanInDB(planToRename, { name: trimmedName });
      if (!success) throw new Error(t('floormap.couldNotRenamePlan', 'Could not rename plan'));

      updatePlan(planToRename, { name: trimmedName });
      setPlanToRename(null);
      setRenamePlanName("");

      toast({
        title: t('floormap.planRenamed', 'Plan renamed'),
        description: t('floormap.planRenamedDescription', { name: trimmedName, defaultValue: `Plan renamed to "${trimmedName}"` }),
      });
    } catch (error: unknown) {
      console.error('Error renaming plan:', error);
      toast({
        title: t('floormap.errorRenaming', 'Error renaming plan'),
        description: error instanceof Error ? error.message : t('floormap.couldNotRenamePlan', 'Could not rename plan'),
        variant: "destructive",
      });
    }
  };

  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const currentPlan = plans.find(p => p.id === currentPlanId);
  // The wall view's room and wall, so Plan · Vägg · 3D up here leaves it the way its own switch used to.
  const wallViewLooking = useEditorUiStore((s) => s.wallViewLooking);
  // A visitor's own sheet lives in this browser and has no rooms in the project, so it has no room pages to link to.
  const hasRoomPages = !(projectId === PUBLIC_DEMO_PROJECT_ID && isOwnSheet());

  return (
    <header className="h-14 border-b border-border bg-card/95 backdrop-blur-md fixed top-0 left-0 right-0 z-[60] flex items-center px-2 md:px-4 gap-1 md:gap-4 shadow-sm">
      {/* Main Menu (3 dots): the project's pages, none of them a link visitor's. */}
      {!isGuest && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={t('floormap.mainMenu', 'Meny')} data-testid="planner-main-menu">
            <MoreVertical className="h-5 w-5" />
          </Button>
        </DropdownMenuTrigger>
        {/* z above the demo banner (z-[59]), which hid the first rows */}
        <DropdownMenuContent align="start" className="z-[70] w-64">
          {/* Where someone looks for "print" or "export" first (blind review 22 okt). */}
          {/* The sheet on screen is the sheet on paper: Golv in Visa exports Golv. */}
          <DropdownMenuItem
            onClick={() => {
              const shown = activeSheet(useFloorMapStore.getState().projectSettings);
              useEditorUiStore.getState().setDrawingSheet({ kind: shown && shown.id !== 'all' ? shown.id : 'plan' });
            }}
            className="cursor-pointer"
            data-testid="menu-export-drawing"
          >
            <FileDown className="mr-2 h-4 w-4" />
            <span>{t('drawingSheet.menuExport', 'Skriv ut eller spara som PDF-ritning')}</span>
          </DropdownMenuItem>
          {/* A count of the whole plan, to copy into a quote: beside the PDF, where the blind review looked for it (4 nov). */}
          <DropdownMenuItem onClick={() => useEditorUiStore.getState().setPlanTakeoffOpen(true)} className="cursor-pointer" data-testid="menu-takeoff">
            <Calculator className="mr-2 h-4 w-4" />
            <span>{t('planTakeoff.open', 'Mängder för hela planen')}</span>
          </DropdownMenuItem>
          {/* Leaves the drawing for the rooms' own pages: a way out, not part of the drawing's bar (avskalning 31 okt). */}
          {hasRoomPages && (
            <DropdownMenuItem
              onClick={() => {
                window.location.href = `/projects/${projectId}?tab=spaceplanner&subtab=rooms`;
              }}
              className="cursor-pointer"
              data-testid="room-description-link"
            >
              <FileText className="mr-2 h-4 w-4" />
              <span>{t('floormap.roomDescriptionMenu', 'Alla rum (öppnar rumssidan)')}</span>
            </DropdownMenuItem>
          )}
          {/* Keys and a mouse: nothing to show on a phone. The ? key opens it too. */}
          <DropdownMenuItem
            onClick={() => useEditorUiStore.getState().setShortcutsOpen(true)}
            className="cursor-pointer max-md:hidden"
            data-testid="menu-shortcuts"
          >
            <Keyboard className="mr-2 h-4 w-4" />
            <span className="flex-1">{t('floormap.keyboardShortcuts', 'Kortkommandon')}</span>
            <kbd className="rounded border bg-gray-50 px-1.5 font-mono text-[11px]">?</kbd>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {/* Project Navigation */}
          <DropdownMenuLabel>{projectName || t('Project')}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => navigate(`/projects/${projectId}`)} className="cursor-pointer">
            <LayoutDashboard className="mr-2 h-4 w-4" />
            <span>{t('projectDetail.overview')}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate(`/projects/${projectId}?tab=tasks`)} className="cursor-pointer">
            <CheckSquare className="mr-2 h-4 w-4" />
            <span>{t('projectDetail.tasks')}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate(`/projects/${projectId}?tab=purchases`)} className="cursor-pointer">
            <ShoppingCart className="mr-2 h-4 w-4" />
            <span>{t('purchases.title')}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate(`/projects/${projectId}?tab=team`)} className="cursor-pointer">
            <Users className="mr-2 h-4 w-4" />
            <span>{t('roles.title')}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />

          {/* App Navigation */}
          <DropdownMenuLabel>Renofine</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => navigate("/start")} className="cursor-pointer">
            <Home className="mr-2 h-4 w-4" />
            <span>{t('nav.start')}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer">
            <User className="mr-2 h-4 w-4" />
            <span>{t('nav.profile')}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Globe className="mr-2 h-4 w-4" />
              <span>{t('common.language')}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={currentLanguage} onValueChange={handleLanguageChange}>
                <DropdownMenuRadioItem value="sv">Svenska</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive">
            <LogOut className="mr-2 h-4 w-4" />
            <span>{t('common.signOut')}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      )}

      {/* Back button - contextual based on view mode */}
      {isGuest ? (
        <span className="min-w-0 truncate pl-2 text-sm font-medium text-foreground" title={projectName} data-testid="shared-plan-name">
          {projectName}
        </span>
      ) : viewMode === 'elevation' ? null /* the wall view's breadcrumb "← Planritning" is the way back */ : onBack ? (
        // In floor plan with onBack callback: use it to go to previous page
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="gap-2 shrink-0"
          aria-label={t("common.back", "Tillbaka")}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">{t("common.back", "Tillbaka")}</span>
        </Button>
      ) : (
        // Fallback: link to project overview
        <Link
          to={`/projects/${projectId}`}
          aria-label={t("common.back", "Tillbaka")}
          className="inline-flex items-center justify-center gap-2 shrink-0 h-9 px-3 rounded-md text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">{t("common.back", "Tillbaka")}</span>
        </Link>
      )}
      
      {!isGuest && <div className="h-6 w-px bg-border hidden sm:block" />}

      <div className={cn("hidden items-center gap-2 text-sm text-muted-foreground min-w-0", !isGuest && "sm:flex")}>
        <span
          className="truncate max-w-[120px] sm:max-w-[200px] text-foreground font-medium"
          title={projectName}
        >
          {projectName || t("Project")}
        </span>
        {isReadOnly && (
          <Badge variant="secondary" className="text-xs shrink-0">
            <Eye className="h-3 w-3 mr-1" />
            {t('common.viewOnly', 'View only')}
          </Badge>
        )}
      </div>

      {/* Plan Selector */}
      {/* The plan never shrinks; the project's name truncates first (F416, ~800 px). */}
      <div className="ml-1 md:ml-4 flex shrink-0 items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn("gap-1 md:gap-2", plans.length <= 1 && (isGuest ? "hidden" : "hidden sm:inline-flex"))}
              data-testid="plan-menu-trigger"
            >
              <Layers className="h-4 w-4" />
              <span className="hidden md:inline max-w-[200px] truncate">
                {currentPlan?.name || t('floormap.selectPlan', 'Select plan')}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[70] w-[300px]">
            <DropdownMenuLabel>{t('floormap.floorPlans', 'Floor Plans')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            
            {plans.length === 0 ? (
              <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                {t('floormap.noPlansCreated', 'No plans created yet')}
              </div>
            ) : (
              plans.map((plan) => {
                const planShapes = shapes.filter(s => s.planId === plan.id);
                return (
                  <DropdownMenuItem
                    key={plan.id}
                    className={`${currentPlanId === plan.id ? "bg-accent" : ""} group`}
                    onSelect={(e) => e.preventDefault()}
                  >
                    <div 
                      className="flex flex-col flex-1 gap-1 cursor-pointer"
                      onClick={() => setCurrentPlanId(plan.id)}
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex min-w-0 items-center gap-1.5 font-medium">
                          {plan.isDefault && (
                            <Pin
                              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                              aria-label={t('floormap.planPin.isPinned', 'Fäst överst, öppnas först')}
                              data-testid="plan-pinned-mark"
                            />
                          )}
                          <span className="truncate">{plan.name}</span>
                        </span>
                        {planShapes.length > 0 && (
                          <Badge variant="secondary" className="ml-2">
                            {planShapes.length} {t('floormap.objects', 'objects')}
                          </Badge>
                        )}
                      </div>
                      {plan.description && (
                        <span className="text-xs text-muted-foreground">
                          {plan.description}
                        </span>
                      )}
                    </div>
                    {!isReadOnly && (
                      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-2 flex-shrink-0">
                        {!isGuest && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            data-testid="plan-pin"
                            disabled={pinningPlanId !== null}
                            title={plan.isDefault ? t('floormap.planPin.unpin', 'Lossa från toppen') : t('floormap.planPin.pin', 'Fäst överst, öppnas först')}
                            aria-label={plan.isDefault ? t('floormap.planPin.unpin', 'Lossa från toppen') : t('floormap.planPin.pin', 'Fäst överst, öppnas först')}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleTogglePin(plan);
                            }}
                          >
                            {plan.isDefault ? <PinOff className="h-4 w-4 text-muted-foreground" /> : <Pin className="h-4 w-4 text-muted-foreground" />}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlanToRename(plan.id);
                            setRenamePlanName(plan.name);
                          }}
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          data-testid="plan-copy"
                          disabled={copyingPlanId !== null}
                          title={t('floormap.planCopy.button', 'Skapa en kopia av ritningen (räknas inte i projektet)')}
                          aria-label={t('floormap.planCopy.button', 'Skapa en kopia av ritningen (räknas inte i projektet)')}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyPlan(plan);
                          }}
                        >
                          <Copy className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlanToDelete(plan.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </DropdownMenuItem>
                );
              })
            )}
            
            {/* The moodboard lives beside the drawings: the project's inspiration pictures, not a plan. Never for a link guest. */}
            {!isGuest && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setMoodboardOpen(true)} className="cursor-pointer" data-testid="plan-menu-moodboard">
                  <Sparkles className="h-4 w-4 mr-2" />
                  <span className="flex flex-col">
                    <span className="font-medium">{t('moodboard.title', 'Moodboard')}</span>
                    <span className="text-xs text-muted-foreground">{t('moodboard.menuHint', 'Projektets inspirationsbilder')}</span>
                  </span>
                </DropdownMenuItem>
              </>
            )}
            {!isGuest && <DropdownMenuSeparator />}
            {/* The plan's saved versions and what changed since (plan-versions-and-revision-clouds). */}
            {!isGuest && (
              <DropdownMenuItem onClick={() => useVersionsStore.getState().setOpen(true)} data-testid="plan-menu-versions">
                <History className="h-4 w-4 mr-2" />
                {t('planVersions.planMenu', 'Versioner och ändringar')}
              </DropdownMenuItem>
            )}
            {!isReadOnly && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setShowNewPlanDialog(true)}
                  className="text-primary"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {t('floormap.createNewPlan', 'Create new plan')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
        {/* Dela: the owner's, in every view and on the phone too (where the link is sent from). */}
        {reviewsProposals && viewMode === 'floor' && <ProposalsPill />}
        {guestAside}
        {/* One share icon: Dela uppgift (the job to a tradesperson) and Dela ritning (the owner's link). */}
        {/* In every view: what is shared does not depend on the angle it is seen from (Carl 15 dec). */}
        {!isGuest && <ShareMenu projectId={projectId} canSendTask={!isReadOnly} />}
        <InstructionsToggle />
        {/* One filter in all three views: what it holds follows the view; on the plan it opens the home's list too. */}
        <ViewMenu treeToggle={viewMode === 'floor' && !isReadOnly && !isPhone} />

        {viewMode === 'elevation'
          ? <PlannerViewSwitch roomShapeId={wallViewLooking?.roomShapeId} wallId={wallViewLooking?.wallId} />
          : <PlannerViewSwitch />}
      </div>

      {/* New Plan Dialog */}
      <Dialog open={showNewPlanDialog} onOpenChange={setShowNewPlanDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('floormap.createNewPlan', 'Create new plan')}</DialogTitle>
            <DialogDescription>
              {t('floormap.createNewPlanDescription', 'Create a new empty plan or import from a drawing')}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Offered before the name field: when a drawing of this home
                already exists, copying it is the better start, and typing a
                name for an empty plan first would bury that. */}
            <InheritPlanSection
              projectId={projectId}
              onInherited={handleInheritedPlan}
              onError={(message) =>
                toast({ title: message, variant: "destructive" })
              }
            />

            <div className="space-y-2">
              <Label htmlFor="plan-name">{t('floormap.planName', 'Plan name')} *</Label>
              <Input
                id="plan-name"
                placeholder={t('floormap.planNamePlaceholder', 'e.g. Floor 1, Basement, Alternative A')}
                value={newPlanName}
                onChange={(e) => setNewPlanName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateNewPlan();
                  }
                }}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="plan-description">{t('common.description', 'Description')} ({t('common.optional', 'optional')})</Label>
              <Input
                id="plan-description"
                placeholder={t('floormap.planDescriptionPlaceholder', 'e.g. Main plan with all rooms')}
                value={newPlanDescription}
                onChange={(e) => setNewPlanDescription(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowNewPlanDialog(false);
                setNewPlanName("");
                setNewPlanDescription("");
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button onClick={handleCreateNewPlan}>
              <Plus className="h-4 w-4 mr-2" />
              {t('floormap.createNewPlan', 'Create new plan')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Plan Dialog */}
      <Dialog open={!!planToRename} onOpenChange={(open) => { if (!open) { setPlanToRename(null); setRenamePlanName(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('floormap.renamePlan', 'Rename plan')}</DialogTitle>
            <DialogDescription>
              {t('floormap.renamePlanDescription', 'Enter a new name for the plan')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="rename-plan">{t('floormap.planName', 'Plan name')} *</Label>
              <Input
                id="rename-plan"
                value={renamePlanName}
                onChange={(e) => setRenamePlanName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenamePlan();
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setPlanToRename(null); setRenamePlanName(""); }}>
              {t('common.cancel')}
            </Button>
            <Button onClick={handleRenamePlan} disabled={!renamePlanName.trim()}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Plan Confirmation Dialog */}
      <AlertDialog open={!!planToDelete} onOpenChange={(open) => !open && setPlanToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('floormap.deleteFloorPlan', 'Delete Floor Plan?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('floormap.deleteConfirmation', { name: plans.find((p) => p.id === planToDelete)?.name ?? '' })}
              <br />
              <br />
              <strong>{t('floormap.cannotBeUndone', 'This cannot be undone.')}</strong> {t('floormap.allObjectsDeleted', 'All walls, rooms, and objects in this plan will be permanently deleted.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => planToDelete && handleDeletePlan(planToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t('floormap.deletePlan', 'Delete plan')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <MoodboardDialog projectId={projectId} open={moodboardOpen} onClose={() => setMoodboardOpen(false)} />
    </header>
  );
};
