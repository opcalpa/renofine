/**
 * `/r/:kod`: the drawing someone sent as a link (beslut-fable-2026-12-14 § 3). No account: the visitor is signed in
 * anonymously, the link becomes an ordinary read-only share of the drawing, and the planner opens in read mode
 * without the project's tabs. `?view=plan|wall|3d|walk&room=<namn>` says where to start.
 */
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { FloorMapEditor } from "@/components/floormap/FloorMapEditor";
import { usePlanStartView } from "@/components/floormap/share/planStartView";
import { useFloorMapStore } from "@/components/floormap/store";
import { asPlanLinkView, redeemPlanLink, type PlanLinkView } from "@/services/planShareLinks";
import { queueDraftRooms } from "@/components/floormap/editor/sync/demoDraft";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import { useIsMobile } from "@/hooks/use-mobile";
import { useGuestProposal } from "@/components/floormap/editor/proposals/guestProposal";
import { GuestPhoneHint } from "@/components/floormap/editor/proposals/GuestChangesBar";
import { whose } from "@/components/floormap/editor/proposals/names";

/** Owner, or a share that is not this link's visitor row. */
async function isMemberOf(projectId: string): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return false;
  const { data: profile } = await supabase.from("profiles").select("id").eq("user_id", auth.user.id).maybeSingle();
  if (!profile) return false;
  const { data: project } = await supabase.from("projects").select("owner_id").eq("id", projectId).maybeSingle();
  if (project?.owner_id === profile.id) return true;
  const { data: share } = await supabase
    .from("project_shares")
    .select("id")
    .eq("project_id", projectId)
    .eq("shared_with_user_id", profile.id)
    .is("plan_link_id", null)
    .maybeSingle();
  return !!share;
}

type Opened = { projectId: string; projectName: string; ownerName: string | null; view: PlanLinkView; room: string | null };
type PageState = { kind: "opening" } | { kind: "closed" } | { kind: "failed" } | ({ kind: "open" } & Opened);

/** On a computer: she may change anything, and the owner's drawing does not change (beslut-fable-2026-12-15 § 2). */
function GuestBar({ onDraw, ownerName }: { onDraw: () => void; ownerName: string | null }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="flex h-full items-center gap-3 px-3 md:px-4" data-testid="shared-plan-bar">
      <p className="min-w-0 flex-1 text-xs leading-tight text-muted-foreground md:text-sm">
        {ownerName
          ? t("proposals.guest.hint", "Ändra fritt. {{whose}} ritning ändras bara om {{owner}} säger ja.", { whose: whose(ownerName, i18n.language), owner: ownerName })
          : t("proposals.guest.hintNoName", "Ändra fritt. Ritningen ändras bara om den som delade den säger ja.")}
      </p>
      <Button size="sm" variant="outline" className="h-8 shrink-0 px-3" onClick={onDraw} data-testid="shared-plan-draw-own">
        {t("planShare.guest.cta")}
      </Button>
    </div>
  );
}

function SharedPlanEditor({ opened, onDraw }: { opened: Opened; onDraw: () => void }) {
  usePlanStartView(opened.view, opened.room);
  const isPhone = useIsMobile();
  // On a computer she draws as if it were hers; her edits become a proposal (beslut-fable-2026-12-15).
  useEffect(() => {
    useGuestProposal.getState().start(opened.ownerName);
    return () => useGuestProposal.getState().stop();
  }, [opened.ownerName]);
  return (
    <div className="h-[100dvh]">
      <FloorMapEditor
        projectId={opened.projectId}
        projectName={opened.projectName}
        isReadOnly
        proposes={!isPhone}
        guestBar={isPhone ? null : <GuestBar onDraw={onDraw} ownerName={opened.ownerName} />}
        guestAside={isPhone ? <GuestPhoneHint /> : undefined}
      />
    </div>
  );
}

export default function SharedPlan() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const isPhone = useIsMobile();
  const [state, setState] = useState<PageState>({ kind: "opening" });

  const open = useCallback(async () => {
    setState({ kind: "opening" });
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
      }
      const answer = await redeemPlanLink(token);
      if (answer.status === "closed") {
        setState({ kind: "closed" });
        return;
      }
      // The owner or a member who opens the link works in the project's own planner, never as a visitor proposing.
      if (await isMemberOf(answer.projectId)) {
        navigate(`/projects/${answer.projectId}?tab=spaceplanner&subtab=floorplan`, { replace: true });
        return;
      }
      // The address wins over what the link was made with; an unknown view is the plan.
      const view = params.has("view") ? asPlanLinkView(params.get("view")) : answer.startView;
      const room = params.get("room") ?? (params.has("view") ? null : answer.startRoom);
      setState({ kind: "open", projectId: answer.projectId, projectName: answer.projectName, ownerName: answer.ownerName, view, room });
    } catch (error) {
      console.error("Opening shared plan failed:", error);
      setState({ kind: "failed" });
    }
  }, [token, params]);

  useEffect(() => {
    void open();
    // Once per address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (state.kind !== "open") return;
    analytics.capture(AnalyticsEvents.PLAN_LINK_OPENED, { view: state.view, device: isPhone ? "phone" : "computer" });
    // Once per opening; the device is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.kind]);

  // The planner's views are global: the next planner this tab opens starts on the plan again.
  useEffect(() => () => useFloorMapStore.getState().setViewMode("floor"), []);

  const drawOwn = useCallback(() => {
    analytics.capture(AnalyticsEvents.PLAN_LINK_CTA_CLICKED, { device: isPhone ? "phone" : "computer" });
    // The guest drawing, on a sheet of her own (as GuestPlannerGate's "Börja rita").
    queueDraftRooms([]);
    try {
      if (!localStorage.getItem("demo_view_role")) localStorage.setItem("demo_view_role", "homeowner");
    } catch {
      // Blocked storage: the demo asks who she is, as from the start page.
    }
    useFloorMapStore.getState().setViewMode("floor");
    navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
  }, [isPhone, navigate]);

  if (state.kind === "open") return <SharedPlanEditor opened={state} onDraw={drawOwn} />;

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center" data-testid={`shared-plan-${state.kind}`}>
        {state.kind === "opening" && (
          <>
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t("planShare.guest.opening")}</p>
          </>
        )}
        {state.kind === "closed" && (
          <>
            <p className="text-lg font-medium">{t("planShare.guest.closedTitle")}</p>
            <Button variant="outline" asChild>
              <Link to="/">{t("planShare.guest.toRenofine")}</Link>
            </Button>
          </>
        )}
        {state.kind === "failed" && (
          <>
            <p className="text-lg font-medium">{t("planShare.guest.failed")}</p>
            <Button onClick={() => void open()}>{t("planShare.guest.retry")}</Button>
          </>
        )}
      </div>
    </div>
  );
}
