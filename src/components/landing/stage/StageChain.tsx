import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFloorMapStore } from "@/components/floormap/store";
import { planTakeoff, type PlanTakeoff } from "@/components/floormap/editor/takeoff/planTakeoff";
import { getAdminDefaults } from "@/components/floormap/canvas/constants";
import { canUndo, undo } from "@/components/floormap/editor/core/executor";
import { hasDemoDraft, markCarriedFromStage, writeDemoDraft } from "@/components/floormap/editor/sync/demoDraft";
import { useEditorUiStore } from "@/components/floormap/editor/state/uiStore";
import { usePanelInset } from "@/lib/sidePanel";

/** What the scene sums: the quantities a quote is built on, as the planner's legend counts them. */
interface Sums {
  floor: number;
  wall: number;
  skirting: number;
}

const loadedSums = new Map<string, Sums>();

const sumsOf = (t: PlanTakeoff): Sums => ({ floor: t.floorSqm, wall: t.wallNetSqm, skirting: t.skirtingMm / 1000 });

/** Whether the visitor has changed the example: the undo history holds only her steps (the load resets it). */
export function useStageEdited(): boolean {
  return useEditorUiStore((s) => s.canUndo);
}

interface StageChainProps {
  /** She changed the example: once per visit, for the page around the frame to count. */
  onEdit: () => void;
}

/**
 * The scene's proof of "Resten räknas fram": the example's floor, walls and skirting as the
 * planner counts them, moving as the visitor drags a wall or reshapes a room. No kronor: the
 * example's prices are the firm's and do not follow the drawing, and a price made up from a
 * drawing is the thing the house rules forbid (CLAUDE.md, 4 nov § 2).
 */
export function StageChain({ onEdit }: StageChainProps) {
  const { t, i18n } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const loadedPlanId = useFloorMapStore((s) => s.loadedPlanId);
  const edited = useStageEdited();

  const sums = useMemo(() => sumsOf(planTakeoff(shapes, planId, getAdminDefaults().wallHeightMM)), [shapes, planId]);

  // The example as it loaded: what the changes are counted from. Kept per plan outside the bar, which
  // unmounts while another tab is up and must not take the changed drawing for the start when it returns.
  const [start, setStart] = useState<Sums | null>(() => (planId ? (loadedSums.get(planId) ?? null) : null));
  useEffect(() => {
    if (start || !planId || loadedPlanId !== planId || sums.floor === 0) return;
    loadedSums.set(planId, sums);
    setStart(sums);
  }, [start, planId, loadedPlanId, sums]);

  const told = useRef(false);
  useEffect(() => {
    if (!edited || told.current) return;
    told.current = true;
    onEdit();
  }, [edited, onEdit]);

  const lang = i18n.resolvedLanguage ?? i18n.language ?? "sv";
  const one = (v: number) => v.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const delta = (now: number, was: number) => {
    const d = Math.round((now - was) * 10) / 10;
    if (d === 0) return null;
    return (
      <span className="ml-1.5 text-muted-foreground" data-testid="stage-chain-delta">
        {d > 0 ? "+" : "−"}
        {one(Math.abs(d))}
      </span>
    );
  };

  if (!start) return null;

  return (
    <div
      className="flex h-10 shrink-0 items-center gap-5 overflow-hidden whitespace-nowrap border-t bg-card px-4 text-[12px] tabular-nums"
      data-testid="stage-chain"
      aria-live="polite"
    >
      <span className="text-muted-foreground">{t("landingStage.chainLabel", "Räknat ur ritningen")}</span>
      <span>
        {t("landingStage.chainFloor", "Golv")} {one(sums.floor)} m²{delta(sums.floor, start.floor)}
      </span>
      <span>
        {t("landingStage.chainWall", "Vägg")} {one(sums.wall)} m²{delta(sums.wall, start.wall)}
      </span>
      <span>
        {t("landingStage.chainSkirting", "Golvlist")} {one(sums.skirting)} m{delta(sums.skirting, start.skirting)}
      </span>
    </div>
  );
}

interface StageNoteProps {
  /** She wants to go on drawing in the planner. */
  onContinue: () => void;
}

/**
 * Top left on the drawing, in the planner's quiet type. Before the first change: what may be
 * tried. After it: the changes are not kept here, start over, or go on in the planner with them.
 */
export function StageNote({ onContinue }: StageNoteProps) {
  const { t } = useTranslation();
  const edited = useStageEdited();
  const loaded = useFloorMapStore((s) => !!s.currentPlanId && s.loadedPlanId === s.currentPlanId);
  // A drawing she already keeps in this browser stays hers: the planner then opens on it, not on these changes.
  const [canCarry] = useState(() => !hasDemoDraft());
  const panelOpen = usePanelInset() > 0;

  if (!loaded) return null;

  if (!edited) {
    return (
      <p
        className="pointer-events-none absolute left-3 top-3 z-[40] m-0 rounded-full border bg-card/95 px-3 py-1.5 text-[13px] text-foreground"
        data-testid="stage-invite"
      >
        {t("landingStage.invite", "Prova själv: dra i en vägg, eller klicka på ett rum och välj Golvdetaljer.")}
      </p>
    );
  }

  const startOver = () => {
    while (canUndo()) undo();
  };

  // Her changes go with her: written as the demo's drawing in this browser, which the planner opens on.
  const carryOn = () => {
    const store = useFloorMapStore.getState();
    if (canCarry && store.currentPlanId) {
      writeDemoDraft(
        store.currentPlanId,
        store.shapes.filter((s) => !s.planId || s.planId === store.currentPlanId),
      );
      markCarriedFromStage();
    }
    onContinue();
  };

  return (
    <div
      className="absolute left-3 top-3 z-[40] flex items-center gap-3 whitespace-nowrap rounded-full border bg-card/95 py-1 pl-3 pr-1 text-[13px]"
      data-testid="stage-note"
    >
      {/* With a details panel open beside it, only the buttons: the panel would cover "Fortsätt" (blind review 4 nov). */}
      {!panelOpen && (
        <span className="text-muted-foreground">
          {canCarry
            ? t("landingStage.notKept", "Ändringarna sparas inte här.")
            : t("landingStage.notKeptOwn", "Ändringarna sparas inte. Planeraren öppnar din egen ritning.")}
        </span>
      )}
      <button
        type="button"
        onClick={startOver}
        className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        data-testid="stage-start-over"
      >
        {t("landingStage.startOver", "Börja om")}
      </button>
      <button type="button" onClick={carryOn} className="rounded-full bg-foreground px-3 py-1 text-background hover:opacity-90" data-testid="stage-continue">
        {canCarry ? t("landingStage.continue", "Fortsätt rita i planeraren, ändringarna följer med") : t("landingStage.openPlanner", "Öppna planeraren")}
      </button>
    </div>
  );
}
