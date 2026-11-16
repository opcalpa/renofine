import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TOUR_STEPS, type StageTarget, type TourStep } from "./tourSteps";

export type { StageTarget };

interface ChainSectionProps {
  /** Show this part of the example in the app (a phone has no scene). */
  onShow: (target: StageTarget) => void;
}

/**
 * The chain on a phone: four steps, numbered because they are a sequence (drawing → budget →
 * purchases → the client). A phone has no scene, so each step's button opens its part in the app.
 * On a computer the same steps stand beside the scene (StageHero).
 */
export function ChainSection({ onShow }: ChainSectionProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<TourStep["key"] | null>(null);
  return (
    <section id="features" className="border-t" style={{ borderColor: "var(--lp-hairline)" }}>
      <div className="mx-auto w-full max-w-[1280px] px-4 py-12 md:px-12 md:py-24">
        <h2
          className="m-0 max-w-[720px] text-[32px] leading-[1.05] md:text-[48px]"
          style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.025em", color: "var(--lp-fg)" }}
        >
          {t("landingV3.chain.h2", "Från planritning till slutbesiktning.")}
        </h2>
        <p className="mb-0 mt-4 max-w-[560px] text-[17px] leading-[1.5]" style={{ color: "var(--lp-fg-muted)" }}>
          {t("landingV3.chain.sub", "Samma projekt som ovanför, steg för steg.")}
        </p>
        {/* Folded like the steps beside the scene on a computer: a title per step, one open at a time (16 nov). */}
        <ol className="m-0 mt-8 list-none p-0 md:mt-14">
          {TOUR_STEPS.map((step, i) => {
            const isOpen = open === step.key;
            return (
              <li key={step.key} className="border-t" style={{ borderColor: "var(--lp-hairline)" }} data-testid={`chain-step-${step.key}`}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : step.key)}
                  aria-expanded={isOpen}
                  className="flex w-full cursor-pointer items-baseline gap-4 border-none bg-transparent py-4 text-left"
                  style={{ minHeight: 44 }}
                >
                  <span className="font-mono text-[12px] tracking-[0.04em]" style={{ color: "var(--lp-fg-muted)" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className="flex-1 text-[22px] leading-[1.15]"
                    style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.02em", color: "var(--lp-fg)" }}
                  >
                    {t(`landingV3.chain.${step.key}.title`, step.title)}
                  </span>
                  <span aria-hidden className="shrink-0 transition-transform" style={{ color: "var(--lp-fg-muted)", transform: isOpen ? "rotate(45deg)" : undefined }}>
                    +
                  </span>
                </button>
                {isOpen && (
                  <div className="flex flex-col gap-3 pb-6 pl-[38px]">
                    <p className="m-0 max-w-[480px] text-[16px] leading-[1.55]" style={{ color: "var(--lp-fg-muted)" }}>
                      {t(`landingV3.chain.${step.key}.body`, step.body)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onShow(step.target)}
                      className="cursor-pointer self-start border-none bg-transparent p-0 text-[15px] underline underline-offset-4 hover:text-[color:var(--lp-fg)]"
                      style={{ color: "var(--lp-fg-muted)", minHeight: 44 }}
                    >
                      {t("landingV3.chain.show", "Visa i exemplet")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          <li aria-hidden className="border-t" style={{ borderColor: "var(--lp-hairline)" }} />
        </ol>
      </div>
    </section>
  );
}
