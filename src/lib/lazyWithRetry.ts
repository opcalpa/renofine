import { ComponentType, lazy } from "react";

/**
 * Lazy import with retry on chunk-load failure.
 *
 * When a new build is deployed, browsers with the previous index.html cached
 * still reference old chunk filenames (e.g. `DashboardRedesign-abc123.js`).
 * Those chunks are gone from the CDN, so the dynamic import throws
 * "Failed to fetch dynamically imported module" and Suspense locks the UI.
 *
 * This helper:
 * 1. Retries the import once after a short delay.
 * 2. On permanent failure, runs `onPermanentFail` (e.g. clear a sticky toggle
 *    in localStorage) and reloads the page so the browser fetches the fresh
 *    index.html with the correct chunk hashes.
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  importer: () => Promise<{ default: T }>,
  onPermanentFail?: () => void,
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      // Wait a beat — the deployment may still be propagating.
      await new Promise((r) => setTimeout(r, 800));
      try {
        return await importer();
      } catch {
        // Permanent failure: clean up sticky state and force a fresh page load.
        try { onPermanentFail?.(); } catch { /* ignore cleanup errors */ }
        reloadForNewVersion();
        throw firstErr;
      }
    }
  });
}

/**
 * A file of the running version is gone or not out yet (a deploy happened while the page was open): load the page
 * again so it fetches the new version. At most once a minute, so a real outage never loops (Carl 15 dec: "Something
 * went wrong" on the drawing page right after a push).
 */
export function reloadForNewVersion(): void {
  if (typeof window === "undefined") return;
  const last = Number(sessionStorage.getItem("rf_chunk_reload") ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem("rf_chunk_reload", String(Date.now()));
  window.location.reload();
}
