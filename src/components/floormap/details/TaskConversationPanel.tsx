/**
 * Arbetets samtal beside the plan (beslut-fable-2026-11-06): what waits on you from site for this
 * task, with the same one-tap answers as Från fältet, and the task's own thread under it. The
 * conversation belongs to the task; the plan only shows it where the task is. Opened from a mark
 * on the plan or a line in Arbeten i rummet. On a phone it is the same half sheet: answering is
 * reviewing, never drawing.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSidePanel } from '@/lib/sidePanel';
import { CommentsSection } from '@/components/comments/CommentsSection';
import { FieldInboxSection } from '@/components/project/overview/FieldInboxSection';
import { useEditorUiStore } from '../editor/state/uiStore';
import { PhoneSheetHandle } from './PhoneSheetHandle';
import { usePlanFieldInbox } from './planFieldInbox';

const STATUS_KEY: Record<string, string> = {
  to_do: 'toDo',
  in_progress: 'inProgress',
  on_hold: 'onHold',
  awaiting_review: 'awaitingReview',
  completed: 'completed',
};

export function TaskConversationPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const field = usePlanFieldInbox();
  const taskId = useEditorUiStore((s) => s.taskPanelId);
  const fromRoomId = useEditorUiStore((s) => s.taskPanelFromRoomId);
  const open = !!taskId && !!field;
  useSidePanel(open);

  const { data: task } = useQuery({
    queryKey: ['plan-task-panel', taskId],
    enabled: open,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('id, title, status').eq('id', taskId!).maybeSingle();
      if (error) {
        console.error('Failed to load task for the plan panel:', error);
        return null;
      }
      return data;
    },
  });

  const close = () => useEditorUiStore.getState().setTaskPanelId(null);
  const back = () => {
    if (fromRoomId) useEditorUiStore.getState().setRoomPanelId(fromRoomId, null, 'room-jobs');
    else close();
  };

  // One details panel at a time: another panel opening (a room, an object, ‹ back) closes this one.
  useEffect(() => {
    if (!open) return;
    return useEditorUiStore.subscribe((s, prev) => {
      const opened =
        (s.roomPanelId && s.roomPanelId !== prev.roomPanelId) ||
        (s.objectDetailsId && s.objectDetailsId !== prev.objectDetailsId) ||
        (s.wallDetailsId && s.wallDetailsId !== prev.wallDetailsId) ||
        (s.openingDetailsId && s.openingDetailsId !== prev.openingDetailsId) ||
        (s.multiDetailsOpen && !prev.multiDetailsOpen);
      if (opened && s.taskPanelId) useEditorUiStore.getState().setTaskPanelId(null);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('textarea, input')) return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  if (!open || !field) return null;
  const waiting = field.inbox.cards.filter((c) => c.taskId === taskId).length;
  const statusKey = task?.status ? STATUS_KEY[task.status] : null;

  return (
    <aside
      className="relative z-20 flex min-h-0 w-80 shrink-0 flex-col self-stretch border-l bg-white shadow-xl duration-200 animate-in slide-in-from-right-8 fade-in max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-[var(--rf-sheet-h,55dvh)] max-md:rounded-t-xl max-md:border-t max-md:z-[210] max-md:w-auto max-md:border-l-0"
      data-testid="task-conversation-panel"
      aria-label={t('floormap.taskPanel.title', 'Arbetets samtal')}
    >
      <PhoneSheetHandle />
      <header className="flex items-start gap-2 border-b px-4 py-3.5">
        {fromRoomId && (
          <button
            type="button"
            onClick={back}
            className="-ml-1 mt-0.5 rounded p-1 text-gray-500 hover:bg-gray-100"
            aria-label={t('floormap.taskPanel.backToRoom', 'Tillbaka till rummet')}
            data-testid="task-panel-back"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wide text-gray-500">{t('floormap.taskPanel.kicker', 'Arbete')}</p>
          <h2 className="truncate text-sm font-medium text-gray-900" data-testid="task-panel-title">{task?.title ?? '…'}</h2>
          {statusKey && <p className="text-xs text-gray-500">{t(`statuses.${statusKey}`)}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          className="rounded p-1 text-gray-500 hover:bg-gray-100"
          aria-label={t('common.close', 'Stäng')}
          data-testid="task-panel-close"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {waiting > 0 && (
          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-wide text-gray-500">
              {t('floormap.taskPanel.waiting', 'Väntar på dig')}
            </h3>
            <FieldInboxSection projectId={field.projectId} enabled inbox={field.inbox} taskId={taskId!} variant="panel" />
          </section>
        )}
        <section className="space-y-2">
          <h3 className="text-[11px] uppercase tracking-wide text-gray-500">
            {t('floormap.taskPanel.thread', 'Meddelanden om arbetet')}
          </h3>
          <p className="text-[11px] text-gray-500">
            {t('floormap.taskPanel.threadHint', 'Samma meddelanden som på arbetskortet.')}
          </p>
          <CommentsSection taskId={taskId!} projectId={field.projectId} compact grow />
        </section>
      </div>

      <footer className="border-t px-4 py-2.5">
        <button
          type="button"
          onClick={() => navigate({ search: `?tab=tasks&entityId=${taskId}` })}
          className="text-xs text-gray-700 underline-offset-2 hover:underline"
          data-testid="task-panel-open-task"
        >
          {t('floormap.taskPanel.openTask', 'Öppna hela arbetet (lämnar ritningen)')}
        </button>
      </footer>
    </aside>
  );
}
