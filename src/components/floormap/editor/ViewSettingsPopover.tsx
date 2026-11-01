/**
 * Top-bar view settings for the v2 editor (Figma-style view menu): what the
 * plan shows, as groups with one tick each (Inredning, Golv, El & tak, Mått,
 * Rityta) and details under a small arrow (`PlanLayerGroups`, register in
 * `planLayers.ts`), then the wall colour codes and the phasing switch.
 * (Snapping lives on the magnet beside the zoom.)
 * Only affects what is SHOWN — drawing defaults stay in contextual UI.
 */

import { Calculator, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useMeasurement } from '@/contexts/MeasurementContext';
import { useFloorMapStore } from '../store';
import type { Unit as DisplayUnit } from '../utils/formatting';
import { useEditorUiStore } from './state/uiStore';
import type { DimensionReference } from './geometry/faceLength';
import { setPlanInstructions, setPlanPhaseStage, setPlanPhasing, usePlanPhaseStage, usePlanPhasing } from './phaseState';
import { useInstructionsShown } from './instructions/InstructionCallouts';
import type { PhaseStage } from './phase';
import { Choice } from '../details/panelParts';
import { PlanLayerGroups } from './PlanLayerGroups';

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

/** A small row under an open detail: label left, control right. */
const SubRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 py-1 pl-7 pr-1">
    <Label className="text-xs font-normal text-muted-foreground">{label}</Label>
    {children}
  </div>
);

