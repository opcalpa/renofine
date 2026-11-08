import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Eye, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { taskReadersOf, type ShareRow, type WorkerLinkRow } from "./taskReaders";

interface Props {
  projectId: string;
  taskId: string;
  /** "Bara firman" is on for the line being written. */
  internal: boolean;
}

/**
 * One line under the job card's composer: who reads what you are about to write
 * (beslut-fable-2026-11-08-hantverkaren-hor § 3). The blind review 6 nov wrote to Jonas without knowing
 * whether he would get it; nothing on the card said who reads.
 */
export function TaskReadersLine({ projectId, taskId, internal }: Props) {
  const { t, i18n } = useTranslation();

  const { data: readers } = useQuery({
    queryKey: ["task-readers", projectId],
    queryFn: async () => {
      const [{ data: links }, { data: shares }] = await Promise.all([
        supabase
          .from("worker_access_tokens")
          .select("worker_name, assigned_task_ids, revoked_at, expires_at")
          .eq("project_id", projectId),
        supabase
          .from("project_shares")
          .select("role_type, tasks_access, shared_with_user_id")
          .eq("project_id", projectId),
      ]);
      const ids = [...new Set((shares ?? []).map((s) => s.shared_with_user_id).filter((id): id is string => !!id))];
      const { data: profiles } = ids.length
        ? await supabase.from("profiles").select("id, name").in("id", ids)
        : { data: [] as Array<{ id: string; name: string | null }> };
      const nameOf = new Map((profiles ?? []).map((p) => [p.id, p.name]));
      return {
        links: (links ?? []) as WorkerLinkRow[],
        shares: (shares ?? []).map((s) => ({
          role_type: s.role_type,
          tasks_access: s.tasks_access,
          name: s.shared_with_user_id ? nameOf.get(s.shared_with_user_id) ?? null : null,
        })) as ShareRow[],
      };
    },
    staleTime: 60_000,
  });

  if (!readers) return null;

  if (internal) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-foreground/75" data-testid="task-readers">
        <Lock className="h-3 w-3 shrink-0" />
        {t("comments.readers.onlyFirm", "Only the firm reads this one.")}
      </p>
    );
  }

  const { workers, shared, hasClient } = taskReadersOf(taskId, readers.links, readers.shares);
  // "via sin länk": a worker link is not an account, so he is not under Tilldela (blind review 8 nov).
  const names = [...workers.map((name) => t("comments.readers.viaLink", "{{name}} (via link)", { name })), ...shared, ...(hasClient ? [t("comments.readers.client", "the client")] : [])];
  const list = joinNames(names, i18n.language);

  return (
    <p className="flex items-center gap-1.5 text-xs text-foreground/75" data-testid="task-readers">
      <Eye className="h-3 w-3 shrink-0" />
      {names.length > 0
        ? t("comments.readers.readBy", "Read by {{list}}", { list })
        : t("comments.readers.nobody", "No worker or client on this job yet: only the firm reads.")}
    </p>
  );
}

/** "Jonas, Piotr och kunden" in the reader's language (Intl.ListFormat; the TS lib here predates its types). */
function joinNames(names: string[], lang: string): string {
  const ListFormat = (Intl as unknown as {
    ListFormat?: new (l: string, o: { style: string; type: string }) => { format: (x: string[]) => string };
  }).ListFormat;
  return ListFormat ? new ListFormat(lang, { style: "long", type: "conjunction" }).format(names) : names.join(", ");
}
