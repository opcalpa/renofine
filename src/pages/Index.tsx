import { useEffect, useRef, useState, useCallback } from "react";
import { handLandingFiles } from "@/lib/landingFiles";
import { openOwnSheet } from "@/components/landing/openOwnSheet";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useGuestMode } from "@/hooks/useGuestMode";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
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
  const planPicker = useRef<HTMLInputElement>(null);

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
  const handleDrawOwn = useCallback(() => openOwnSheet(navigate), [navigate]);

  // A step's "Visa i exemplet" on a phone, which has no scene: the example opens in the app on that tab.
  // On a computer the steps stand beside the scene (StageTour) and open their part there.
  const desktop = useDesktop();
  const handleShow = useCallback(
    (target: StageTarget) => {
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
    [navigate]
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
      {/* The phone's main button asks for the plan first; who you are comes after (ux-rond 13 nov). */}
      <input
        ref={planPicker}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        data-testid="landing-plan-picker"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          handLandingFiles(files);
          setShowRoleModal(true);
        }}
      />
      <StageHero onDraw={handleDrawOwn} onCta={() => planPicker.current?.click()} onDemo={handleDemo} />
      {!desktop && <ChainSection onShow={handleShow} />}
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
