/**
 * Visa ▾: the one place that answers "what do I see" (avskalning 31 okt, kort 2).
 * The sheets on top (Allt, Planritning, Golv, El & tak, `sheets.ts`), under them
 * the groups as Eget urval (`PlanLayerGroups`, register in `planLayers.ts`), then
 * the switches: instructions, befintligt/rivs/nytt, colour codes. The trigger
 * names the sheet the switches match. Actions (versions, export, quantities,
 * shortcuts) live in the plan menu and ⋮, not here.
 * Only affects what is SHOWN — drawing defaults stay in contextual UI.
 */

import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, ListFilter, ListTree, Settings } from 'lucide-react';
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
import type { DimensionReference } from './geometry/faceLength';
import { setPlanInstructions, setPlanPhaseStage, setPlanPhasing, usePlanPhaseStage, usePlanPhasing } from './phaseState';
import { useInstructionsShown } from './instructions/InstructionCallouts';
import type { PhaseStage } from './phase';
import { Choice } from '../details/panelParts';
import { PlanLayerGroups } from './PlanLayerGroups';
import { useEditorUiStore } from './state/uiStore';
import { useInvertDrag } from '../3d/hooks/useInvertDrag';
import { SHEETS, activeSheet, sheetSettings } from './sheets';
import { useTreeStore } from './layersTree/treeStore';
import { focusableRooms, showOnlyRoom, showWholeHome } from './roomFocus';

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
  <div className="flex items-center justify-between gap-3 py-1 pl-1 pr-1">
    <Label className="text-xs font-normal text-muted-foreground">{label}</Label>
    {children}
  </div>
);

const WHOLE_HOME = 'all';

