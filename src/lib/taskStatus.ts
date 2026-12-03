/**
 * A task is done when its status is "completed" (what the app writes; prod 3 nov: completed 61, done 0). "done" is
 * kept for safety: the worker view reads both. Three counters compared with "done" alone and showed 0 % for every
 * project (nattprov 3 nov).
 */
export const isTaskDone = (status: string | null | undefined): boolean => status === "completed" || status === "done";
