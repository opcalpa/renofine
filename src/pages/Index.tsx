import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useGuestMode } from "@/hooks/useGuestMode";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { saveGuestIntent } from "@/lib/guestIntent";
import { queueDraftRooms } from "@/components/floormap/editor/sync/demoDraft";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import { GuestRoleModal } from "@/components/guest/GuestRoleModal";
import { PublicNav } from "@/components/landing/PublicNav";
import { HeroSection } from "@/components/landing/sections/HeroSection";
import { LogoStrip } from "@/components/landing/sections/LogoStrip";
import { StatsBand } from "@/components/landing/sections/StatsBand";
import { BuilderFeatures } from "@/components/landing/sections/BuilderFeatures";
import { HomeownerSection } from "@/components/landing/sections/HomeownerSection";
import { TestimonialSection } from "@/components/landing/sections/TestimonialSection";
import { PricingSection } from "@/components/landing/sections/PricingSection";
import { FAQSection } from "@/components/landing/sections/FAQSection";
import { FinalCTA } from "@/components/landing/sections/FinalCTA";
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

  const handleDemoTab = useCallback(
    (tab: string) => {
      localStorage.setItem("demo_view_role", "contractor");
      navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=${tab}`);
    },
    [navigate]
  );

  /**
   * The hero's "Vad ska du renovera?" path. It skips the role modal AND the
   * welcome modal on purpose: those are the three clicks that stood between a
   * visitor and the plan. The role defaults to homeowner (the presets are
   * homeowner-shaped) and stays switchable from the guest header afterwards.
   */
  const handleStartPlan = useCallback(
    (description: string, preset: string | null) => {
      analytics.capture(AnalyticsEvents.GUEST_INTENT_SUBMITTED, {
        preset: preset ?? "typed",
        length: description.length,
      });
      saveGuestIntent({ description, preset });
      localStorage.setItem("guest_user_type", "homeowner");
      localStorage.setItem("guest_onboarding_completed", "true");
      enterGuestMode();
      navigate("/start");
    },
    [enterGuestMode, navigate]
  );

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
      <HeroSection onCta={handleCta} onDemo={handleDemo} onScreenshotClick={handleDemo} onStartPlan={handleStartPlan} />
      <LogoStrip />
      <StatsBand />
      <BuilderFeatures onDemoTab={handleDemoTab} onDrawOwn={handleDrawOwn} />
      <HomeownerSection />
      <TestimonialSection />
      <PricingSection onCta={handleCta} />
      <FAQSection />
      <FinalCTA onCta={handleCta} />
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
