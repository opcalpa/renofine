/**
 * The points the el/VVS estimate is made of, as the drawing counted them:
 * "Räknat ur ritningen: 6 uttag, 2 brytare, 4 spots" (takeoff-from-the-drawing
 * step 4). Rooms linked to the task but drawn without points say so, since
 * they are still estimated per m².
 */
import { useTranslation } from "react-i18next";
import type { PointGroup } from "@/lib/pointEstimate";
import type { PointEstimate } from "@/lib/materialRecipes";

const GROUP_FALLBACK: Record<PointGroup, [string, string]> = {
  outlet: ["{{count}} outlet", "{{count}} outlets"],
  switch: ["{{count}} switch", "{{count}} switches"],
  spot: ["{{count}} spot", "{{count}} spots"],
  lamp: ["{{count}} light", "{{count}} lights"],
  tap: ["{{count}} tap", "{{count}} taps"],
  wc: ["{{count}} WC", "{{count}} WCs"],
  drain: ["{{count}} floor drain", "{{count}} floor drains"],
  machine: ["{{count}} washer or dishwasher", "{{count}} washers or dishwashers"],
};

export function usePointGroupWords() {
  const { t } = useTranslation();
  return (groups: PointEstimate["groups"]) =>
    groups
      .map((g) => t(`estimatePoints.group.${g.group}`, { count: g.count, defaultValue: GROUP_FALLBACK[g.group][g.count === 1 ? 0 : 1] }))
      .join(", ");
}

export function PointsSentence({ points }: { points: PointEstimate }) {
  const { t } = useTranslation();
  const words = usePointGroupWords();
  return (
    <div className="text-xs space-y-0.5" data-testid="smart-estimate-points">
      <p>
        <span className="text-muted-foreground">{t("estimatePoints.fromDrawing", "Counted from the drawing:")}</span>{" "}
        <span className="font-medium">{words(points.groups)}</span>
      </p>
      {points.areaSqm > 0 && (
        <p className="text-[11px] text-muted-foreground">
          {t("estimatePoints.undrawnRooms", "Rooms without points on the drawing are counted per m² floor, as before.")}
        </p>
      )}
    </div>
  );
}
