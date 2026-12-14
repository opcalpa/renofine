import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ShareRow, WorkerLinkRow } from "./taskReaders";

/**
 * The project's worker links and shares, one load per project: read by "Läses av …" at the composer and
 * "På jobbet" under the card's title, so the two lines never say different things (arbetskortet § 2).
 */
export function useTaskReaders(projectId: string, enabled = true) {
  return useQuery({
    queryKey: ["task-readers", projectId],
    enabled: enabled && !!projectId,
    queryFn: async () => {
      const [{ data: links }, { data: shares }] = await Promise.all([
        supabase
          .from("worker_access_tokens")
          .select("worker_name, assigned_task_ids, revoked_at, expires_at")
          .eq("project_id", projectId),
        supabase
          .from("project_shares")
          .select("role_type, tasks_access, shared_with_user_id")
          .eq("project_id", projectId).is("plan_link_id", null),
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
}

/** "Jonas, Piotr och kunden" in the reader's language (Intl.ListFormat; the TS lib here predates its types). */
export function joinNames(names: string[], lang: string): string {
  const ListFormat = (Intl as unknown as {
    ListFormat?: new (l: string, o: { style: string; type: string }) => { format: (x: string[]) => string };
  }).ListFormat;
  return ListFormat ? new ListFormat(lang, { style: "long", type: "conjunction" }).format(names) : names.join(", ");
}
