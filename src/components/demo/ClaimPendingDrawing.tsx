import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { clearDemoDraft } from "@/components/floormap/editor/sync/demoDraft";
import { hasPendingDrawing, takePendingDrawing } from "@/services/pendingDrawing";
import { saveDemoDrawing } from "@/services/saveDemoDrawing";

/**
 * Back through the sign-in link with a drawing waiting in this browser: the
 * drawing becomes a project in their account and they land in it.
 */
export function ClaimPendingDrawing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const claiming = useRef(false);

  useEffect(() => {
    const claim = async (anonymous: boolean | undefined) => {
      if (anonymous !== false || claiming.current || !hasPendingDrawing()) return;
      claiming.current = true;
      const shapes = takePendingDrawing();
      if (!shapes) return;
      const result = await saveDemoDrawing("", shapes);
      if (result.status !== "saved") {
        console.error("Claim pending drawing failed:", result.status === "failed" ? result.message : result.status);
        toast.error(t("demoSave.failed", "Det gick inte att spara ritningen. Försök igen om en stund."));
        return;
      }
      clearDemoDraft();
      toast.success(t("demoSave.claimed", "Din ritning ligger nu i ditt konto."));
      navigate(`/projects/${result.projectId}?tab=spaceplanner&subtab=floorplan`);
    };
    supabase.auth.getSession().then(({ data }) => claim(data.session?.user.is_anonymous));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) void claim(session.user.is_anonymous);
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, t]);

  return null;
}
