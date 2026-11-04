import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StageTour } from "./StageTour";

interface StageHeroProps {
  /** On a computer: the visitor's own sheet in the planner, no account and no questions first. */
  onDraw: () => void;
  /** On a phone, which never draws: who you are, then the new-project card (photo or drop the plan). */
  onCta: () => void;
  /** The demo project, opened in the app. */
  onDemo: () => void;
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
 * The hero is the product: a headline, one line, one button, and then the demo project
 * in the app's own views (Ritning with Plan, Vägg and 3D, Rum, Budget, Inköp,
 * Kundvy), locked, with the four steps beside it (StageTour). Nothing to type first.
 *
 * The scene is /embed/stage in an iframe, so the planner's code never loads on
 * "/" itself. A phone gets a picture of the real drawing that opens the demo:
 * the phone looks at drawings, the computer makes them.
 */
export function StageHero({ onDraw, onCta, onDemo }: StageHeroProps) {
  const { t } = useTranslation();
  const desktop = useDesktop();

  const exampleLink = (
    <button
      type="button"
      onClick={onDemo}
      data-testid="landing-open-demo"
      className="cursor-pointer whitespace-nowrap border-none bg-transparent underline underline-offset-4 hover:text-[color:var(--lp-fg)]"
      style={{ padding: "8px 0", color: "var(--lp-fg-muted)", fontSize: 16, minHeight: 44 }}
    >
      {t("landingV3.hero.openDemo", "Öppna exempelprojektet")}
    </button>
  );

  return (
    <section className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-10 md:px-12 md:pb-24 md:pt-20">
      <div className="flex flex-col gap-5 md:gap-7 min-[1120px]:flex-row min-[1120px]:items-start min-[1120px]:justify-between min-[1120px]:gap-12 xl:gap-16">
        <h1
          className="m-0 text-[44px] leading-[1] md:text-[84px] md:leading-[0.98] [text-wrap:balance] min-[1120px]:max-w-[640px] min-[1120px]:flex-none"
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
        {/* From 1120 px the copy stands beside the headline, tops aligned, so the hero fills the demo's width. */}
        <div className="flex flex-col gap-5 md:gap-7 min-[1120px]:max-w-[460px] min-[1120px]:gap-6 min-[1120px]:pt-3">
          <p className="m-0 max-w-[560px] text-[17px] leading-[1.45] md:text-[21px] min-[1120px]:text-[18px]" style={{ color: "var(--lp-fg-muted)" }}>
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
              className="inline-flex h-[52px] cursor-pointer whitespace-nowrap items-center justify-center rounded-full border-none px-7 text-base font-medium transition-colors hover:opacity-90 md:h-[50px]"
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
      </div>

      {desktop ? (
        <StageTour />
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
