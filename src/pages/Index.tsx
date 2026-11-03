import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useGuestMode } from "@/hooks/useGuestMode";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { queueDraftRooms } from "@/components/floormap/editor/sync/demoDraft";
import { GuestRoleModal } from "@/components/guest/GuestRoleModal";
import { PublicNav } from "@/components/landing/PublicNav";
import { StageHero, useDesktop } from "@/components/landing/sections/StageHero";
import { ChainSection, type StageTarget } from "@/components/landing/sections/ChainSection";
import { DoorSection } from "@/components/landing/sections/DoorSection";
import { LandingFooter } from "@/components/landing/sections/LandingFooter";

const Index = () => {
  const navigate = useNavigate();
  const { enterGuestMode } = useGuestMode();
  const [showRoleModal, setShowRoleModal] = useState(false);

  useEffect(() => {
    const guestState = localStorage.getItem("renofine_guest_mode");
    if (guestState) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        navigate("/start");
      }
    });
  }, [navigate]);

  const handleCta = useCallback(() => {
    setShowRoleModal(true);
  }, []);

  const handleLogin = useCallback(() => {
    navigate("/auth");
  }, [navigate]);

  const handleDemo = useCallback(() => {
    localStorage.setItem("demo_view_role", "contractor");
    // Land on Översikt — cover photo, room photos and budget cards make a
    // warmer first impression than the raw task table.
    navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}`);
  }, [navigate]);

  // Her own sheet in the planner, no account and no questions first (guest-can-draw nivå 0).
  const handleDrawOwn = useCallback(() => {
    queueDraftRooms([]);
    try {
      if (!localStorage.getItem("demo_view_role")) localStorage.setItem("demo_view_role", "homeowner");
    } catch {
      // Blocked storage: the demo asks who she is, as before.
    }
    navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
  }, [navigate]);

  // A step's "Visa i exemplet": the scene above on a computer, the example in the app on a phone.
  const desktop = useDesktop();
  const [stageShow, setStageShow] = useState<{ tab: string; view?: string; n: number } | null>(null);
  const handleShow = useCallback(
    (target: StageTarget) => {
      if (desktop) {
        setStageShow((prev) => ({ tab: target.tab, view: target.view, n: (prev?.n ?? 0) + 1 }));
        return;
      }
      const tab = {
        drawing: "spaceplanner&subtab=floorplan",
        rooms: "spaceplanner&subtab=rooms",
        budget: "budget",
        purchases: "purchases",
        customer: "sharing",
      }[target.tab];
      // The client's view is the homeowner's lens; everything else opens as the builder sees it.
      localStorage.setItem("demo_view_role", target.tab === "customer" ? "homeowner" : "contractor");
      navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=${tab}`);
    },
    [desktop, navigate]
  );

  const handleScrollTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }, []);

  return (
    <div
      data-page="landing"
      style={{
        minHeight: "100vh",
        fontFamily: '"Inter Tight", "Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <PublicNav onCta={handleCta} onLogin={handleLogin} onScrollTo={handleScrollTo} />
      <StageHero onDraw={handleDrawOwn} onCta={handleCta} onDemo={handleDemo} show={stageShow} />
      <ChainSection onShow={handleShow} />
      <DoorSection onStart={desktop ? handleDrawOwn : handleCta} desktop={desktop} />
      <LandingFooter />

      <GuestRoleModal
        open={showRoleModal}
        onOpenChange={setShowRoleModal}
        onSelect={(role) => {
          setShowRoleModal(false);
          localStorage.setItem("guest_user_type", role);
          enterGuestMode();
          navigate("/start");
        }}
      />
    </div>
  );
};

export default Index;
