import { useTranslation } from "react-i18next";
import type { WallFinish } from "./roomObjectShared";
import { wallFinishLines } from "./wallFinishLines";

/** "Väggarna": one line per wall face in the room, what goes on it and how high. */
export function WallFinishList({
  finishes,
  roomId,
  className = "",
  title,
  hint,
}: {
  finishes?: WallFinish[];
  roomId: string;
  className?: string;
  /** Replaces "Väggarna" where the list is not the worker's (the room card, the work). */
  title?: string;
  /** A muted line under the list: where the lines are changed. */
  hint?: string;
}) {
  const { t, i18n } = useTranslation();
  const lines = wallFinishLines(finishes, roomId, (key, fallback, options) => t(key, fallback, options) as string, i18n.language || "sv");
  if (lines.length === 0) return null;
  return (
    <div className={`rounded-lg border border-[var(--rf-hairline,hsl(var(--border)))] p-3 space-y-1.5 ${className}`} data-testid="worker-wall-finishes">
      <div className="text-xs font-medium uppercase text-[var(--rf-fg-muted,hsl(var(--muted-foreground)))]">
        {title ?? t("workerWalls.title", "Väggarna")}
      </div>
      <ul className="space-y-1 text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {hint && <p className="text-xs text-[var(--rf-fg-muted,hsl(var(--muted-foreground)))]">{hint}</p>}
    </div>
  );
}
