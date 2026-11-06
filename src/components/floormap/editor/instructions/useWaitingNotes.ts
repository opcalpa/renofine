/**
 * The plan's "väntar på dig" notes: the planner's shared Från fältet, placed on each task's object or
 * room (waiting.ts). Nothing where nobody answers the field (no PlanFieldInbox).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { usePlanFieldInbox } from '../../details/planFieldInbox';
import type { FloorMapShape } from '../../types';
import { waitingOf, type WaitingWhere } from './waiting';
import type { Instruction } from './callouts';

const EMPTY: Instruction[] = [];

export function useWaitingNotes(shapes: FloorMapShape[], planId: string | null): Instruction[] {
  const { t } = useTranslation();
  const field = usePlanFieldInbox();
  const cards = field?.inbox.cards;
  const taskIds = useMemo(
    () => [...new Set((cards ?? []).map((c) => c.taskId).filter(Boolean) as string[])].sort(),
    [cards],
  );

  const { data: where } = useQuery({
    queryKey: ['plan-waiting-where', field?.projectId, taskIds.join(',')],
    enabled: !!field && taskIds.length > 0,
    staleTime: 60_000,
    queryFn: async (): Promise<WaitingWhere> => {
      const [tasks, items] = await Promise.all([
        supabase.from('tasks').select('id, room_id, room_ids').in('id', taskIds),
        supabase.from('room_items').select('task_id, floor_map_shape_id').in('task_id', taskIds).not('floor_map_shape_id', 'is', null),
      ]);
      if (tasks.error) console.error('Failed to load waiting tasks for the plan:', tasks.error);
      if (items.error) console.error('Failed to load waiting objects for the plan:', items.error);
      const roomsByTask = new Map<string, string[]>();
      for (const row of tasks.data ?? []) {
        roomsByTask.set(row.id, [...new Set([row.room_id, ...(row.room_ids ?? [])].filter(Boolean) as string[])]);
      }
      const shapesByTask = new Map<string, string[]>();
      for (const row of items.data ?? []) {
        if (!row.task_id || !row.floor_map_shape_id) continue;
        shapesByTask.set(row.task_id, [...(shapesByTask.get(row.task_id) ?? []), row.floor_map_shape_id]);
      }
      return { roomsByTask, shapesByTask };
    },
  });

  return useMemo(() => {
    if (!cards?.length || !where) return EMPTY;
    const say = (key: string, fallback: string, opts?: Record<string, unknown>) => t(key, { defaultValue: fallback, ...opts });
    return waitingOf(cards, shapes, planId, where, say);
  }, [cards, where, shapes, planId, t]);
}
