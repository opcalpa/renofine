import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Check, MessageSquare } from "lucide-react";
import { useCommentTranslation } from "@/hooks/useCommentTranslation";
import type { FieldInboxSettledItem } from "@/hooks/useFieldInbox";

/** What the site reported in the last day that needs no answer: under "Från bygget", never among what waits. */
export function FieldSettledList({ items }: { items: FieldInboxSettledItem[] }) {
  const { t } = useTranslation();
  const { ensureTranslations, getTranslatedContent } = useCommentTranslation();

  useEffect(() => {
    const words = items.filter((s) => s.content.trim()).map((s) => ({ id: s.id, content: s.content }));
    if (words.length > 0) void ensureTranslations(words);
  }, [items, ensureTranslations]);

  if (items.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="field-settled">
      <h3 className="text-sm font-medium text-muted-foreground">{t("fieldInbox.settledDay", "Senaste dygnet · inget att göra")}</h3>
      {items.map((s) => {
        const at = new Date(s.createdAt);
        const Icon = s.intent === "klart" ? Check : MessageSquare;
        return (
          <div key={s.id} className="flex items-center gap-3 rounded-lg bg-muted/50 px-3.5 py-2.5 text-sm">
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-grow truncate">
              {s.authorName ? `${s.authorName}: ` : ""}
              <span className="text-muted-foreground">{getTranslatedContent(s.id, s.content)}</span>
            </span>
            {s.context && <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{s.context}</span>}
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {at.toDateString() !== new Date().toDateString() && `${t("fieldInbox.yesterday", "i går")} `}
              {at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        );
      })}
    </div>
  );
}
