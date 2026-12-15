import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { ImageIcon, MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tile } from "@/components/shared/Tile";
import { getDateLocale } from "@/lib/dateFnsLocale";
import { useCurrentProfileId } from "@/hooks/useCurrentProfileId";
import { useUnreadDmCounts } from "@/hooks/useDirectMessages";
import { useLatestMessage } from "@/hooks/useLatestMessage";
import { useInspirationData } from "./inspiration/hooks/useInspirationData";

/** Meddelanden: who wrote last and when, private messages unread first. Opens the messages page. */
export function MessagesTile({ projectId, onOpen }: { projectId: string; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const profileId = useCurrentProfileId();
  const unread = Object.values(useUnreadDmCounts(projectId, profileId ?? "")).reduce((n, c) => n + c, 0);
  const { data: latest, isLoading } = useLatestMessage(projectId, true);
  const when = latest ? formatDistanceToNow(new Date(latest.createdAt), { addSuffix: true, locale: getDateLocale(i18n.language) }) : null;
  return (
    <Tile
      icon={<MessageSquare className="h-3.5 w-3.5" />}
      kicker={t("nav.mobileNav.chat", "Meddelanden")}
      value={
        isLoading
          ? "—"
          : unread > 0
            ? t("overview.tiles.unread", "{{count}} olästa", { count: unread })
            : latest
              ? (latest.authorId === profileId ? t("overview.tiles.you", "Du") : latest.authorName.split(" ")[0]) || t("overview.tiles.latest", "Senaste")
              : t("overview.tiles.noMessages", "Inga än")
      }
      valueClassName="truncate text-foreground"
      sub={latest ? when : isLoading ? undefined : t("overview.tiles.writeFirst", "Skriv till de andra i projektet")}
      onClick={onOpen}
      testId="tile-messages"
    />
  );
}

/** Bilder: how many; the gallery and the moodboard open under the grid. */
export function ImagesTile({ projectId, open, onToggle }: { projectId: string; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const { totalCount, rawData } = useInspirationData(projectId, "all");
  return (
    <Tile
      icon={<ImageIcon className="h-3.5 w-3.5" />}
      kicker={t("overview.imagesHeading", "Bilder")}
      value={!rawData ? "—" : totalCount > 0 ? totalCount : t("overview.tiles.noImages", "Inga än")}
      sub={!rawData ? undefined : totalCount > 0 ? t("overview.tiles.imagesSub", "Före, inspiration och färdigt") : t("overview.tiles.addImages", "Lägg till foton och inspiration")}
      active={open}
      ariaExpanded={open}
      onClick={onToggle}
      testId="tile-images"
    />
  );
}

/** One thing that would help, at the bottom of the page: the only place reminders are shown. × shows the next. */
export function NudgeRow({ text, action, onAction, onDismiss }: { text: string; action?: string; onAction?: () => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground md:gap-3" data-testid="overview-next-step">
      <span className="min-w-0 flex-1">
        {t("overview.tiles.goodToDo", "Bra att göra:")} {text}
      </span>
      {action && onAction && (
        <Button size="sm" variant="outline" className="shrink-0 max-md:h-11" onClick={onAction}>
          {action}
        </Button>
      )}
      <button type="button" onClick={onDismiss} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center hover:text-foreground md:h-9 md:w-9" aria-label={t("common.dismiss", "Stäng")}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
