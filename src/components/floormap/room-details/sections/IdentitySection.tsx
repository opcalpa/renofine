import { useState } from "react";
import { useTranslation } from "react-i18next";
import { appLocale } from "@/lib/appLocale";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { IdentitySectionProps } from "../types";

// Compact dimension table row: label | input | unit
function DimRow({
  label,
  unit,
  value,
  min,
  max,
  tooltip,
  readOnly = false,
  onChange,
}: {
  label: string;
  unit: string;
  value: number | null;
  step?: number;
  min?: number;
  max?: number;
  tooltip?: string;
  readOnly?: boolean;
  onChange?: (v: number | null) => void;
}) {
  // A text field, not type="number": a number field drops "2,2" before the code
  // sees it, so a Swedish 2,2 m became 22 m (card nattprov-decimalkomma-i-rummatt).
  // While typing, the field shows what was typed; otherwise the value in the
  // app's own number format.
  const [draft, setDraft] = useState<string | null>(null);
  const formatted =
    value != null
      ? value.toLocaleString(appLocale(), { maximumFractionDigits: 2, useGrouping: false })
      : "";

  return (
    <div className="py-1.5">
      <div className="flex items-center gap-2">
        <span
          className="flex-1 text-sm text-muted-foreground truncate"
          title={tooltip}
        >
          {label}
        </span>
        {readOnly ? (
          <span className="w-20 text-right text-sm tabular-nums text-muted-foreground pr-1">
            {value != null ? formatted : "—"}
          </span>
        ) : (
          <input
            type="text"
            inputMode="decimal"
            placeholder="—"
            value={draft ?? formatted}
            onFocus={() => setDraft(formatted)}
            onBlur={() => setDraft(null)}
            onChange={(e) => {
              const raw = e.target.value;
              setDraft(raw);
              const cleaned = raw.trim().replace(/\s/g, "").replace(",", ".");
              if (cleaned === "") {
                onChange?.(null);
                return;
              }
              const v = Number(cleaned);
              if (!Number.isFinite(v)) return;
              if ((min != null && v < min) || (max != null && v > max)) return;
              onChange?.(v);
            }}
            className="w-20 text-right text-sm tabular-nums bg-transparent border border-transparent hover:border-input focus:border-primary rounded px-1.5 py-0.5 outline-none transition-colors"
          />
        )}
        <span className="w-7 shrink-0 text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

export function IdentitySection({
  formData,
  updateFormData,
  areaSqm,
  perimeterMm,
  ceilingFromWallsMm,
  createdAt,
}: IdentitySectionProps) {
  const { t } = useTranslation();

  // Auto-calculate area from width × depth
  const handleWidthChange = (mm: number | undefined) => {
    const updates: Partial<typeof formData> = { width_mm: mm };
    if (mm && formData.depth_mm) {
      updates.area_sqm = (mm * formData.depth_mm) / 1_000_000;
    }
    updateFormData(updates);
  };

  const handleDepthChange = (mm: number | undefined) => {
    const updates: Partial<typeof formData> = { depth_mm: mm };
    if (mm && formData.width_mm) {
      updates.area_sqm = (formData.width_mm * mm) / 1_000_000;
    }
    updateFormData(updates);
  };

  // Computed wall area for display
  const ceilingHeightM = (ceilingFromWallsMm ?? formData.ceiling_height_mm) / 1000;
  const wallArea = perimeterMm ? (perimeterMm / 1000) * ceilingHeightM : null;
  const paintableWallArea = wallArea && formData.non_paintable_area_sqm
    ? Math.max(0, wallArea - formData.non_paintable_area_sqm)
    : wallArea;

  return (
    <div>
        {/* Area mismatch warning */}
        {formData.width_mm && formData.depth_mm && formData.area_sqm !== undefined && (() => {
          const computed = (formData.width_mm! * formData.depth_mm!) / 1_000_000;
          const diff = Math.abs(formData.area_sqm! - computed);
          if (diff < 0.01) return null;
          return (
            <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 mb-2">
              <TriangleAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <div className="flex-1">
                <span>{t('rooms.areaMismatch', 'Ytan stämmer inte med bredd × djup')} ({computed.toFixed(2)} m²). </span>
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-xs text-amber-800 underline"
                  onClick={() => updateFormData({ width_mm: undefined, depth_mm: undefined })}
                >
                  {t('rooms.clearWidthDepth', 'Rensa bredd/djup')}
                </Button>
              </div>
            </div>
          );
        })()}

        <div className="divide-y divide-border/50">
          {/* Bredd */}
          <DimRow
            label={t('rooms.width', 'Bredd')}
            unit="m"
            value={formData.width_mm != null ? formData.width_mm / 1000 : null}
            step={0.01}
            min={0.1}
            onChange={(m) => handleWidthChange(m != null ? Math.round(m * 1000) : undefined)}
          />
          {/* Djup */}
          <DimRow
            label={t('rooms.depth', 'Djup')}
            unit="m"
            value={formData.depth_mm != null ? formData.depth_mm / 1000 : null}
            step={0.01}
            min={0.1}
            onChange={(m) => handleDepthChange(m != null ? Math.round(m * 1000) : undefined)}
          />
          {/* Takhöjd: a drawn room's is its walls' height, read here and changed on the wall */}
          {ceilingFromWallsMm != null ? (
            <div>
              <DimRow
                label={t('identitySection.ceilingHeight', 'Takhöjd')}
                unit="m"
                value={ceilingHeightM}
                readOnly
              />
              <p className="pb-1.5 text-[11px] text-muted-foreground">
                {t('rooms.ceilingFromWalls', 'Läses från väggarna. Ändra höjden på väggen i ritningen.')}
              </p>
            </div>
          ) : (
            <DimRow
              label={t('identitySection.ceilingHeight', 'Takhöjd')}
              unit="m"
              value={formData.ceiling_height_mm / 1000}
              step={0.01}
              min={1}
              max={10}
              onChange={(m) => updateFormData({ ceiling_height_mm: m != null ? Math.round(m * 1000) : 2400 })}
            />
          )}
          {/* Yta */}
          <DimRow
            label={t('rooms.area', 'Yta')}
            unit="m²"
            value={formData.area_sqm ?? null}
            step={0.01}
            min={0}
            onChange={(v) => updateFormData({ area_sqm: v ?? undefined })}
          />
          {/* Icke-målningsbar yta */}
          <DimRow
            label={t('rooms.nonPaintableArea', 'Icke-målningsbar yta')}
            unit="m²"
            value={formData.non_paintable_area_sqm ?? null}
            step={0.1}
            min={0}
            tooltip={t('rooms.nonPaintableAreaHint', 'Fönster, garderober, dörrar m.m. som dras av från väggyta vid färgberäkning')}
            onChange={(v) => updateFormData({ non_paintable_area_sqm: v ?? undefined })}
          />

          {/* Computed rows — read-only */}
          {wallArea !== null && (
            <DimRow
              label={t('rooms.wallArea', 'Väggarea')}
              unit="m²"
              value={wallArea}
              readOnly
            />
          )}
          {wallArea !== null && formData.non_paintable_area_sqm ? (
            <DimRow
              label={t('rooms.paintableWallArea', 'Målningsbar väggyta')}
              unit="m²"
              value={paintableWallArea ?? null}
              readOnly
            />
          ) : null}
        </div>
    </div>
  );
}
