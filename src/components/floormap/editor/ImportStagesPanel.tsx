/**
 * An import that is not sure of itself lands stage by stage
 * (BACKLOG import-one-confirm-panel). Its rooms and the drawing under them are
 * already on the plan; the walls, then the furnishings, are shown one kind at
 * a time with "Ser det rätt ut?" — the same floating panel and rhythm as
 * tracing a layer, at the bottom edge so the plan stays in view.
 *
 * Each stage is one transaction, so taking it back is the editor's own undo.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEditorUiStore } from './state/uiStore';
import { undo } from './core/executor';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { StageStep } from './StageStep';
import { openImportQuestions } from './ImportQuestionsPanel';
import { pendingQuestions } from './importQuestions';

const STAGE_LABELS = {
  rooms: { key: 'floormap.trace.stageRooms', fallback: 'rum' },
  walls: { key: 'floormap.importStages.walls', fallback: 'väggar där ritningen har streck, med dörrar och fönster' },
  details: { key: 'floormap.importStages.details', fallback: 'delar av inredning och el' },
} as const;

export function ImportStagesPanel() {
  const { t } = useTranslation();
  const run = useEditorUiStore((s) => s.importStages);
  const [index, setIndex] = useState(0);
  const [applied, setApplied] = useState(false);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    setIndex(0);
    setApplied(false);
    setSkipped(false);
  }, [run]);

  // Every stage answered: if the import has questions, they follow at once instead of a "Klart" to close first.
  const finished = !!run && index >= run.stages.length;
  useEffect(() => {
    if (!finished || !pendingQuestions()) return;
    useEditorUiStore.getState().setImportStages(null);
    openImportQuestions();
  }, [finished]);

  if (!run) return null;
  const close = () => {
    useEditorUiStore.getState().setImportStages(null);
    openImportQuestions();
  };
  const stage = run.stages[index];
  const verdict = (choice: string) => analytics.capture(AnalyticsEvents.DRAWING_IMPORT_CHOSEN, { choice: `stage_${stage?.id}_${choice}` });
  const next = () => {
    setApplied(false);
    setIndex((i) => i + 1);
  };

  return (
    <div className="absolute bottom-6 left-1/2 z-30 w-[min(30rem,calc(100%-2rem))] -translate-x-1/2" data-testid="import-stages-panel">
      <div className="rounded-xl border bg-white p-3 shadow-lg">
        <div className="mb-1 flex items-start justify-between gap-2">
          <p className="text-sm font-medium">
            {t('floormap.importStages.title', '{{rooms}} rum från {{name}} ligger på planen', { rooms: run.rooms, name: run.name })}
          </p>
          <button
            className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            onClick={close}
            aria-label={t('common.close', 'Stäng')}
            data-testid="import-stages-close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {stage ? (
          <div className="space-y-2" data-testid={`import-stage-${stage.id}`}>
            <StageStep
              what={t(STAGE_LABELS[stage.id].key, STAGE_LABELS[stage.id].fallback)}
              count={stage.count}
              step={index + 1}
              total={run.stages.length}
              applied={applied}
              onApply={() => {
                stage.apply();
                setApplied(true);
              }}
              onSkip={() => {
                verdict('skip');
                setSkipped(true);
                next();
              }}
              onKeep={() => {
                verdict('keep');
                next();
              }}
              onDiscard={() => {
                verdict('discard');
                undo();
                setSkipped(true);
                next();
              }}
              testPrefix="import-stage"
            />
          </div>
        ) : (
          <div className="space-y-2" data-testid="import-stages-done">
            <p className="text-sm text-muted-foreground">
              {skipped
                ? t('floormap.importStages.done', 'Klart. Det du hoppade över kan du rita själv ovanpå ritningen.')
                : t('floormap.importStages.doneAll', 'Klart. Allt från ritningen ligger på planen.')}
            </p>
            <Button size="sm" onClick={close}>
              {t('common.close', 'Stäng')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
