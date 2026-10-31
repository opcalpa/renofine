import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight } from "lucide-react";

export function FAQSection() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(0);

  const items = [
    {
      q: t("landingV2.faq.q6", "Vad är Renaida? Måste jag kunna AI?"),
      a: t("landingV2.faq.a6",
        "Nej. Renaida är en inbyggd assistent du pratar med på vanlig svenska. Du beskriver jobbet eller fotar ett kvitto, hon föreslår och du bekräftar. Hon finns i hela appen och svarar på ditt språk.",
      ),
    },
    {
      q: t("landingV2.faq.q1", "Hur lång tid tar det att komma igång?"),
      a: t("landingV2.faq.a1",
        "En minut. Beskriv jobbet eller släpp in en offert-PDF så står projektet där. Vill du gå igenom det tillsammans kan du boka 15 minuter längst ner på sidan."
      ),
    },
    {
      q: t("landingV2.faq.q2", "Hanterar Renofine ROT-avdraget korrekt?"),
      a: t("landingV2.faq.a2",
        "Ja. Vi följer Skatteverkets regler för ROT-arbete: 30 % av arbetskostnaden, max 50 000 kr per person och år. Saldot räknas om mot godkända arbeten."
      ),
    },
    {
      q: t("landingV2.faq.q3", "Får mina kunder också använda appen?"),
      a: t("landingV2.faq.a3",
        "Ja, utan kostnad. Bjud in hur många kunder du vill. De får en egen vy där de ser hur projektet går och ROT-saldot, och kan godkänna inköp."
      ),
    },
    {
      q: t("landingV2.faq.q4", "Funkar det på bygget?"),
      a: t("landingV2.faq.a4",
        "Ja. Appen körs i mobilens webbläsare. Logga tid, registrera inköp och kommentera direkt från bygget. Den behöver täckning för att spara."
      ),
    },
    {
      q: t("landingV2.faq.q5", "Kan jag exportera min data om jag avslutar?"),
      a: t("landingV2.faq.a5",
        "Ja, alltid. Hela projektarkivet som PDF och Excel, när du vill."
      ),
    },
  ];

  return (
    <section style={{ borderTop: "1px solid var(--lp-hairline)" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "80px 40px" }}>
        <h2
          className="text-center"
          style={{
            fontFamily: '"Fraunces", ui-serif, Georgia, serif',
            fontSize: 36,
            fontWeight: 300,
            letterSpacing: "-0.022em",
            margin: "0 0 32px",
          }}
        >
          {t("landingV2.faq.h2", "Vanliga frågor")}
        </h2>
        <div
          className="flex flex-col"
          style={{
            gap: 1,
            background: "var(--lp-hairline)",
            border: "1px solid var(--lp-hairline)",
            borderRadius: 10,
            overflow: "hidden",
          }}
        >
          {items.map((it, i) => (
            <div key={i} style={{ background: "var(--lp-surface)" }}>
              <button
                onClick={() => setOpen(open === i ? -1 : i)}
                className="w-full flex items-center justify-between text-left bg-transparent border-none cursor-pointer"
                style={{ padding: "18px 20px" }}
              >
                <span style={{ fontSize: 15, fontWeight: 500, letterSpacing: "-0.005em", color: "var(--lp-fg)" }}>
                  {it.q}
                </span>
                {open === i ? (
                  <ChevronDown size={14} style={{ color: "var(--lp-fg-muted)", flexShrink: 0 }} />
                ) : (
                  <ChevronRight size={14} style={{ color: "var(--lp-fg-muted)", flexShrink: 0 }} />
                )}
              </button>
              {open === i && (
                <div style={{ padding: "0 20px 20px", fontSize: 14, color: "var(--lp-fg-muted)", lineHeight: 1.6 }}>
                  {it.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
