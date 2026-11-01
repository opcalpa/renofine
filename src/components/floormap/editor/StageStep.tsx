/**
 * One stage of a step-by-step import, shared by tracing a layer (TraceLayerPanel) and an import
 * landing stage by stage (ImportStagesPanel): "Jag hittade 29 väggar. Lägg in dem?" One click lays
 * them in and goes on; "Ångra steget" in the toast takes them back (avskalningen 31 okt, Carls
 * beslut 1: the stages stay, the second click in each, "Ja, behåll", is gone).
 */
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { latestStep, undo } from './core/executor';

interface Props {
  /** What this stage places, in words ("väggar"). */
  what: string;
  count: number;
  step: number;
  total: number;
  onApply: () => void;
  onSkip: () => void;
  /** test id prefix: `trace` keeps the tracing panel's ids. */
  testPrefix: string;
}

export function StageStep({ what, count, step, total, onApply, onSkip, testPrefix }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-sm">{t('floormap.trace.found', 'Jag hittade {{count}} {{what}}. Lägg in dem?', { count, what })}</p>
      <p className="text-xs text-muted-foreground">{t('floormap.trace.stepOf', 'Steg {{step}} av {{total}}', { step, total })}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" data-testid={`${testPrefix}-apply`} onClick={onApply}>
          {t('floormap.trace.apply', 'Lägg in')}
        </Button>
        <Button size="sm" variant="ghost" data-testid={`${testPrefix}-skip`} onClick={onSkip}>
          {t('floormap.trace.skip', 'Hoppa över')}
        </Button>
      </div>
    </>
  );
}

/**
 * The stage just laid in, said in a toast with "Ångra steget". It takes back only that step: once
 * anything else has gone onto the undo stack after it, it says so instead of undoing the wrong thing.
 */
export function stageLaidIn(t: TFunction, count: number, what: string, onUndone: () => void) {
  const step = latestStep();
  toast.success(t('floormap.trace.laidIn', '{{count}} {{what}} inlagda.', { count, what }), {
    id: 'import-stage',
    action: {
      label: t('floormap.trace.discard', 'Ångra steget'),
      onClick: () => {
        if (!step || latestStep() !== step) {
          toast.info(t('floormap.trace.undoLater', 'Du har ändrat något efter steget. Ångra i verktygsraden tar tillbaka det senaste först.'));
          return;
        }
        undo();
        onUndone();
      },
    },
  });
}
