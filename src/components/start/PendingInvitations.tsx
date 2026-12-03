/**
 * Väntar på dig (Modulregler): an invitation to the signed-in user's own address that is still open. Without it,
 * someone whose accept failed landed on "start a project of your own" as if nobody had invited them (nattprov
 * 3 nov, R3). Disappears when there is none. The project's name comes from get_invitation_by_token, the same
 * lookup the invitation page uses, since the project itself is not readable until the invitation is accepted.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";

interface Pending {
  token: string;
  projectName: string | null;
  inviter: string | null;
}

export function PendingInvitations() {
  const { t } = useTranslation();
  const [pending, setPending] = useState<Pending[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // RLS lets a user read only the invitations to their own e-mail or phone.
      const { data, error } = await supabase
        .from("project_invitations")
        .select("token, expires_at")
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(3);
      if (error || !data?.length) return;
      const now = Date.now();
      const open = data.filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now);
      const rows = await Promise.all(
        open.map(async (r) => {
          const token = r.token as string | null;
          if (!token) return null;
          const { data: details } = await supabase.rpc("get_invitation_by_token", { p_token: token });
          const d = details as { project?: { name?: string | null } | null; inviter?: { name?: string | null } | null } | null;
          return { token, projectName: d?.project?.name ?? null, inviter: d?.inviter?.name ?? null };
        })
      );
      if (!cancelled) setPending(rows.filter((r): r is Pending => r !== null));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!pending.length) return null;
  return (
    <section className="mb-6 space-y-2" data-testid="pending-invitations">
      {pending.map((p) => (
        <div key={p.token} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <p className="text-sm">
            {p.projectName
              ? t("pendingInvitations.toProject", "Du är inbjuden till {{project}}", { project: p.projectName })
              : t("pendingInvitations.toAProject", "Du är inbjuden till ett projekt")}
            {p.inviter ? <span className="text-muted-foreground"> · {t("pendingInvitations.from", "från {{name}}", { name: p.inviter })}</span> : null}
          </p>
          <Link to={`/invitation?token=${encodeURIComponent(p.token)}`} className="text-sm font-medium text-primary hover:underline">
            {t("pendingInvitations.open", "Öppna inbjudan")}
          </Link>
        </div>
      ))}
    </section>
  );
}
