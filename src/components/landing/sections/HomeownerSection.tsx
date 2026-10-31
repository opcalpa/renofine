import { useTranslation } from "react-i18next";
import { Check, Sparkles } from "lucide-react";
import { Pill } from "../Pill";
import { Shot } from "../Shot";

export function HomeownerSection() {
  const { t } = useTranslation();

  const benefits = [
    {
      title: t("landingV2.homeowner.b1Title", "Kunden ser hur långt ni kommit"),
      desc: t("landingV2.homeowner.b1Desc", "Varje arbete som blir klart syns direkt"),
    },
    {
      title: t("landingV2.homeowner.b2Title", "ROT-saldot räknas ut av sig självt"),
      desc: t("landingV2.homeowner.b2Desc", "Hur mycket av årets 50 000 kr som är kvar"),
    },
    {
      title: t("landingV2.homeowner.b3Title", "Godkänn inköp med ett tryck"),
      desc: t("landingV2.homeowner.b3Desc", "I stället för långa mejltrådar"),
    },
    {
      title: t("landingV2.homeowner.b4Title", "Historiken följer adressen"),
      desc: t("landingV2.homeowner.b4Desc", "Allt som gjorts finns kvar den dag bostaden säljs"),
    },
  ];

  return (
    <section
      id="homeowner"
      style={{
        background: "var(--lp-bg-sunken)",
        borderTop: "1px solid var(--lp-hairline)",
        borderBottom: "1px solid var(--lp-hairline)",
      }}
    >
      <div
        className="hidden md:grid"
        style={{ maxWidth: 1280, margin: "0 auto", padding: "80px 40px", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}
      >
        <div>
          <Pill tone="paper">{t("landingV2.homeowner.pill", "Kundvy")}</Pill>
          <h2
            style={{
              fontFamily: '"Fraunces", ui-serif, Georgia, serif',
              fontSize: 38,
              fontWeight: 300,
              letterSpacing: "-0.025em",
              margin: "16px 0 16px",
              lineHeight: 1.1,
            }}
          >
            {t("landingV2.homeowner.h2", "Din kund får en egen vy.")}
          </h2>
          <p style={{ fontSize: 15, color: "var(--lp-fg-muted)", lineHeight: 1.6, margin: "0 0 20px" }}>
            {t("landingV2.homeowner.body",
              "När du bjuder in kunden följer de bygget utan att ringa dig."
            )}
          </p>
          <ul className="flex flex-col gap-3.5" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {benefits.map((b, i) => (
              <li key={i} className="flex gap-3 items-start">
                <div
                  className="grid place-items-center shrink-0"
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    background: "var(--lp-primary)",
                    color: "var(--lp-bg)",
                    marginTop: 1,
                  }}
                >
                  <Check size={12} />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{b.title}</div>
                  <div style={{ fontSize: 13, color: "var(--lp-fg-muted)", marginTop: 2 }}>{b.desc}</div>
                </div>
              </li>
            ))}
          </ul>
          <div
            className="flex items-center gap-2.5"
            style={{
              padding: "14px 16px",
              marginTop: 24,
              background: "var(--lp-surface)",
              border: "1px solid var(--lp-hairline)",
              borderRadius: 8,
              fontSize: 13,
              color: "var(--lp-fg-muted)",
            }}
          >
            <Sparkles size={14} />
            <span>
              {t("landingV2.homeowner.cta", "Är du hemägare?")}{" "}
              <span style={{ color: "var(--lp-fg)", fontWeight: 500 }}>
                {t("landingV2.homeowner.ctaLink", "Be din byggare bjuda in dig")}
              </span>{" "}
              {t("landingV2.homeowner.ctaSuffix", "till Renofine.")}
            </span>
          </div>
        </div>
        <Shot src="/screenshots/ClientView.png" alt="kundvy" ratio="4/3" chrome fit="cover" />
      </div>

      {/* Mobile: simplified, no shot */}
      <div className="md:hidden" style={{ padding: "40px 20px" }}>
        <Pill tone="paper">{t("landingV2.homeowner.pill", "Kundvy")}</Pill>
        <h2
          style={{
            fontFamily: '"Fraunces", ui-serif, Georgia, serif',
            fontSize: 28,
            fontWeight: 300,
            letterSpacing: "-0.022em",
            margin: "12px 0 12px",
            lineHeight: 1.1,
          }}
        >
          {t("landingV2.homeowner.h2", "Din kund får en egen vy.")}
        </h2>
        <p style={{ fontSize: 14, color: "var(--lp-fg-muted)", lineHeight: 1.55, margin: "0 0 16px" }}>
          {t("landingV2.homeowner.body", "När du bjuder in kunden följer de bygget utan att ringa dig.")}
        </p>
        <ul className="flex flex-col gap-3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {benefits.map((b, i) => (
            <li key={i} className="flex gap-2.5 items-start">
              <div
                className="grid place-items-center shrink-0"
                style={{ width: 20, height: 20, borderRadius: 10, background: "var(--lp-primary)", color: "var(--lp-bg)", marginTop: 1 }}
              >
                <Check size={11} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{b.title}</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
