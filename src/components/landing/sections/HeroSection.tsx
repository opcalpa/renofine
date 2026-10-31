import { useTranslation } from "react-i18next";
import { Eye } from "lucide-react";
import { Pill } from "../Pill";
import { PlanStarter } from "../PlanStarter";
import { RenaidaLive } from "../RenaidaLive";

interface HeroSectionProps {
  onCta: () => void;
  onDemo: () => void;
  /** The visitor's own words → straight to their plan. See PlanStarter. */
  onStartPlan: (description: string, preset: string | null) => void;
}

/**
 * One primary action above the fold: "Visa min plan" in the PlanStarter. "Kom igång" lives in the
 * nav only, and the example project is a quiet text link under the field (granskning 2026-10-31).
 */
export function HeroSection({ onCta, onDemo, onStartPlan }: HeroSectionProps) {
  const { t } = useTranslation();

  const h1 = t("landingV2.hero.h1", "Beskriv jobbet. Få hela projektet.");

  const exampleLink = (size: number) => (
    <button
      onClick={onDemo}
      className="inline-flex items-center gap-1.5 bg-transparent border-none cursor-pointer hover:underline underline-offset-2"
      style={{ padding: "6px 0", color: "var(--lp-fg-muted)", fontSize: size, fontWeight: 500, minHeight: 36 }}
    >
      <Eye size={14} />
      {t("landingV2.hero.ctaSecondary", "Titta på ett exempel")}
    </button>
  );

  return (
    <section style={{ padding: "80px 40px 60px", maxWidth: 1280, margin: "0 auto" }}>
      {/* Desktop: 2 columns */}
      <div className="hidden md:grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}>
        <div>
          <Pill tone="primary">{t("landingV2.hero.pill", "Möt Renaida, din AI-kollega")}</Pill>
          <h1
            style={{
              fontFamily: '"Fraunces", ui-serif, Georgia, serif',
              fontSize: 64,
              fontWeight: 300,
              letterSpacing: "-0.03em",
              lineHeight: 1.04,
              margin: "24px 0 24px",
              color: "var(--lp-fg)",
            }}
          >
            {h1}
          </h1>
          <p
            style={{
              fontFamily: '"Inter Tight", Inter, sans-serif',
              fontSize: 17,
              color: "var(--lp-fg-muted)",
              lineHeight: 1.55,
              maxWidth: 480,
              margin: 0,
            }}
          >
            {t("landingV2.hero.body",
              "Renaida gör rum, arbeten och budget av det du skriver eller fotar. Offert, ROT, tidsplan och kundvy ingår."
            )}
          </p>
          <PlanStarter onStart={onStartPlan} variant="desktop" />
          <div style={{ marginTop: 14 }}>{exampleLink(14)}</div>
        </div>
        <RenaidaLive onCta={onCta} />
      </div>

      {/* Mobile: stacked */}
      <div className="md:hidden">
        <Pill tone="primary">{t("landingV2.hero.pill", "Möt Renaida, din AI-kollega")}</Pill>
        <h1
          style={{
            fontFamily: '"Fraunces", ui-serif, Georgia, serif',
            fontSize: 36,
            fontWeight: 300,
            letterSpacing: "-0.025em",
            lineHeight: 1.05,
            margin: "18px 0 14px",
            color: "var(--lp-fg)",
          }}
        >
          {h1}
        </h1>
        <p style={{ fontSize: 15, color: "var(--lp-fg-muted)", lineHeight: 1.55, margin: 0 }}>
          {t("landingV2.hero.bodyMobile",
            "Renaida gör rum, arbeten och budget av det du skriver eller fotar. Offert, ROT och tidsplan ingår."
          )}
        </p>
        <PlanStarter onStart={onStartPlan} variant="mobile" />
        <div style={{ marginTop: 10 }}>{exampleLink(15)}</div>
        <div className="mt-6">
          <RenaidaLive onCta={onCta} />
        </div>
      </div>
    </section>
  );
}
