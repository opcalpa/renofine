import { useTranslation } from "react-i18next";

export type StageTarget = { tab: "drawing" | "rooms" | "budget" | "purchases" | "customer"; view?: "floor" | "elevation" | "3d" };

interface ChainSectionProps {
  /** Show this part of the example: in the scene above on a computer, in the app on a phone. */
  onShow: (target: StageTarget) => void;
}

const STEPS: { key: string; target: StageTarget; title: string; body: string }[] = [
  {
    key: "plan",
    target: { tab: "drawing", view: "elevation" },
    title: "Planritningen",
    body: "Rita upp bostaden med riktiga mått, eller lägg in planritningen från mäklaren eller arkitekten. Väggvyn visar var skåp, kakel och uttag sitter.",
  },
  {
    key: "budget",
    target: { tab: "budget" },
    title: "Budgeten, rum för rum",
    body: "Rummen ger mängderna: golv och väggar i m², lister i meter. Arbetena prissätts per rum, och offerten får ROT-avdraget enligt Skatteverkets regler.",
  },
  {
    key: "purchases",
    target: { tab: "purchases" },
    title: "Inköpen",
    body: "Fotografera kvittot eller fakturan. Beloppet hamnar på rätt rad, mot materialet som var planerat.",
  },
  {
    key: "customer",
    target: { tab: "customer" },
    title: "Kundvyn",
    body: "Kunden ser vad som är gjort och vad som är på gång, utan att ringa. Kostnad och marginal syns aldrig för kunden.",
  },
];

/**
 * The chain under the scene: four steps, numbered because they are a sequence (drawing → budget →
 * purchases → the client). The scene above is the picture; each step's button opens its part there.
 */
export function ChainSection({ onShow }: ChainSectionProps) {
  const { t } = useTranslation();
  return (
    <section id="features" className="border-t" style={{ borderColor: "var(--lp-hairline)" }}>
      <div className="mx-auto w-full max-w-[1280px] px-4 py-16 md:px-12 md:py-24">
        <h2
          className="m-0 max-w-[720px] text-[32px] leading-[1.05] md:text-[48px]"
          style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.025em", color: "var(--lp-fg)" }}
        >
          {t("landingV3.chain.h2", "Från planritning till slutbesiktning.")}
        </h2>
        <p className="mb-0 mt-4 max-w-[560px] text-[17px] leading-[1.5]" style={{ color: "var(--lp-fg-muted)" }}>
          {t("landingV3.chain.sub", "Samma projekt som ovanför, steg för steg.")}
        </p>
        <ol className="m-0 mt-10 grid list-none grid-cols-1 gap-x-12 p-0 md:mt-14 md:grid-cols-2">
          {STEPS.map((step, i) => (
            <li
              key={step.key}
              className="flex flex-col gap-3 border-t py-7"
              style={{ borderColor: "var(--lp-hairline)" }}
              data-testid={`chain-step-${step.key}`}
            >
              <span className="font-mono text-[12px] tracking-[0.04em]" style={{ color: "var(--lp-fg-muted)" }}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3
                className="m-0 text-[24px] leading-[1.15]"
                style={{ fontFamily: '"Fraunces", ui-serif, Georgia, serif', fontWeight: 500, letterSpacing: "-0.02em", color: "var(--lp-fg)" }}
              >
                {t(`landingV3.chain.${step.key}.title`, step.title)}
              </h3>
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
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
