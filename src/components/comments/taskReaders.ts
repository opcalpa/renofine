/**
 * Who reads a line written on a job card, besides the firm (beslut-fable-2026-11-08-hantverkaren-hor § 3).
 * The worker links that carry the job, and the people the project is shared with who may see Arbeten:
 * the same three readers as the thread's rules (beslut-fable-2026-11-06-trad § 2), named before you write.
 */
export interface WorkerLinkRow {
  worker_name: string | null;
  assigned_task_ids: string[] | null;
  revoked_at: string | null;
  expires_at: string | null;
}

export interface ShareRow {
  role_type: string | null;
  tasks_access: string | null;
  name: string | null;
}

export interface TaskReaders {
  workers: string[];
  /** Shared people who see the job's thread; the client counts once as "the client". */
  shared: string[];
  hasClient: boolean;
}

export function taskReadersOf(taskId: string, links: WorkerLinkRow[], shares: ShareRow[], now = new Date()): TaskReaders {
  const workers = [
    ...new Set(
      links
        .filter((l) => !l.revoked_at && (!l.expires_at || new Date(l.expires_at) > now))
        .filter((l) => (l.assigned_task_ids ?? []).includes(taskId))
        .map((l) => (l.worker_name ?? "").trim())
        .filter(Boolean),
    ),
  ];
  // A co-owner is the firm; everyone else shared with Arbeten reads what is not "only the firm".
  const readers = shares.filter((s) => s.role_type !== "co_owner" && (s.tasks_access ?? "none") !== "none");
  const hasClient = readers.some((s) => s.role_type === "client");
  const shared = [
    ...new Set(readers.filter((s) => s.role_type !== "client").map((s) => (s.name ?? "").trim()).filter(Boolean)),
  ];
  return { workers, shared, hasClient };
}
