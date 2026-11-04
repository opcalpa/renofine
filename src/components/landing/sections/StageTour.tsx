import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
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
      const data = e.data as { source?: string; what?: string; active?: string; open?: string } | null;
      if (data?.source !== "renofine-stage") return;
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
          {t("landingV3.tour.lead", "Det här är appen, inte en bild. Välj en del och prova den.")}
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
                    <p className="m-0 mt-3 text-[15px] font-medium leading-[1.5]" style={{ color: "var(--lp-fg)" }} data-testid="tour-try">
                      {t(`landingV3.chain.${step.key}.try`, step.tryIt)}
                    </p>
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
