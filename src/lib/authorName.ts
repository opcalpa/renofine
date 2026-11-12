const WORKER_SUFFIX = " (worker)";

/** Strip the marker the edge functions append to a worker's name, so the site sees a person. */
export function authorDisplayName(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.endsWith(WORKER_SUFFIX) ? raw.slice(0, -WORKER_SUFFIX.length) : raw;
}
