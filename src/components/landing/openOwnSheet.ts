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
  } catch {
    // Blocked storage: the demo asks who she is, as before.
  }
  navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
}
