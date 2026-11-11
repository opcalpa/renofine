/**
 * The whole plan over the worker's page, opened from a room card's "Öppna ritningen"
 * (avskalningen kort 7). Mounted once on the page; the canvas inside loads on first open.
 */
import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, X } from 'lucide-react';
import { useWorkerPlan } from './workerPlanStore';

const WorkerPlanCanvas = lazy(() => import('./WorkerPlanCanvas'));

export function WorkerPlanSheet() {
  const { t } = useTranslation();
  const rows = useWorkerPlan((s) => s.rows);
  const isOpen = useWorkerPlan((s) => s.isOpen);
  const roomId = useWorkerPlan((s) => s.openRoomId);
  const close = useWorkerPlan((s) => s.close);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  if (!isOpen || !rows) return null;
  // On the body, above the page's sticky header.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label={t('worker.plan.title', 'Ritningen')} data-testid="worker-plan-sheet">
      <header className="flex items-center gap-3 border-b px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{t('worker.plan.title', 'Ritningen')}</div>
          <div className="text-xs text-muted-foreground">
            {roomId
              ? t('worker.plan.hint', 'Ditt rum är markerat. Nyp för att zooma, dra för att flytta.')
              : t('worker.plan.hintWhole', 'Hela ritningen. Nyp för att zooma, dra för att flytta.')}
          </div>
        </div>
        <button
          type="button"
          onClick={close}
          className="flex h-9 items-center gap-1 rounded-md border px-3 text-sm"
          data-testid="worker-plan-close"
        >
          <X className="h-4 w-4" />
          {t('worker.plan.close', 'Stäng')}
        </button>
      </header>
      <div className="relative min-h-0 flex-1">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('worker.plan.loading', 'Ritningen laddas')} />
            </div>
          }
        >
          <WorkerPlanCanvas rows={rows} roomId={roomId} />
        </Suspense>
      </div>
    </div>,
    document.body
  );
}
