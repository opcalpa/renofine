/**
 * One stage of a step-by-step confirmation, shared by tracing a layer
 * (TraceLayerPanel) and an import landing stage by stage (ImportStagesPanel):
 * "Jag hittade 29 väggar" → shown on the plan → "Ser det rätt ut?" with keep
 * or take back. One look and one rhythm for every reader.
 */
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

interface Props {
  /** What this stage places, in words ("väggar"). */
  what: string;
  count: number;
  step: number;
  total: number;
  applied: boolean;
  onApply: () => void;
  onSkip: () => void;
  onKeep: () => void;
  onDiscard: () => void;
  /** test id prefix: `trace` keeps the tracing panel's ids. */
  testPrefix: string;
}

export function StageStep({ what, count, step, total, applied, onApply, onSkip, onKeep, onDiscard, testPrefix }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-sm">
        {applied
          ? t('floormap.trace.applied', '{{count}} {{what}} inlagda. Ser det rätt ut?', { count, what })
          : t('floormap.trace.found', 'Jag hittade {{count}} {{what}}. Lägg in dem?', { count, what })}
      </p>
      <p className="text-xs text-muted-foreground">{t('floormap.trace.stepOf', 'Steg {{step}} av {{total}}', { step, total })}</p>
      {applied ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" data-testid={`${testPrefix}-keep`} onClick={onKeep}>
            {t('floormap.trace.keep', 'Ja, behåll')}
          </Button>
          <Button size="sm" variant="outline" data-testid={`${testPrefix}-discard`} onClick={onDiscard}>
            {t('floormap.trace.discard', 'Nej, ångra steget')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" data-testid={`${testPrefix}-apply`} onClick={onApply}>
            {t('floormap.trace.apply', 'Visa på planen')}
          </Button>
          <Button size="sm" variant="ghost" data-testid={`${testPrefix}-skip`} onClick={onSkip}>
            {t('floormap.trace.skip', 'Hoppa över')}
          </Button>
        </div>
      )}
    </>
  );
}
