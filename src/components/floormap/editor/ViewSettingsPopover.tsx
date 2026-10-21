/**
 * Top-bar view settings for the v2 editor (Figma-style view menu):
 * grid, wall dimensions, room area labels and display unit. (Snapping lives
 * on the magnet beside the zoom.)
 * Only affects what is SHOWN — drawing defaults stay in contextual UI.
 */

import { SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useMeasurement } from '@/contexts/MeasurementContext';
import { useFloorMapStore } from '../store';
import type { Unit as DisplayUnit } from '../utils/formatting';
import { useEditorUiStore } from './state/uiStore';
import type { DimensionReference } from './geometry/faceLength';
import { setPlanPhasing, usePlanPhasing } from './phaseState';

const GRID_INTERVAL_OPTIONS = [
  { value: 50, labelKey: 'canvas.gridFine' },
  { value: 100, labelKey: 'canvas.grid10cm' },
  { value: 250, labelKey: 'canvas.grid25cm' },
  { value: 500, labelKey: 'canvas.gridStandard' },
  { value: 1000, labelKey: 'canvas.grid1m' },
  { value: 2000, labelKey: 'canvas.gridCoarse' },
];

const DIMENSION_REFERENCES: { value: DimensionReference; labelKey: string; fallback: string }[] = [
  { value: 'inside', labelKey: 'canvas.dimensionInside', fallback: 'Insidan' },
  { value: 'centre', labelKey: 'canvas.dimensionCentre', fallback: 'Mittlinjen' },
];

export const ViewSettingsPopover = () => {
  const { t } = useTranslation();
  const { units: systemUnits } = useMeasurement();
  // The display-unit setting knows mm/cm/m only; imperial lengths follow the
  // measurement system instead, so inch/ft/yd buttons here would do nothing.
  const displayUnits = systemUnits.filter((u): u is DisplayUnit => u === 'mm' || u === 'cm' || u === 'm');
  const {
    projectSettings,
    toggleGrid,
    setGridInterval,
    toggleDimensions,
    toggleAreaLabels,
    toggleSurfacePatterns,
    toggleFinishLabels,
    setDimensionReference,
    toggleObjectCategory,
    setUnit,
  } = useFloorMapStore();
  const surfacesVisible = !projectSettings.hiddenObjectCategories.includes('surface');
  const phasing = usePlanPhasing();


  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"
          title={t('floormap.viewSettings', 'Visning')}
          data-testid="view-settings-trigger"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden lg:inline">{t('floormap.viewSettings', 'Visning')}</span>
        </Button>
      </PopoverTrigger>
      {/* z above the demo banner (z-[59]) which otherwise covers the top rows */}
      <PopoverContent align="end" sideOffset={8} className="w-72 z-[70]">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-grid" className="text-sm font-normal">
              {t('canvas.showGrid', 'Visa rutnät')}
            </Label>
            <Switch
              id="v2-show-grid"
              checked={projectSettings.gridVisible}
              onCheckedChange={toggleGrid}
            />
          </div>

          {projectSettings.gridVisible && (
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm font-normal text-muted-foreground">
                {t('canvas.gridSpacing', 'Rutnätstäthet')}
              </Label>
              <Select
                value={projectSettings.gridInterval.toString()}
                onValueChange={(value) => setGridInterval(parseInt(value, 10))}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GRID_INTERVAL_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value.toString()}>
                      {t(option.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Separator />

          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-dimensions" className="text-sm font-normal">
              {t('canvas.showDimensions', 'Visa väggmått')}
            </Label>
            <Switch
              id="v2-show-dimensions"
              checked={projectSettings.showDimensions}
              onCheckedChange={toggleDimensions}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <Label className="text-sm font-normal">
                {t('canvas.dimensionReference', 'Måtten visar')}
              </Label>
              <div className="flex gap-1" role="radiogroup" data-testid="dimension-reference">
                {DIMENSION_REFERENCES.map((option) => (
                  <Button
                    key={option.value}
                    role="radio"
                    aria-checked={projectSettings.dimensionReference === option.value}
                    variant={projectSettings.dimensionReference === option.value ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => setDimensionReference(option.value)}
                  >
                    {t(option.labelKey, option.fallback)}
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              {t('canvas.dimensionReferenceHint', 'Insidan: det du mäter med tumstock längs väggen. Mittlinjen: från väggmitt till väggmitt.')}
            </p>
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-areas" className="text-sm font-normal">
              {t('canvas.showAreaLabels', 'Visa rumsareor')}
            </Label>
            <Switch
              id="v2-show-areas"
              checked={projectSettings.showAreaLabels}
              onCheckedChange={toggleAreaLabels}
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-surfaces" className="text-sm font-normal">
              {t('canvas.surfaceVisibility', 'Ytor & färg')}
            </Label>
            <Switch
              id="v2-show-surfaces"
              checked={surfacesVisible}
              onCheckedChange={() => toggleObjectCategory('surface')}
            />
          </div>

          {surfacesVisible && (
            <div className="flex items-center justify-between">
              <Label htmlFor="v2-show-patterns" className="text-sm font-normal">
                {t('canvas.showFloorPatterns', 'Ytmönster (golv & vägg)')}
              </Label>
              <Switch
                id="v2-show-patterns"
                checked={projectSettings.showSurfacePatterns}
                onCheckedChange={toggleSurfacePatterns}
              />
            </div>
          )}

          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-finish-labels" className="text-sm font-normal">
              {t('canvas.showFinishLabels', 'Färgkoder på väggar')}
            </Label>
            <Switch
              id="v2-show-finish-labels"
              checked={projectSettings.showFinishLabels}
              onCheckedChange={toggleFinishLabels}
            />
          </div>

          <Separator />

          <div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="v2-show-phasing" className="text-sm font-normal">
                {t('phase.showSwitch', 'Visa befintligt, rivs och nytt')}
              </Label>
              <Switch id="v2-show-phasing" checked={phasing} onCheckedChange={setPlanPhasing} data-testid="view-phasing" />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {phasing
                ? t('phase.switchOnHint', 'Rivs ritas streckad, nytt mörkare. Det du ritar nu blir nytt. Välj fas i en väggs eller ett objekts detaljer.')
                : t('phase.switchOffHint', 'För en ombyggnad: visar på ritningen vad som rivs och vad som byggs nytt.')}
            </p>
          </div>

          {displayUnits.length > 0 && (
            <>
              <Separator />

              <div className="flex items-center justify-between gap-3">
                <Label className="text-sm font-normal">
                  {t('canvas.displayUnit', 'Enhet')}
                </Label>
                <div className="flex gap-1">
                  {displayUnits.map((unit) => (
                    <Button
                      key={unit}
                      variant={projectSettings.unit === unit ? 'default' : 'outline'}
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setUnit(unit)}
                    >
                      {unit}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <Separator className="my-3" />
        <button
          type="button"
          className="flex w-full items-center justify-between text-xs text-muted-foreground hover:text-foreground"
          onClick={() => useEditorUiStore.getState().setShortcutsOpen(true)}
          data-testid="view-settings-shortcuts"
        >
          {t('floormap.shortcuts.open', 'Visa kortkommandon')}
          <kbd className="rounded border bg-gray-50 px-1.5 font-mono text-[11px]">?</kbd>
        </button>
      </PopoverContent>
    </Popover>
  );
};
