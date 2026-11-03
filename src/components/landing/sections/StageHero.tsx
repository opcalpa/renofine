import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { analytics } from "@/lib/analytics";

interface StageHeroProps {
  /** On a computer: the visitor's own sheet in the planner, no account and no questions first. */
  onDraw: () => void;
  /** On a phone, which never draws: who you are, then the new-project card (photo or drop the plan). */
  onCta: () => void;
  /** The demo project, opened in the app. */
  onDemo: () => void;
  /** A part of the example to open in the scene (a step below asked for it); `n` makes a repeat a new request. */
  show?: { tab: string; view?: string; n: number } | null;
}

const DESKTOP = "(min-width: 768px)";

/** Computer or phone, decided once by the page and kept in step with the window. */
export function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const mql = window.matchMedia(DESKTOP);
    const onChange = () => setDesktop(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return desktop;
}

/**
 * The hero is the product: a headline, one line, one button, and the demo project
 * in the app's own views (Ritning with Plan, Vägg and 3D, Rum, Budget, Inköp,
 * Kundvy), locked, in a frame. Nothing to type first.
 *
 * The scene is /embed/stage in an iframe, so the planner's code never loads on
 * "/" itself. A phone gets a picture of the real drawing that opens the demo:
 * the phone looks at drawings, the computer makes them.
 */
export function StageHero({ onDraw, onCta, onDemo, show }: StageHeroProps) {
  const { t } = useTranslation();
  const desktop = useDesktop();
  const [stageReady, setStageReady] = useState(false);
  const reported = useRef(new Set<string>());
  const frameRef = useRef<HTMLIFrameElement>(null);

  // A step below asked to see a part of the example: bring the scene into view and open that part in it.
  useEffect(() => {
    if (!show || !frameRef.current) return;
    frameRef.current.closest("figure")?.scrollIntoView({ behavior: "smooth", block: "center" });
    frameRef.current.contentWindow?.postMessage({ source: "renofine-landing", tab: show.tab, view: show.view }, window.location.origin);
  }, [show]);

  // What visitors touch in the scene, once per kind per visit: do they try it before "Prova"?
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { source?: string; what?: string } | null;
      if (data?.source !== "renofine-stage" || !data.what) return;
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
  }, []);

  const exampleLink = (
    <button
      type="button"
      onClick={onDemo}
      data-testid="landing-open-demo"
      className="cursor-pointer border-none bg-transparent underline underline-offset-4 hover:text-[color:var(--lp-fg)]"
      style={{ padding: "8px 0", color: "var(--lp-fg-muted)", fontSize: 16, minHeight: 44 }}
    >
      {t("landingV3.hero.openDemo", "Öppna exempelprojektet")}
    </button>
  );

  return (
    <section className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-10 md:px-12 md:pb-24 md:pt-20">
      <div className="flex max-w-[820px] flex-col gap-5 md:gap-7">
        <h1
          className="m-0 text-[44px] leading-[1] md:text-[84px] md:leading-[0.98]"
          style={{
            fontFamily: '"Fraunces", ui-serif, Georgia, serif',
            fontWeight: 500,
            letterSpacing: "-0.025em",
            fontVariationSettings: '"opsz" 144',
            color: "var(--lp-fg)",
          }}
        >
          {desktop ? t("landingV3.hero.h1", "Rita upp bostaden. Resten räknas fram.") : t("landingV3.hero.h1Mobile", "Lägg in planritningen. Resten räknas fram.")}
        </h1>
        <p className="m-0 max-w-[560px] text-[17px] leading-[1.45] md:text-[21px]" style={{ color: "var(--lp-fg-muted)" }}>
          {desktop
            ? t(
                "landingV3.hero.body",
                "Rita upp bostaden med riktiga mått, eller lägg in planritningen från mäklaren eller arkitekten. Rummen ger mängderna, mängderna ger budgeten, och budgeten blir en offert med ROT-avdrag."
              )
            : t(
                "landingV3.hero.bodyMobile",
                "Fotografera planritningen från mäklaren eller arkitekten, eller lägg in filen. Rummen ger mängderna, mängderna ger budgeten, och budgeten blir en offert med ROT-avdrag."
              )}
        </p>
        <div className="flex flex-col items-stretch gap-2 md:flex-row md:items-center md:gap-6">
          <button
            type="button"
            onClick={desktop ? onDraw : onCta}
            data-testid="landing-hero-cta"
            className="inline-flex h-[52px] cursor-pointer items-center justify-center rounded-full border-none px-7 text-base font-medium transition-colors hover:opacity-90 md:h-[50px]"
            style={{ background: "var(--lp-primary)", color: "var(--lp-primary-fg)" }}
          >
            {desktop ? t("landingV3.hero.cta", "Rita upp bostaden") : t("landingV3.hero.ctaMobile", "Lägg in planritningen")}
          </button>
          {exampleLink}
        </div>
        <p className="m-0 text-center text-[13px] md:text-left" style={{ color: "var(--lp-fg-muted)" }}>
          {t("landingV3.hero.fine", "Inget konto för att börja. Kostnadsfritt så länge vi bygger.")}
        </p>
      </div>

      {desktop ? (
        <figure className="m-0 mt-14">
          {/* Above the frame, where the eye is when the frame comes into view: it is the app, not a picture. */}
          <figcaption className="mb-3 text-[14px]" style={{ color: "var(--lp-fg-muted)" }}>
            {t("landingV3.stage.caption", "Det här är appen, inte en bild. Klicka på ett rum, eller byt till väggvy och 3D.")}
          </figcaption>
          <div
            className="relative h-[680px] overflow-hidden rounded-xl border"
            style={{ borderColor: "var(--lp-hairline)", background: "#ece9e2" }}
          >
            {/* The real drawing while the scene loads, so the frame is never an empty grey box. */}
            {!stageReady && (
              <img
                src="/landing/stage-plan.webp"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 m-auto h-[88%] w-auto object-contain"
              />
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
        </figure>
      ) : (
        <figure className="m-0 mt-10">
          <button
            type="button"
            onClick={onDemo}
            className="block w-full cursor-pointer overflow-hidden rounded-xl border bg-transparent p-0"
            style={{ borderColor: "var(--lp-hairline)" }}
            aria-label={t("landingV3.hero.openDemo", "Öppna exempelprojektet")}
          >
            <img
              src="/landing/stage-plan.webp"
              alt={t("landingV3.stage.imageAlt", "Planritning över Vasastan 3:a: kök, badrum, hall, vardagsrum och sovrum")}
              width={780}
              height={900}
              className="block h-auto w-full"
            />
          </button>
          <figcaption className="mt-3 text-[13px]" style={{ color: "var(--lp-fg-muted)" }}>
            {t("landingV3.stage.captionMobile", "Planritningen i exempelprojektet. Tryck för att öppna den i appen.")}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
