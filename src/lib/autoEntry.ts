/**
 * Auto-entry (Carl 2026-07-07): a fresh app load that lands on the start page
 * continues straight into the user's most relevant project — last visited,
 * falling back to newest. The start page stays reachable: only the initial
 * load redirects, explicit in-app navigation to Start stays put.
 */
let initialPath = typeof window !== "undefined" ? window.location.pathname : "";
let consumed = false;

const LAST_PROJECT_KEY = "rf-last-project";

/**
 * True exactly once per app load, and only when the app was opened at the
 * start page (or root). Callers must check this AFTER their data is ready —
 * the first call wins whether or not it redirects.
 */
export function consumeAutoEntry(): boolean {
  if (consumed) return false;
  consumed = true;
  return initialPath === "/" || initialPath === "/start" || initialPath === "/projects";
}

/**
 * A sign-in that goes on to Start is a fresh entry too: the app was loaded on /auth, so the path read at boot
 * would never be Start (main.tsx imports this module first, so it no longer waits for the Projects chunk).
 */
export function armAutoEntry(): void {
  initialPath = "/start";
  consumed = false;
}

export function rememberLastProject(projectId: string): void {
  try {
    localStorage.setItem(LAST_PROJECT_KEY, projectId);
  } catch {
    /* private mode */
  }
}

export function getLastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}
