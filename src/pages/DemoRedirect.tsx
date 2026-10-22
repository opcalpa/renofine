import { Navigate, useLocation } from "react-router-dom";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";

/**
 * `/demo`: the address people type or share for the example project. It opens the same project the
 * start page's "Titta på ett exempel" does (blind review 22 okt: it was a 404), keeping any
 * `?tab=…` so `/demo?tab=spaceplanner&subtab=floorplan` lands in the drawing.
 */
export default function DemoRedirect() {
  const { search } = useLocation();
  try {
    if (!localStorage.getItem("demo_view_role")) localStorage.setItem("demo_view_role", "contractor");
  } catch {
    // Blocked storage: the example asks who you are, as from the start page.
  }
  return <Navigate to={`/projects/${PUBLIC_DEMO_PROJECT_ID}${search}`} replace />;
}
