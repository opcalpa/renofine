import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { Pill } from "../Pill";
import { Shot } from "../Shot";

interface BuilderFeaturesProps {
  onDemoTab: (tab: string) => void;
  /** Her own blank sheet in the planner, no account (guest-can-draw). */
  onDrawOwn: () => void;
}

interface FeatureItem {
  kicker: string;
  title: string;
  desc: string;
  src: string;
  alt: string;
  tab: string;
  /** The item's own way in; without it the link opens the item's tab in the example project. */
  cta?: { label: string; onClick: () => void };
  /** Says what the link opens in the example project. */
  ctaLabel?: string;
  /** Phones show only the shot and the title; this line stands in for the desktop-only action. */
  mobileNote?: string;
}

export function BuilderFeatures({ onDemoTab, onDrawOwn }: BuilderFeaturesProps) {
  const { t } = useTranslation();

  const items: FeatureItem[] = [
    {
      kicker: t("landingV2.features.plannerKicker", "Ritning · väggvy · 3D"),
      title: t("landingV2.features.plannerTitle", "Rita rummet, se varje vägg, gå runt i 3D"),
      desc: t("landingV2.features.plannerDesc",
        "Rita planlösningen med riktiga mått eller släpp in arkitektens PDF. Väggvyn visar var skåp, kakel och uttag sitter, och 3D visar rummet som det blir. Du börjar utan konto: ritningen sparas i den här webbläsaren tills du vill ha en länk till den på mejlen."
      ),
      mobileNote: t("landingV2.features.plannerMobile", "Rita på datorn, granska ritningen i mobilen."),
      src: "/screenshots/Planner.png",
      alt: t("landingV2.features.plannerAlt", "planritning"),
      tab: "spaceplanner&subtab=floorplan",
      cta: { label: t("landingV2.features.plannerCta", "Börja rita, utan konto"), onClick: onDrawOwn },
    },
    {
      kicker: t("landingV2.features.renaidaKicker", "Renaida · AI"),
      title: t("landingV2.features.renaidaTitle", "Beskriv jobbet, få ett färdigt projekt"),
      desc: t("landingV2.features.renaidaDesc", "Berätta med ord, röst eller ett foto vad som ska göras. Renaida skissar rum, arbeten och en budget du kan justera, på minuter i stället för en kväll i Excel."),
      src: "/screenshots/Renaida.png",
      alt: "Renaida",
      tab: "overview",
      ctaLabel: t("landingV2.features.renaidaCta", "Se projektet i exemplet"),
    },
    {
      kicker: t("landingV2.features.receiptKicker", "Kvitto & budget"),
      title: t("landingV2.features.receiptTitle", "Fota kvittot, hon bokför det"),
      desc: t("landingV2.features.receiptDesc", "Ta ett foto på kvittot eller fakturan. Renaida läser av det, matchar mot ditt planerade material och för in det i budgeten."),
      src: "/screenshots/Budget.png",
      alt: "kvitto & budget",
      tab: "budget",
      ctaLabel: t("landingV2.features.receiptCta", "Se budgeten i exemplet"),
    },
    {
      kicker: t("landingV2.features.quoteKicker", "Offert & avtal"),
      title: t("landingV2.features.quoteTitle", "Offert med ROT, klar att skicka"),
      desc: t("landingV2.features.quoteDesc", "Lägg till rader, se offerten som PDF medan du skriver och skicka den till kunden. ROT räknas ut åt dig."),
      src: "/screenshots/Quote.png",
      alt: "offert-vy",
      tab: "overview",
      ctaLabel: t("landingV2.features.quoteCta", "Se offerten i exemplet"),
    },
    {
      kicker: t("landingV2.features.timelineKicker", "Tidsplan"),
      title: t("landingV2.features.timelineTitle", "Schema som faktiskt hänger med"),
      desc: t("landingV2.features.timelineDesc", "Dra arbetena i tidsplanen. Flytta ett arbete så följer de som hänger på det med."),
      src: "/screenshots/Timeline.png",
      alt: "tidsplan-vy",
      tab: "tasks",
      ctaLabel: t("landingV2.features.timelineCta", "Se tidsplanen i exemplet"),
    },
  ];

  return (
    <section id="features">
      {/* Desktop */}
      <div className="hidden md:block" style={{ padding: "80px 40px", maxWidth: 1280, margin: "0 auto" }}>
        <div style={{ marginBottom: 48, maxWidth: 680 }}>
          <Pill tone="primary">{t("landingV2.features.pill", "Funktioner")}</Pill>
          <h2
            style={{
              fontFamily: '"Fraunces", ui-serif, Georgia, serif',
              fontSize: 42,
              fontWeight: 300,
              letterSpacing: "-0.025em",
              margin: "16px 0 12px",
              lineHeight: 1.1,
            }}
          >
            {t("landingV2.features.h2", "Från ”beskriv jobbet” till slutbesiktning.")}
          </h2>
          <p style={{ fontSize: 15, color: "var(--lp-fg-muted)", lineHeight: 1.55, margin: 0 }}>
            {t("landingV2.features.sub", "Renaida gör grovjobbet. Du bestämmer.")}
          </p>
        </div>
        <div className="flex flex-col gap-10">
          {items.map((f, i) => (
            <div
              key={i}
              className="grid items-center"
              style={{ gridTemplateColumns: i % 2 === 0 ? "1fr 1.4fr" : "1.4fr 1fr", gap: 48 }}
            >
              <div style={{ order: i % 2 === 0 ? 1 : 2 }}>
                <div
                  style={{
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: 10,
                    color: "var(--lp-fg-subtle)",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    marginBottom: 10,
                  }}
                >
                  {f.kicker}
                </div>
                <h3
                  style={{
                    fontFamily: '"Fraunces", ui-serif, Georgia, serif',
                    fontSize: 30,
                    fontWeight: 400,
                    margin: "0 0 12px",
                    letterSpacing: "-0.02em",
                    lineHeight: 1.15,
                  }}
                >
                  {f.title}
                </h3>
                <p style={{ fontSize: 15, color: "var(--lp-fg-muted)", lineHeight: 1.6, margin: "0 0 16px" }}>{f.desc}</p>
                <button
                  onClick={f.cta?.onClick ?? (() => onDemoTab(f.tab))}
                  className="inline-flex items-center gap-1.5 bg-transparent border-none cursor-pointer"
                  style={{ fontSize: 13, color: "var(--lp-primary)", fontWeight: 500 }}
                >
                  {f.cta?.label ?? f.ctaLabel} <ArrowRight size={13} />
                </button>
              </div>
              <div style={{ order: i % 2 === 0 ? 2 : 1 }}>
                <Shot src={f.src} alt={f.alt} ratio="4/3" chrome fit="cover" onClick={() => onDemoTab(f.tab)} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mobile: stacked */}
      <div className="md:hidden" style={{ padding: "40px 20px" }}>
        <div style={{ marginBottom: 12 }}>
          <Pill tone="primary">{t("landingV2.features.pill", "Funktioner")}</Pill>
        </div>
        <h2
          style={{
            fontFamily: '"Fraunces", ui-serif, Georgia, serif',
            fontSize: 30,
            fontWeight: 300,
            letterSpacing: "-0.022em",
            margin: "0 0 24px",
            lineHeight: 1.1,
          }}
        >
          {t("landingV2.features.h2", "Från ”beskriv jobbet” till slutbesiktning.")}
        </h2>
        <div className="flex flex-col gap-6">
          {items.map((f, i) => (
            <div key={i}>
              <div className="mb-2.5">
                <Shot src={f.src} alt={f.alt} ratio="4/3" chrome onClick={() => onDemoTab(f.tab)} />
              </div>
              <div
                style={{
                  fontFamily: '"JetBrains Mono", monospace',
                  fontSize: 9,
                  color: "var(--lp-fg-subtle)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                }}
              >
                {f.kicker}
              </div>
              <h3
                style={{
                  fontFamily: '"Fraunces", ui-serif, Georgia, serif',
                  fontSize: 20,
                  fontWeight: 400,
                  margin: "6px 0 0",
                  letterSpacing: "-0.015em",
                }}
              >
                {f.title}
              </h3>
              {f.mobileNote && (
                <p style={{ fontSize: 13, color: "var(--lp-fg-muted)", margin: "4px 0 0" }}>{f.mobileNote}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