/** Visa bara rummet (17 dec): one room in every view, or the whole home. The same switch as the room's own menu. */
function RoomFocusChoice({ onPicked }: { onPicked: () => void }) {
  const { t } = useTranslation();
  const focus = useEditorUiStore((s) => s.roomFocus);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const shapes = useFloorMapStore((s) => s.shapes);
  const rooms = focusableRooms(shapes, planId);
  if (!rooms.length) return null;
  return (
    <>
      <div className="px-1.5 pb-1">
        <SubRow label={t('floormap.roomFocus.choice', 'Visa')}>
          <Select value={focus?.roomId ?? WHOLE_HOME} onValueChange={(v) => {
              if (v === WHOLE_HOME) showWholeHome();
              else showOnlyRoom(v);
              onPicked();
            }}>
            <SelectTrigger className="h-7 w-44 text-xs" data-testid="view-room-focus">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-[80]">
              <SelectItem value={WHOLE_HOME}>{t('floormap.roomFocus.wholeHome', 'Hela bostaden')}</SelectItem>
              {rooms.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {t('floormap.roomFocus.onlyRoom', 'Bara {{name}}', { name: r.name?.trim() || t('floormap.roomFocus.unnamed', 'Rum utan namn') })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SubRow>
        <p className="pl-1 pr-1 text-[11px] leading-snug text-muted-foreground">
          {t('floormap.roomFocus.choiceHint', 'Ett rum för sig, med dess väggar och allt i det. Allt fungerar som vanligt; resten av bostaden blir en tunn linje.')}
        </p>
      </div>
      <Separator className="my-1" />
    </>
  );
}

/** `treeToggle`: the plan's list of the home (was Lager) is the menu's first row (Carl 15 dec: one filter, not two). */
export const ViewMenu = ({ treeToggle = false }: { treeToggle?: boolean }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Set once and left: Mått, enhet and rutnät fold away under a gear at the bottom (avskalning 31 okt).
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { units: systemUnits } = useMeasurement();
  // The display-unit setting knows mm/cm/m only; imperial lengths follow the
  // measurement system instead, so inch/ft/yd buttons here would do nothing.
  const displayUnits = systemUnits.filter((u): u is DisplayUnit => u === 'mm' || u === 'cm' || u === 'm');
  const { projectSettings, setGridInterval, toggleFinishLabels, setDimensionReference, setUnit } = useFloorMapStore();
  const phasing = usePlanPhasing();
  const instructionsShown = useInstructionsShown();
  // Switched on with nothing written: say so, or the switch looks broken (blind review 4 nov).
  const anyInstruction = useFloorMapStore((s) => s.shapes.some((x) => !!x.notes?.trim() && (!s.currentPlanId || !x.planId || x.planId === s.currentPlanId)));
  const phaseStage = usePlanPhaseStage();
  const treeOpen = useTreeStore((s) => s.open);
  const active = activeSheet(projectSettings);
  // Sheets and groups are the plan's; 3D and the wall view keep the switches that mean something there.
  const viewMode = useFloorMapStore((s) => s.viewMode);
  const onPlan = viewMode === 'floor';
  const showCeiling = useEditorUiStore((s) => s.showCeiling3d);
  const invertDrag = useInvertDrag((s) => s.inverted);
  const sheetName = active ? t(active.labelKey, active.fallback) : t('sheets.custom', 'Eget urval');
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
      <p className="pl-1 pr-1 text-[11px] leading-snug text-muted-foreground">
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
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"
          title={t('sheets.title', 'Välj vad ritningen ska visa')}
          aria-label={t('sheets.title', 'Välj vad ritningen ska visa')}
          data-testid="sheet-picker"
        >
          <ListFilter className="h-4 w-4" />
          {/* A filter that leaves things out says which; "Allt" needs no word. */}
          {onPlan && active?.id !== 'all' && <span className="max-lg:hidden">{sheetName}</span>}
        </Button>
      </PopoverTrigger>
      {/* z above the demo banner (z-[59]) which otherwise covers the top rows */}
      <PopoverContent align="end" sideOffset={8} collisionPadding={8} className="z-[70] max-h-[var(--radix-popover-content-available-height)] w-80 overflow-y-auto overscroll-contain p-2" data-testid="view-menu">
        {treeToggle && (
          <>
            <button
              type="button"
              role="switch"
              aria-checked={treeOpen}
              onClick={() => {
                useTreeStore.getState().setOpen(!treeOpen);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-muted"
              data-testid="layers-toggle"
            >
              <ListTree className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{t('floormap.tree.menuRow', 'Hemmet som lista')}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  {t('floormap.tree.menuHint', 'Rum, golv, väggar, inredning och el i en lista till vänster. Klicka i listan = markera på ritningen.')}
                </span>
              </span>
              <Switch checked={treeOpen} tabIndex={-1} aria-hidden className="pointer-events-none mt-0.5" />
            </button>
            <Separator className="my-1" />
          </>
        )}
        <RoomFocusChoice onPicked={() => setOpen(false)} />
        {onPlan && (
          <>
            <div role="radiogroup" aria-label={t('sheets.title', 'Välj vad ritningen ska visa')}>
              {SHEETS.map((sheet) => (
                <button
                  key={sheet.id}
                  type="button"
                  role="radio"
                  aria-checked={active?.id === sheet.id}
                  onClick={() => {
                    const store = useFloorMapStore.getState();
                    store.setProjectSettings(sheetSettings(sheet, store.projectSettings.hiddenObjectCategories));
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2 rounded px-1.5 py-1.5 text-left hover:bg-gray-50"
                  data-testid={`sheet-${sheet.id}`}
                >
                  <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${active?.id === sheet.id ? 'opacity-100' : 'opacity-0'}`} />
                  <span className="min-w-0">
                    <span className="block text-sm">{t(sheet.labelKey, sheet.fallback)}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{t(sheet.hintKey, sheet.hintFallback)}</span>
                  </span>
                </button>
              ))}
            </div>

            <Separator className="my-2" />
            <p className="px-1.5 pb-1 text-[11px] font-medium text-muted-foreground" data-testid="view-menu-custom">
              {active ? t('sheets.customHeading', 'Eget urval') : t('sheets.customHeadingActive', 'Eget urval (det du ser nu)')}
            </p>
            <div className="px-0.5">
              <PlanLayerGroups extras={{ floorPatterns: anyPattern ? null : noPatterns }} />
            </div>

            <Separator className="my-2" />
          </>
        )}

        <div className="space-y-3 px-1.5 pb-1">
          <div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="v2-show-instructions" className="text-sm font-normal">
                {t('floormap.instructions.switch', 'Instruktioner i marginalen')}
              </Label>
              <Switch id="v2-show-instructions" checked={instructionsShown} onCheckedChange={setPlanInstructions} data-testid="view-instructions" />
            </div>
            {instructionsShown && !anyInstruction && (
              <p className="mt-1 text-[11px] leading-snug text-amber-700" data-testid="view-instructions-none">
                {t('floormap.instructions.noneYet', 'Inga instruktioner skrivna än. Dubbelklicka på en sak och skriv i raden Instruktion.')}
              </p>
            )}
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
          {onPlan && (
            <div className="flex items-center justify-between">
              <Label htmlFor="v2-show-finish-labels" className="text-sm font-normal">
                {t('canvas.showFinishLabels', 'Färgkoder på väggar')}
              </Label>
              <Switch id="v2-show-finish-labels" checked={projectSettings.showFinishLabels} onCheckedChange={toggleFinishLabels} />
            </div>
          )}
          {viewMode === '3d' && (
            <>
              <div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="v2-show-ceiling" className="text-sm font-normal">
                    {t('floormap.3dShowCeiling', 'Visa tak')}
                  </Label>
                  <Switch id="v2-show-ceiling" checked={showCeiling} onCheckedChange={(on) => useEditorUiStore.getState().setShowCeiling3d(on)} data-testid="3d-show-ceiling" />
                </div>
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                  {t('floormap.3dShowCeilingHint', 'Lägg taket på rummen. Uppifrån skymmer det allt; när du går runt syns taket alltid.')}
                </p>
              </div>
              {/* A setting for the mouse: on a phone the finger drags the way it looks. */}
              <div className="max-md:hidden">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="v2-invert-drag" className="text-sm font-normal">
                    {t('floormap.3dInvertDrag', 'Omvänd mus')}
                  </Label>
                  <Switch id="v2-invert-drag" checked={invertDrag} onCheckedChange={() => useInvertDrag.getState().toggle()} data-testid="3d-invert-drag" />
                </div>
                <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                  {t('floormap.3dInvertDragHint', 'Dra vrider vyn åt andra hållet, i 3D och när du går runt')}
                </p>
              </div>
            </>
          )}
        </div>

        {onPlan && (
          <>
            <Separator className="my-2" />
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              className="flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left text-sm hover:bg-gray-50"
              data-testid="view-menu-settings"
            >
              <Settings className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">{t('floormap.drawingSettings', 'Mått och rutnät')}</span>
              {settingsOpen ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
            </button>
            {settingsOpen && (
              <div className="space-y-1 px-1.5 pb-1" data-testid="view-menu-settings-panel">
                {dimensionReference}
                {unit}
                {gridSpacing}
              </div>
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
};
