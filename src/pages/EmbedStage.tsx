import { useCallback, useEffect, useState } from "react";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { PlannerStage } from "@/components/landing/stage/PlannerStage";

/**
 * /embed/stage — the landing page's scene: the public demo in the app's own views,
 * locked, sized to whatever frame holds it. The landing hero shows it in an iframe so
 * Konva, three and the project tabs never load on "/" itself, and the planner keeps its
 * one-per-document stores to itself. carlpalmquist.com can frame the same page.
 *
 * Tells its parent what the visitor touched (postMessage), so the landing page can
 * count it, and opens the part of the example the landing page asks for.
 */
export default function EmbedStage() {
  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, []);

  // A file dragged straight into the scene belongs to the landing page: the frame never opens it in its place.
  useEffect(() => {
    if (window.parent === window) return;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      window.parent.postMessage({ source: "renofine-stage", fileDrag: true }, window.location.origin);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      window.parent.postMessage({ source: "renofine-stage", files: Array.from(e.dataTransfer?.files ?? []) }, window.location.origin);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);

  // The landing page may ask for a part of the example (a step's "Visa i exemplet"): same origin only.
  const [command, setCommand] = useState<{ tab: string; view?: string; n: number } | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { source?: string; tab?: string; view?: string } | null;
      if (data?.source !== "renofine-landing" || !data.tab) return;
      setCommand((prev) => ({ tab: data.tab as string, view: data.view, n: (prev?.n ?? 0) + 1 }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const report = (what: string) => {
    if (window.parent === window) return;
    window.parent.postMessage({ source: "renofine-stage", what }, window.location.origin);
  };
  // She goes on in the planner: the page around the frame navigates, the frame cannot.
  const openPlanner = useCallback(() => {
    if (window.parent === window) {
      window.location.assign(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
      return;
    }
    window.parent.postMessage({ source: "renofine-stage", open: "planner" }, window.location.origin);
  }, []);
  const reportTab = useCallback((active: string) => {
    if (window.parent === window) return;
    window.parent.postMessage({ source: "renofine-stage", active }, window.location.origin);
  }, []);

  return (
    <div className="h-screen w-screen">
      <PlannerStage projectId={PUBLIC_DEMO_PROJECT_ID} onInteract={report} command={command} onReady={() => report("ready")} onTabChange={reportTab} onContinue={openPlanner} />
    </div>
  );
}
