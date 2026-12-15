import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { authorDisplayName } from "@/lib/authorName";

export interface LatestMessage {
  content: string;
  authorName: string;
  authorId: string | null;
  createdAt: string;
}

/**
 * The last thing written in the project. RLS decides what the reader may see; `onlyForCustomer` is the owner's
 * preview of the customer's page, filtered as RLS filters for the customer.
 */
export function useLatestMessage(projectId: string, enabled: boolean, onlyForCustomer = false) {
  return useQuery({
    queryKey: ["latest-message", projectId, onlyForCustomer],
    enabled,
    queryFn: async (): Promise<LatestMessage | null> => {
      let query = supabase
        .from("comments")
        .select("content, created_at, created_by_user_id, author_display_name, creator:profiles(name)")
        .eq("project_id", projectId);
      if (onlyForCustomer) query = query.eq("visible_to_client", true);
      const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) {
        console.error("Failed to load the latest message:", error);
        return null;
      }
      if (!data) return null;
      const creator = data.creator as unknown as { name: string | null } | null;
      return {
        content: data.content,
        authorName: authorDisplayName(data.author_display_name) || creator?.name || "",
        authorId: data.created_by_user_id,
        createdAt: data.created_at,
      };
    },
  });
}
