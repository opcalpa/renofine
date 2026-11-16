import { useCallback, useEffect, useState } from "react";
import { I18nextProvider } from "react-i18next";
import i18n, { SUPPORTED_LANGUAGES } from "@/i18n/config";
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
function EmbedStageBody() {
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
    const url = `/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`;
    if (window.parent === window) {
      window.location.assign(url);
      return;
    }
    // Framed by another site (carlpalmquist.com): the message below never reaches it, so the
    // planner opens in a new tab instead of the button doing nothing.
    let sameOriginParent = false;
    try { sameOriginParent = window.parent.location.origin === window.location.origin; } catch { sameOriginParent = false; }
    if (!sameOriginParent) {
      window.open(url, "_blank", "noopener");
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

// ?lng=en lets the embedding site pick the language (carlpalmquist.com is English), the same way
// /embed/renaida does: a CLONED i18n instance keeps the choice inside the frame, so a visitor's own
// renofine.com language (shared localStorage, same origin) is left alone.
export default function EmbedStage() {
  const [framed, setFramed] = useState<typeof i18n | null>(null);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("lng") || "";
    if (!(SUPPORTED_LANGUAGES as readonly string[]).includes(want)) {
      setFramed(i18n);
      return;
    }
    // Locales load on demand: pull the framed language into the shared store before cloning,
    // a clone of an unloaded language paints raw keys.
    let cancelled = false;
    i18n
      .loadLanguages(want)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setFramed(i18n.cloneInstance({ lng: want, initImmediate: false }));
      });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!framed) return null;
  return (
    <I18nextProvider i18n={framed}>
      <EmbedStageBody />
    </I18nextProvider>
  );
}
