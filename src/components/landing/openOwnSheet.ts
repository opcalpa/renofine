import type { NavigateFunction } from "react-router-dom";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { queueDraftRooms } from "@/components/floormap/editor/sync/demoDraft";

/**
 * Her own sheet in the planner, no account and no questions first (guest-can-draw nivå 0): the hero's
 * "Rita upp bostaden" and a plan dropped on the landing page both open it. A drawing she already keeps
 * in this browser opens instead (queueDraftRooms keeps it).
 */
export function openOwnSheet(navigate: NavigateFunction): void {
  queueDraftRooms([]);
  try {
    if (!localStorage.getItem("demo_view_role")) localStorage.setItem("demo_view_role", "homeowner");
    // She came to draw, or with a plan whose import is asking: the drawing tab's intro would cover it (blind review 5 nov).
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem("demo-page-guide-seen") ?? "[]"));
    seen.add(`${localStorage.getItem("demo_view_role")}-spaceplanner`);
    sessionStorage.setItem("demo-page-guide-seen", JSON.stringify([...seen]));
  } catch {
    // Blocked storage: the demo asks who she is, as before.
  }
  navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
}
