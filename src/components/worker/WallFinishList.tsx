import { useTranslation } from "react-i18next";
import type { WallFinish } from "./roomObjectShared";
import { wallFinishLines } from "./wallFinishLines";

/** "Väggarna": one line per wall face in the room, what goes on it and how high. */
export function WallFinishList({ finishes, roomId, className = "" }: { finishes?: WallFinish[]; roomId: string; className?: string }) {
  const { t, i18n } = useTranslation();
  const lines = wallFinishLines(finishes, roomId, (key, fallback, options) => t(key, fallback, options) as string, i18n.language || "sv");
  if (lines.length === 0) return null;
  return (
    <div className={`rounded-lg border border-[var(--rf-hairline)] p-3 space-y-1.5 ${className}`} data-testid="worker-wall-finishes">
      <div className="text-xs font-medium uppercase text-[var(--rf-fg-muted)]">
        {t("workerWalls.title", "Väggarna")}
      </div>
      <ul className="space-y-1 text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
