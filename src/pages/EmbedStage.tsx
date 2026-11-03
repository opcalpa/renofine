import { useEffect } from "react";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { PlannerStage } from "@/components/landing/stage/PlannerStage";

/**
 * /embed/stage — the landing page's scene: the public demo in the app's own views,
 * locked, sized to whatever frame holds it. The landing hero shows it in an iframe so
 * Konva, three and the project tabs never load on "/" itself, and the planner keeps its
 * one-per-document stores to itself. carlpalmquist.com can frame the same page.
 *
 * Tells its parent what the visitor touched (postMessage), so the landing page can
 * count it; reads nothing back.
 */
export default function EmbedStage() {
  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);

  const report = (what: string) => {
    if (window.parent === window) return;
    window.parent.postMessage({ source: "renofine-stage", what }, window.location.origin);
  };

  return (
    <div className="h-screen w-screen">
      <PlannerStage projectId={PUBLIC_DEMO_PROJECT_ID} onInteract={report} />
    </div>
  );
}
