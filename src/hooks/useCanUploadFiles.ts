import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * May the viewer add files (photos, documents) to this project? Asked of the storage rule itself,
 * `my_upload_project_ids(false)`: the owner and shares with files "upload" or "edit" (20261109150000). Someone who
 * may only see the files gets no upload button that storage would refuse. Photos in a conversation follow the
 * thread, not this. Unknown (loading, network) counts as yes, so the owner never loses the button to a slow answer.
 */
export function useCanUploadFiles(projectId: string | null | undefined): boolean {
  const { data } = useQuery({
    queryKey: ["can-upload-files", projectId],
    enabled: !!projectId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return false;
      const { data: ids, error } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: string[] | null; error: unknown }>)("my_upload_project_ids", { with_view: false });
      if (error) return true;
      return (ids ?? []).includes(projectId as string);
    },
  });
  return data ?? true;
}