export const ViewSettingsPopover = () => {
  const { t } = useTranslation();
  const { units: systemUnits } = useMeasurement();
  // The display-unit setting knows mm/cm/m only; imperial lengths follow the
  // measurement system instead, so inch/ft/yd buttons here would do nothing.
  const displayUnits = systemUnits.filter((u): u is DisplayUnit => u === 'mm' || u === 'cm' || u === 'm');
  const { projectSettings, setGridInterval, toggleFinishLabels, setDimensionReference, setUnit } = useFloorMapStore();
  const phasing = usePlanPhasing();
  const instructionsShown = useInstructionsShown();
  const phaseStage = usePlanPhaseStage();
  // Ticked patterns on a plan whose floors have none show nothing: say so, and where they are chosen (blind review 22 okt).
  const anyPattern = useFloorMapStore((s) =>
    s.shapes.some((r) => r.type === 'room' && (!s.currentPlanId || !r.planId || r.planId === s.currentPlanId) && (!!r.surfacePattern || !!r.floorZones?.some((z) => !!z.pattern))),
  );

  const dimensionReference = (
    <div className="pb-1">
      <SubRow label={t('canvas.dimensionReference', 'Måtten visar')}>
        <div className="flex gap-1" role="radiogroup" data-testid="dimension-reference">
          {DIMENSION_REFERENCES.map((option) => (
            <Button
              key={option.value}
              role="radio"
              aria-checked={projectSettings.dimensionReference === option.value}
              variant={projectSettings.dimensionReference === option.value ? 'default' : 'outline'}
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => setDimensionReference(option.value)}
            >
              {t(option.labelKey, option.fallback)}
            </Button>
          ))}
        </div>
      </SubRow>
      <p className="pl-7 pr-1 text-[11px] leading-snug text-muted-foreground">
        {t('canvas.dimensionReferenceHint', 'Insidan: det du mäter med tumstock längs väggen. Mittlinjen: från väggmitt till väggmitt.')}
      </p>
    </div>
  );

  const noPatterns = (
    <p className="pb-1 pl-7 pr-1 text-[11px] leading-snug text-muted-foreground" data-testid="plan-layer-no-patterns">
      {t('planLayers.noPatterns', 'Inget rum har ett golvmönster än. Klicka på ett rum och välj golv i Golvdetaljer, så ritas mönstret här.')}
    </p>
  );

  const gridSpacing = (
    <SubRow label={t('canvas.gridSpacing', 'Rutnätstäthet')}>
      <Select value={projectSettings.gridInterval.toString()} onValueChange={(value) => setGridInterval(parseInt(value, 10))}>
        <SelectTrigger className="h-7 w-32 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="z-[80]">
          {GRID_INTERVAL_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value.toString()}>
              {t(option.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SubRow>
  );

  const unit =
    displayUnits.length > 0 ? (
      <SubRow label={t('canvas.displayUnit', 'Enhet')}>
        <div className="flex gap-1">
          {displayUnits.map((u) => (
            <Button
              key={u}
              variant={projectSettings.unit === u ? 'default' : 'outline'}
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => setUnit(u)}
            >
              {u}
            </Button>
          ))}
        </div>
      </SubRow>
    ) : null;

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
      <PopoverContent align="end" sideOffset={8} className="z-[70] max-h-[calc(100vh-5rem)] w-80 overflow-y-auto">
        <p className="mb-1.5 text-[11px] leading-snug text-muted-foreground">
          {t('planLayers.intro', 'Bocka ur det du inte vill se på ritningen. Pilen visar vad som ingår.')}
        </p>
        <PlanLayerGroups extras={{ wallDimensions: dimensionReference, floorPatterns: anyPattern ? null : noPatterns, grid: projectSettings.gridVisible ? gridSpacing : null, canvas: unit }} />

        <Separator className="my-3" />

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="v2-show-finish-labels" className="text-sm font-normal">
              {t('canvas.showFinishLabels', 'Färgkoder på väggar')}
            </Label>
            <Switch id="v2-show-finish-labels" checked={projectSettings.showFinishLabels} onCheckedChange={toggleFinishLabels} />
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="v2-show-instructions" className="text-sm font-normal">
                {t('floormap.instructions.switch', 'Instruktioner i marginalen')}
              </Label>
              <Switch id="v2-show-instructions" checked={instructionsShown} onCheckedChange={setPlanInstructions} data-testid="view-instructions" />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              {t('floormap.instructions.switchHint', 'Varje instruktion du skrivit på ett objekt eller en dörr står i marginalen, med en streckad linje till det den gäller. Fler än åtta blir en numrerad lista.')}
            </p>
          </div>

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
            {phasing && (
              <>
                <Choice<PhaseStage>
                  label={t('phase.stage', 'Visa på ritningen')}
                  options={[
                    { value: 'all', label: t('phase.stageAll', 'Allt') },
                    { value: 'before', label: t('phase.stageBefore', 'Det som rivs') },
                    { value: 'after', label: t('phase.stageAfter', 'Färdigt') },
                  ]}
                  value={phaseStage}
                  onPick={setPlanPhaseStage}
                  testPrefix="view-phase-stage"
                />
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground" data-testid="view-phase-stage-hint">
                  {phaseStage === 'before'
                    ? t('phase.stageBeforeHint', 'Rivningsplanen: det som står i dag, med det som rivs streckat. Det nya syns inte.')
                    : phaseStage === 'after'
                      ? t('phase.stageAfterHint', 'Så blir det: det som står kvar och det nya. Det som rivs syns inte.')
                      : t('phase.stageAllHint', 'Befintligt, rivs och nytt på samma ritning.')}
                </p>
              </>
            )}
          </div>
        </div>
        <Separator className="my-3" />
        <button
          type="button"
          className="mb-3 flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left hover:bg-gray-50"
          onClick={() => useEditorUiStore.getState().setPlanTakeoffOpen(true)}
          data-testid="view-settings-plan-takeoff"
        >
          <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex min-w-0 flex-col">
            <span className="text-sm">{t('planTakeoff.open', 'Mängder för hela planen')}</span>
            <span className="text-[11px] leading-snug text-muted-foreground">
              {t('planTakeoff.openHint', 'Golv, vägg, list och antal uttag och skåp i alla rum, att kopiera in i en offert.')}
            </span>
          </span>
        </button>
        <button
          type="button"
          // Keys and a mouse: nothing to show on a phone.
          className="flex w-full items-center justify-between text-xs text-muted-foreground hover:text-foreground max-md:hidden"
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
