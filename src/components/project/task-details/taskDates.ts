/**
 * A task's dates move as a block: a new start takes the finish along by as many days, so the task keeps its length
 * and the finish never lands before the start (prod's tasks_dates_check refused it as "Failed to update", nattprov).
 */
import { formatLocalDate, parseLocalDate } from "@/lib/dateUtils";

const DAY_MS = 24 * 3600 * 1000;

export function finishAfterNewStart(oldStart: string | null, newStart: string | null, finish: string | null): string | null {
  if (!oldStart || !newStart || !finish) return finish;
  const days = Math.round((parseLocalDate(newStart).getTime() - parseLocalDate(oldStart).getTime()) / DAY_MS);
  if (!days) return finish;
  return formatLocalDate(new Date(parseLocalDate(finish).getTime() + days * DAY_MS));
}

/** True when both dates are set and the finish comes before the start. */
export const finishBeforeStart = (start: string | null, finish: string | null): boolean => !!start && !!finish && finish < start;
