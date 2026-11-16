import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { toast } from "sonner";
import { isDrawingFile, useDrawingHandoff } from "@/components/floormap/editor/state/drawingHandoff";
import { openOwnSheet } from "../openOwnSheet";
import { useTranslation } from "react-i18next";
import { analytics } from "@/lib/analytics";
import { TOUR_STEPS, stepForTab, type TourStep } from "./tourSteps";

/**
 * Read about a part and try it beside it: the four steps in a column on the left, the scene
 * (/embed/stage, the app itself, the plan open to change) on the right. A step opens its part in the scene; a tab
 * clicked in the scene marks its step in the list. Only the chosen step is open, so the column
 * stays quiet. Computer only: a phone gets the picture and the chain (ChainSection).
 */
export function StageTour() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [active, setActive] = useState<TourStep["key"]>("plan");
  // A file dragged over the page: the scene says what letting go does.
  const [fileOver, setFileOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // A plan let go anywhere on the page goes to her own sheet in the planner, with the import already
  // running on it: the same queue as a file dropped on the planner's canvas (DrawingImport takes it).
  const takeFiles = useRef<(files: File[]) => void>(() => undefined);
  takeFiles.current = (files: File[]) => {
    setFileOver(false);
    const drawings = files.filter(isDrawingFile);
    if (drawings.length === 0) {
      if (files.length > 0) toast.info(t("landingStage.dropNotDrawing", "Det där är ingen bild eller PDF. Släpp en bild, en skärmdump eller en PDF av planritningen."));
      return;
    }
    analytics.capture("landing_stage_interact", { what: "drop", files: drawings.length });
    useDrawingHandoff.getState().hand(drawings.map((file) => ({ kind: "file" as const, file, via: "landing_drop" as const })));
    openOwnSheet(navigate);
  };

  // The page takes the file wherever it is let go, so the browser never opens it in place of the page.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setFileOver(true);
    };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setFileOver(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      takeFiles.current(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);
  const [stageReady, setStageReady] = useState(false);
  const reported = useRef(new Set<string>());
  const frameRef = useRef<HTMLIFrameElement>(null);
  // The step asked for and not yet shown: a click before the scene listens is sent again when it first reports.
  const pending = useRef<TourStep | null>(null);

  const send = (step: TourStep) =>
    frameRef.current?.contentWindow?.postMessage({ source: "renofine-landing", tab: step.target.tab, view: step.target.view }, window.location.origin);

  // What the scene says: it is ready, which tab is open, and what visitors touch (counted once per kind per visit).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { source?: string; what?: string; active?: string; open?: string; fileDrag?: boolean; files?: File[] } | null;
      if (data?.source !== "renofine-stage") return;
      // A file dragged straight into the scene: the frame tells, or hands the file it caught.
      if (data.fileDrag) {
        setFileOver(true);
        return;
      }
      if (data.files) {
        takeFiles.current(data.files);
        return;
      }
      // "Fortsätt rita i planeraren": the example's plan in the planner, where her changes wait in this browser.
      if (data.open === "planner") {
        try {
          if (!localStorage.getItem("demo_view_role")) localStorage.setItem("demo_view_role", "homeowner");
          // She arrives with her own change on the plan: the drawing tab's intro would stand between her and it.
          const role = localStorage.getItem("demo_view_role");
          const seen = new Set<string>(JSON.parse(sessionStorage.getItem("demo-page-guide-seen") ?? "[]"));
          seen.add(`${role}-spaceplanner`);
          sessionStorage.setItem("demo-page-guide-seen", JSON.stringify([...seen]));
        } catch {
          // Blocked storage: the demo asks who she is, as before.
        }
        navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
        return;
      }
      if (data.active) {
        const step = stepForTab(data.active);
        const asked = pending.current;
        if (asked && asked.key !== step) {
          send(asked);
          return;
        }
        pending.current = null;
        if (step) setActive(step);
        // Another tab than the drawing is up: nothing to wait for, the stand-in is a drawing it no longer shows.
        if (data.active !== "drawing") setStageReady(true);
        return;
      }
      if (!data.what) return;
      if (data.what === "ready") {
        setStageReady(true);
        return;
      }
      if (reported.current.has(data.what)) return;
      reported.current.add(data.what);
      analytics.capture("landing_stage_interact", { what: data.what });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);

  const choose = (step: TourStep) => {
    setActive(step.key);
    pending.current = step;
    send(step);
    frameRef.current?.parentElement?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    if (!reported.current.has(`step:${step.key}`)) {
      reported.current.add(`step:${step.key}`);
      analytics.capture("landing_stage_interact", { what: `step:${step.key}` });
    }
  };

  return (
    <div id="features" className="mt-16 scroll-mt-20 grid grid-cols-[280px_minmax(0,1fr)] gap-10 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14">
      <div className="flex flex-col">
        <p className="m-0 mb-6 text-[15px] leading-[1.5]" style={{ color: "var(--lp-fg-muted)" }}>
          {t("landingV3.tour.leadDrop", "Har du planritningen från mäklaren? Släpp den på ritningen,")}{" "}
          {/* The same road for whoever does not drag files (blind review 4 nov): a picker, then her own sheet. */}
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="cursor-pointer border-none bg-transparent p-0 underline underline-offset-4"
            style={{ color: "var(--lp-fg)", font: "inherit" }}
            data-testid="landing-pick-plan"
          >
            {t("landingV3.tour.leadPick", "eller välj den här")}
          </button>
          .
          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf,.pdf,.heic,.heif"
            className="hidden"
            onChange={(e) => {
              takeFiles.current(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </p>
        <ol className="m-0 list-none p-0" aria-label={t("landingV3.tour.label", "Projektets delar, i den ordning de kommer")}>
          {TOUR_STEPS.map((step, i) => {
            const open = active === step.key;
            return (
              <li key={step.key} className="border-t" style={{ borderColor: "var(--lp-hairline)" }} data-testid={`tour-step-${step.key}`}>
                <button
                  type="button"
                  onClick={() => choose(step)}
                  aria-expanded={open}
                  aria-controls={`tour-step-body-${step.key}`}
                  className="flex w-full cursor-pointer items-baseline gap-4 border-none bg-transparent py-4 text-left"
                  style={{ minHeight: 44 }}
                >
                  <span className="font-mono text-[12px] tracking-[0.04em]" style={{ color: "var(--lp-fg-muted)" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className="text-[22px] leading-[1.15] transition-colors"
                    style={{
                      fontFamily: '"Fraunces", ui-serif, Georgia, serif',
                      fontWeight: 500,
                      letterSpacing: "-0.02em",
                      color: open ? "var(--lp-fg)" : "var(--lp-fg-muted)",
                    }}
                  >
                    {t(`landingV3.chain.${step.key}.title`, step.title)}
                  </span>
                </button>
                {open && (
                  <div id={`tour-step-body-${step.key}`} className="pb-6 pl-[38px]">
                    <p className="m-0 text-[15px] leading-[1.55]" style={{ color: "var(--lp-fg-muted)" }}>
                      {t(`landingV3.chain.${step.key}.body`, step.body)}
                    </p>
                    {/* The drawing says what to try in the scene itself ("Prova själv: dra i en vägg…"); a second line here was the third. */}
                    {step.key !== "plan" && (
                      <p className="m-0 mt-3 text-[15px] font-medium leading-[1.5]" style={{ color: "var(--lp-fg)" }} data-testid="tour-try">
                        {t(`landingV3.chain.${step.key}.try`, step.tryIt)}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="border-t" style={{ borderColor: "var(--lp-hairline)" }} />
      </div>

      <div
        className="relative overflow-hidden rounded-xl border"
        style={{ borderColor: "var(--lp-hairline)", background: "#ece9e2", height: "min(760px, calc(100vh - 96px))", minHeight: 600 }}
      >
        {fileOver && (
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 p-8 text-center"
            style={{ background: "rgba(247, 246, 241, 0.94)" }}
            data-testid="landing-drop-zone"
          >
            <div className="pointer-events-none absolute inset-4 rounded-lg border border-dashed" style={{ borderColor: "var(--lp-fg-muted)" }} />
            <p
              className="m-0 text-[28px] leading-[1.15]"
              style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.02em", color: "var(--lp-fg)" }}
            >
              {t("landingStage.dropTitle", "Släpp planritningen här, så ritar vi upp den")}
            </p>
            <p className="m-0 max-w-[440px] text-[15px] leading-[1.5]" style={{ color: "var(--lp-fg-muted)" }}>
              {t("landingStage.dropBody", "Bild, skärmdump eller PDF. Den öppnas i planeraren på ett eget blad, inget konto behövs.")}
            </p>
          </div>
        )}
        {/* The real drawing while the scene loads, so the frame is never an empty grey box. */}
        {!stageReady && (
          <img src="/landing/stage-plan.webp" alt="" aria-hidden="true" className="absolute inset-0 m-auto h-[88%] w-auto object-contain" />
        )}
        <iframe
          ref={frameRef}
          src="/embed/stage"
          title={t("landingV3.stage.title", "Exempelprojektet Vasastan 3:a i Renofine: planritning, rum, budget, inköp och kundvy")}
          // The scene says when its drawing is up; if it never does, show it anyway after a while.
          onLoad={() => window.setTimeout(() => setStageReady(true), 8000)}
          className="absolute inset-0 h-full w-full border-0 transition-opacity duration-300"
          style={{ opacity: stageReady ? 1 : 0 }}
          data-testid="landing-stage"
        />
      </div>
    </div>
  );
}
