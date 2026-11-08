/**
 * A line was written to a task's thread outside its CommentsSection (an answer from Från fältet): the
 * thread on the same screen reloads at once instead of waiting for realtime, which can lag many seconds.
 */
const EVENT = "rf:comments-changed";

export function notifyCommentsChanged(taskId: string | null | undefined) {
  if (taskId) window.dispatchEvent(new CustomEvent(EVENT, { detail: { taskId } }));
}

export function onCommentsChanged(taskId: string, run: () => void): () => void {
  const handler = (e: Event) => {
    if ((e as CustomEvent<{ taskId: string }>).detail?.taskId === taskId) run();
  };
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
