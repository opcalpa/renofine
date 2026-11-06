/**
 * Arbeten i rummet: the jobs the project has booked on this room, with their agreed price, so a
 * room on the plan leads to its money (blind review 3 nov: Vardagsrum said nothing of the
 * floor sanding that the budget priced at 18 000 kr). Only facts, so it opens in read mode too.
 * Shows nothing when the room is not linked to a rooms row or has no jobs.
 */

import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/currency';
import { useEditorUiStore } from '../editor/state/uiStore';
import { usePlanFieldInbox } from './planFieldInbox';
import { Row } from './panelParts';

interface Job {
  id: string;
  title: string;
  status: string | null;
  budget: number | null;
  is_ata: boolean | null;
}

const STATUS_KEY: Record<string, string> = {
  to_do: 'toDo',
  in_progress: 'inProgress',
  on_hold: 'onHold',
  completed: 'completed',
  scrapped: 'scrapped',
};

export function RoomJobsRow({
  projectId,
  roomId,
  open,
  onToggle,
}: {
  projectId: string | null;
  roomId: string | undefined;
  open: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const field = usePlanFieldInbox();
  const { data } = useQuery({
    queryKey: ['room-jobs', projectId, roomId],
    enabled: !!projectId && !!roomId,
    staleTime: 60_000,
    queryFn: async () => {
      const [jobs, project] = await Promise.all([
        supabase
          .from('tasks')
          .select('id, title, status, budget, is_ata')
          .eq('project_id', projectId!)
          .or(`room_id.eq.${roomId},room_ids.cs.{${roomId}}`)
          .order('start_date', { ascending: true, nullsFirst: false }),
        supabase.from('projects').select('currency').eq('id', projectId!).maybeSingle(),
      ]);
      if (jobs.error) {
        console.error('Failed to load room jobs:', jobs.error);
        return { jobs: [] as Job[], currency: null };
      }
      return { jobs: (jobs.data ?? []) as Job[], currency: project.data?.currency ?? null };
    },
  });

  const jobs = (data?.jobs ?? []).filter((j) => j.status !== 'scrapped');
  if (!jobs.length) return null;
  const currency = data?.currency ?? null;
  const waitingInRoom = field ? field.inbox.cards.filter((c) => jobs.some((j) => j.id === c.taskId)).length : 0;
  const sum = jobs.reduce((s, j) => s + (j.budget ?? 0), 0);
  const count = t('roomJobs.count', { count: jobs.length, defaultValue: jobs.length === 1 ? '{{count}} arbete' : '{{count}} arbeten' });

  return (
    <Row
      info
      id="room-jobs"
      label={t('roomJobs.row', 'Arbeten i rummet')}
      // The sum alone fits beside the label; the jobs themselves are one click away.
      value={
        waitingInRoom > 0
          ? t('roomJobs.waitingShort', { count: waitingInRoom, defaultValue: '{{count}} väntar på dig' })
          : sum > 0 ? formatCurrency(sum, currency) : count
      }
      open={open}
      onToggle={onToggle}
    >
      <ul className="m-0 list-none space-y-1.5 p-0 text-[12px]" data-testid="room-jobs-lines">
        {jobs.map((j) => {
          const waiting = field?.inbox.cards.filter((c) => c.taskId === j.id).length ?? 0;
          const line = (
            <>
              <span className="min-w-0 text-gray-700">
                {j.title}
                {j.is_ata && <span className="ml-1 text-gray-500">· {t('budget.simpleExtra', 'Tillägg')}</span>}
                {j.status && STATUS_KEY[j.status] && (
                  <span className="block text-[11px] text-gray-500">{t(`statuses.${STATUS_KEY[j.status]}`)}</span>
                )}
                {waiting > 0 && (
                  <span className="block text-[11px] text-[var(--rf-warn,#b45309)]" data-testid="room-job-waiting">
                    ● {t('roomJobs.waiting', { count: waiting, defaultValue: waiting === 1 ? '1 sak väntar på dig' : '{{count}} saker väntar på dig' })}
                  </span>
                )}
              </span>
              {(j.budget ?? 0) > 0 && <span className="shrink-0 tabular-nums text-gray-900">{formatCurrency(j.budget, currency)}</span>}
            </>
          );
          return (
            <li key={j.id}>
              {field ? (
                <button
                  type="button"
                  className="flex w-full items-baseline justify-between gap-3 rounded px-1 py-0.5 -mx-1 text-left hover:bg-gray-50"
                  onClick={() => useEditorUiStore.getState().setTaskPanelId(j.id, useEditorUiStore.getState().roomPanelId)}
                  title={t('roomJobs.openHint', 'Klicka = se och svara på det som sagts om arbetet')}
                  data-testid="room-job-line"
                >
                  {line}
                </button>
              ) : (
                <div className="flex items-baseline justify-between gap-3">{line}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-gray-500">
        {field
          ? t('roomJobs.helpOpen', 'Klicka på ett arbete för att se och svara på det som sagts om det. Priset enligt budgeten.')
          : t('roomJobs.help', 'Priset per arbete enligt budgeten. Hela budgeten finns under Budget.')}
      </p>
    </Row>
  );
}
