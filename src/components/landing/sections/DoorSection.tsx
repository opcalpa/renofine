import { useTranslation } from "react-i18next";

interface DoorSectionProps {
  /** The same way in as the hero: draw on a computer, add the floor plan on a phone. */
  onStart: () => void;
  desktop: boolean;
}

const FAQ: { key: string; q: string; a: string }[] = [
  { key: "2", q: "Hanterar Renofine ROT-avdraget korrekt?", a: "Ja. Vi följer Skatteverkets regler för ROT-arbete: 30 % av arbetskostnaden, max 50 000 kr per person och år. Saldot räknas om mot godkända arbeten." },
  { key: "1", q: "Hur lång tid tar det att komma igång?", a: "Några minuter. Rita upp bostaden eller lägg in planritningen, så finns projektet med sina rum." },
  { key: "4", q: "Funkar det på bygget?", a: "Ja. Appen körs i mobilens webbläsare. Logga tid, registrera inköp och kommentera direkt från bygget." },
  { key: "3", q: "Får mina kunder också använda appen?", a: "Ja, utan kostnad. De får en egen vy där de ser hur projektet går och ROT-saldot, och kan godkänna inköp." },
  { key: "5", q: "Kan jag exportera min data om jag avslutar?", a: "Ja, alltid. Hela projektarkivet som PDF och Excel, när du vill." },
  { key: "6", q: "Vad är Renaida? Måste jag kunna AI?", a: "Nej. Renaida är assistenten i appen. Du skriver eller fotograferar, Renaida föreslår och du bekräftar." },
];

/** The questions that stop someone from starting. "Hur lång tid" is answered by "Inget konto för att börja", and
 * Renaida is a question the page never raises (startsidan mot ett syfte, 16 nov). */
const ON_THE_PAGE = new Set(["2", "4", "3", "5"]);

/**
 * The door: the price in one line, the same button as the hero, the questions folded, and the
 * founder in three sentences. Replaces pricing, FAQ, testimonial and the final call to action.
 */
export function DoorSection({ onStart, desktop }: DoorSectionProps) {
  const { t } = useTranslation();
  return (
    <section id="pricing" className="border-t" style={{ borderColor: "var(--lp-hairline)" }}>
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-1 gap-12 px-4 py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-24 md:px-12 md:py-24">
        <div className="flex flex-col gap-6">
          <h2
            className="m-0 text-[32px] leading-[1.05] md:text-[48px]"
            style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.025em", color: "var(--lp-fg)" }}
          >
            {t("landingV2.pricing.h2", "Kostnadsfritt så länge vi bygger.")}
          </h2>
          <p className="m-0 text-[17px] leading-[1.5]" style={{ color: "var(--lp-fg-muted)" }}>
            {t(
              "landingV2.pricing.sub",
              "Du får hela verktyget, vi får veta vad som funkar. Inget kort. När betalplanerna kommer får du som var med tidigt ett lägre pris."
            )}
          </p>
          <button
            type="button"
            onClick={onStart}
            data-testid="landing-door-cta"
            className="inline-flex h-[52px] cursor-pointer items-center justify-center self-stretch rounded-full border px-7 text-base font-medium md:h-[50px] md:self-start"
            style={{ background: "transparent", borderColor: "var(--lp-fg)", color: "var(--lp-fg)" }}
          >
            {desktop ? t("landingV3.hero.cta", "Rita upp bostaden") : t("landingV3.hero.ctaMobile", "Lägg in planritningen")}
          </button>
          <figure className="m-0 mt-6 flex flex-col gap-2">
            <blockquote className="m-0 text-[15px] leading-[1.6]" style={{ color: "var(--lp-fg-muted)" }}>
              {t(
                "landingV2.testimonial.quote",
                "”Jag byggde Renofine för att jag var trött på att jaga kvitton i mejlen och budgetar i Excel. Nu fotar jag kvittot så bokför appen det åt mig. Det är sån hjälp jag ville ha. Vi är inte många än, men verktyget finns här.”"
              )}
            </blockquote>
            <figcaption className="text-[14px]" style={{ color: "var(--lp-fg)" }}>
              Carl Palmquist, {t("landingV3.door.founderRole", "grundare")}
            </figcaption>
          </figure>
        </div>
        <div>
          <h3 className="m-0 mb-2 text-[13px] font-medium" style={{ color: "var(--lp-fg-muted)" }}>
            {t("landingV2.faq.h2", "Vanliga frågor")}
          </h3>
          {FAQ.filter((item) => ON_THE_PAGE.has(item.key)).map((item) => (
            <details key={item.key} className="group border-t" style={{ borderColor: "var(--lp-hairline)" }}>
              <summary
                className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[17px] [&::-webkit-details-marker]:hidden"
                style={{ color: "var(--lp-fg)" }}
              >
                {t(`landingV2.faq.q${item.key}`, item.q)}
                <span aria-hidden className="shrink-0 transition-transform group-open:rotate-45" style={{ color: "var(--lp-fg-muted)" }}>
                  +
                </span>
              </summary>
              <p className="m-0 max-w-[620px] pb-5 text-[15px] leading-[1.6]" style={{ color: "var(--lp-fg-muted)" }}>
                {t(`landingV2.faq.a${item.key}`, item.a)}
              </p>
            </details>
          ))}
          <div className="border-t" style={{ borderColor: "var(--lp-hairline)" }} />
        </div>
      </div>
    </section>
  );
}
