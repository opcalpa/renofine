import { useTranslation } from "react-i18next";
import { getWeek, format } from "date-fns";
import { sv, enUS } from "date-fns/locale";

interface HeroSectionProps {
  projectName: string;
  address?: string | null;
  description?: string | null;
}

export function HeroSection({ projectName, address, description }: HeroSectionProps) {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const locale = i18n.language === "sv" ? sv : enUS;
  const week = getWeek(now, { weekStartsOn: 1 });
  const dateStr = format(now, "d MMMM yyyy", { locale });

  const displayName = address || projectName;

  return (
    <div>
      <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground mb-2">
        {t("customerView.hero.kicker", { week, date: dateStr, defaultValue: "Rapport . vecka {{week}} . {{date}}" })}
      </div>
      <h1 className="font-display text-3xl md:text-4xl font-normal tracking-[-0.028em] leading-tight mb-0">
        {displayName}<span className="text-muted-foreground/40">.</span>
      </h1>
      {description && (
        <p className="text-sm text-muted-foreground mt-2 line-clamp-2 leading-relaxed max-w-[620px]">
          {description}
        </p>
      )}
    </div>
  );
}
