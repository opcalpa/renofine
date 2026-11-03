import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { supabase } from "@/integrations/supabase/client";

/** A quote request the homeowner sent that no builder has answered yet ("väntar på någon annan"). */
export interface PendingQuoteRequest {
  id: string;
  email: string;
  name: string | null;
  sentAt: string;
}

export const pendingQuoteRequestsKey = (projectId: string) => ["pending-quote-requests", projectId];

/** Unanswered, unexpired quote requests on the project, oldest first. Only the owner can read them. */
export function usePendingQuoteRequests(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: pendingQuoteRequestsKey(projectId),
    enabled,
    queryFn: async (): Promise<PendingQuoteRequest[]> => {
      const { data, error } = await supabase
        .from("project_invitations")
        .select("id, email, invited_email, invited_name, created_at")
        .eq("project_id", projectId)
        .eq("role_type", "rfq_builder")
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: true });
      if (error) {
        console.error("Failed to load quote requests:", error);
        return [];
      }
      return (data ?? []).map((inv) => ({
        id: inv.id,
        email: inv.email ?? inv.invited_email,
        name: inv.invited_name?.trim() || null,
        sentAt: inv.created_at,
      }));
    },
  });
}

/** "Väntar på svar från jonas@bygg.se, skickad i går." Names the builder when one request waits, counts them otherwise. */
export function waitingForQuoteLine(requests: PendingQuoteRequest[], t: TFunction, locale: string): string {
  const first = requests[0];
  const sent = new Date(first.sentAt);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(sent).setHours(0, 0, 0, 0)) / 86_400_000);
  const when =
    days <= 0
      ? t("homeownerPlanning.sentToday", "i dag")
      : days === 1
        ? t("homeownerPlanning.sentYesterday", "i går")
        : sent.toLocaleDateString(locale, { day: "numeric", month: "short" });
  return requests.length === 1
    ? t("homeownerPlanning.waitingForQuote", "Väntar på svar från {{who}}, skickad {{when}}.", { who: first.name ?? first.email, when })
    : t("homeownerPlanning.waitingForQuotes", "Väntar på svar från {{count}} hantverkare, första skickad {{when}}.", { count: requests.length, when });
}
