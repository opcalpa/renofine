import { useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { getGuestRooms } from "@/services/guestStorageService";
import { queueDraftRooms } from "@/components/floormap/editor/sync/demoDraft";
import { guestRoomsToDraft } from "@/lib/guestDraftRooms";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * What a guest finds behind the planner tab of their own project.
 *
 * A guest project lives in the browser, and so does a guest's drawing: the same one key the demo
 * planner keeps (guest-can-draw steg 7). "Börja rita" hands the rooms she described in the guide
 * to the planner, which draws them on her own sheet with her measures (F205), not the demo flat.
 */
export const GuestPlannerGate = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const [, setSearchParams] = useSearchParams();
  const rooms = useMemo(() => guestRoomsToDraft(projectId ? getGuestRooms(projectId) : []), [projectId]);

  const startDrawing = () => {
    queueDraftRooms(rooms);
    // She told the guide who she is; the demo's "who are you" question would stand between her and her room.
    try {
      // What she answered wins over a role left by a visit to the example (which opens as Byggare):
      // she chose Hemägare and the band said "Visa som Byggare" (ux-rond 13 nov).
      const chosen = localStorage.getItem("guest_user_type");
      if (chosen || !localStorage.getItem("demo_view_role")) {
        localStorage.setItem("demo_view_role", chosen === "contractor" ? "contractor" : "homeowner");
      }
    } catch {
      // Blocked storage: the demo asks, as before.
    }
    navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`);
  };

  const names = rooms.map((r) => r.name).join(", ");
  // The phone reviews, the computer draws (CLAUDE.md 20 okt): no "Börja rita" here (atlas 17 nov).
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <div className="container py-4 md:py-8">
        <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
          <PenLine className="mb-4 h-10 w-10 text-muted-foreground" strokeWidth={1.25} />
          <h2 className="mb-2 text-xl font-semibold">{t("guestPlanner.phoneTitle", "Ritningen görs på datorn")}</h2>
          <p className="mb-6 text-muted-foreground">
            {t(
              "guestPlanner.phoneBody",
              "Här på telefonen ser du rummen och arbetena. Projektet finns bara på den här telefonen tills du skapar ett konto, och mejl räcker."
            )}
          </p>
          <Button className="w-full" onClick={() => setSearchParams({ tab: "overview" })}>
            {t("guestPlanner.phoneShowRooms", "Visa rummen")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-4 md:py-8">
      {/* The planner tab hides the app header, so the way back lives here. */}
      <Button variant="ghost" size="sm" onClick={() => setSearchParams({ tab: "overview" })}>
        <ArrowLeft className="mr-1 h-4 w-4" />
        {t("common.back", "Tillbaka")}
      </Button>
      <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
        <PenLine className="mb-4 h-10 w-10 text-muted-foreground" strokeWidth={1.25} />
        <h2 className="mb-2 text-xl font-semibold">{t("guestPlanner.title", "Rita din planlösning")}</h2>
        <p className="mb-2 text-muted-foreground">
          {rooms.length > 0
            ? t("guestPlanner.bodyRooms", "Vi ritar upp {{rooms}} med måtten du angav. Sedan drar du i väggarna och lägger till dörrar, fönster och skåp.", { rooms: names })
            : t("guestPlanner.bodyEmpty", "Du ritar på ett tomt blad: rum, dörrar, fönster och skåp.")}
        </p>
        <p className="mb-6 text-muted-foreground">
          {t(
            "guestPlanner.whereSaved",
            "Ritningen sparas i den här webbläsaren, utan konto. Vill du ha en länk till den på mejlen trycker du på Spara min ritning."
          )}
        </p>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <Button onClick={startDrawing}>{t("guestPlanner.startDrawing", "Börja rita")}</Button>
          <Button variant="outline" onClick={() => navigate("/auth")}>
            {t("guestPlanner.signIn", "Jag har redan ett konto")}
          </Button>
        </div>
      </div>
    </div>
  );
};
