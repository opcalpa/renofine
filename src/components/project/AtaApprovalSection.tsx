import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/hooks/useAuthSession";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Send, Copy, Loader2 } from "lucide-react";
import { explainNeedsAccount } from '@/lib/needsAccount';

interface AtaApprovalSectionProps {
  taskId: string;
  projectId: string;
  ataStatus: string | null;
  isHomeowner?: boolean;
}

export function AtaApprovalSection({ taskId, projectId, ataStatus, isHomeowner }: AtaApprovalSectionProps) {
  const { t } = useTranslation();
  const { user } = useAuthSession();
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const [approvalLink, setApprovalLink] = useState<string | null>(null);

  const handleSendForApproval = async () => {
    if (!user) { explainNeedsAccount(); return; }
    setSending(true);
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (!profile) throw new Error("Profile not found");

      // Create approval token
      const { data: tokenData, error } = await supabase
        .from("ata_approval_tokens")
        .insert({
          task_id: taskId,
          project_id: projectId,
          created_by_user_id: profile.id,
        })
        .select("token")
        .single();

      if (error) throw error;

      // Update task status
      await supabase
        .from("tasks")
        .update({ ata_status: "pending" })
        .eq("id", taskId);

      const appOrigin = window.location.hostname === "localhost"
        ? "https://app.renofine.com"
        : window.location.origin;
      const link = `${appOrigin}/ata/${tokenData.token}`;
      setApprovalLink(link);

      toast({ description: t("ata.linkCreated", "Approval link created") });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create link";
      toast({ title: t("common.error"), description: message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const copyLink = () => {
    if (approvalLink) {
      navigator.clipboard.writeText(approvalLink);
      toast({ description: t("common.copied", "Copied to clipboard") });
    }
  };

  // Already approved
  if (ataStatus === "approved") {
    return (
      <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 rounded-md px-3 py-2">
        <Check className="h-4 w-4" />
        {t("ata.approved", "ÄTA approved by customer")}
      </div>
    );
  }

  // Rejected
  if (ataStatus === "rejected") {
    return (
      <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-md px-3 py-2">
        <X className="h-4 w-4" />
        {t("ata.rejected", "ÄTA rejected by customer")}
      </div>
    );
  }

  // Pending, seen by the customer: it waits on THEM, and the answer is given where the link leads.
  if (ataStatus === "pending" && isHomeowner) {
    return <AtaAwaitingCustomer taskId={taskId} projectId={projectId} />;
  }

  // Pending
  if (ataStatus === "pending" && !approvalLink) {
    return (
      <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 rounded-md px-3 py-2">
        <Send className="h-4 w-4" />
        {t("ata.pendingApproval", "Waiting for customer approval")}
      </div>
    );
  }

  // Link just created
  if (approvalLink) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 rounded-md px-3 py-2">
          <Send className="h-4 w-4" />
          {t("ata.pendingApproval", "Waiting for customer approval")}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={approvalLink}
            className="flex-1 text-xs bg-muted px-2 py-1.5 rounded border text-muted-foreground"
          />
          <Button variant="outline" size="sm" onClick={copyLink} className="shrink-0">
            <Copy className="h-3.5 w-3.5 mr-1" />
            {t("common.copy", "Copy")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("ata.sendLinkInstruction", "Send this link to your customer via SMS, email or chat.")}
        </p>
      </div>
    );
  }

  // Homeowner sees nothing if not yet sent — they ARE the approver
  if (isHomeowner) return null;

  // Not sent yet — show send button (proffs only)
  return (
    <Button
      variant="outline"
      size="sm"
      className="w-full"
      onClick={handleSendForApproval}
      disabled={sending}
    >
      {sending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Send className="h-4 w-4 mr-1" />}
      {t("ata.sendForApproval", "Send for customer approval")}
    </Button>
  );
}

/**
 * The homeowner's side of a pending ÄTA: it waits for their answer. The answer is given on the approval page the
 * builder's link opens (/ata/:token), so a signed-in customer gets the same page one click away. The public demo
 * writes nothing, so there it only says so.
 */
export function AtaAwaitingCustomer({ taskId, projectId }: { taskId: string; projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isPublicDemo = projectId === PUBLIC_DEMO_PROJECT_ID;
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (isPublicDemo) return;
    let cancelled = false;
    supabase
      .from("ata_approval_tokens")
      .select("token")
      .eq("task_id", taskId)
      .is("used_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!cancelled) setToken(data?.[0]?.token ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [taskId, isPublicDemo]);

  return (
    <div className="space-y-2" data-testid="ata-awaiting-customer">
      <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 rounded-md px-3 py-2">
        <Send className="h-4 w-4" />
        {t("ata.awaitingYourApproval", "Waiting for your approval")}
      </div>
      {token ? (
        <Button size="sm" className="w-full" onClick={() => navigate(`/ata/${token}`)}>
          <Check className="h-4 w-4 mr-1" />
          {t("ata.respondNow", "Approve or decline")}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          {isPublicDemo
            ? t("ata.demoNoAnswer", "In the example nothing is approved for real.")
            : t("ata.answerViaLink", "The builder sends you a link where you approve or decline.")}
        </p>
      )}
    </div>
  );
}
