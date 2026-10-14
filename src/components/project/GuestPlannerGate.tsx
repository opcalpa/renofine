import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";

/**
 * What a guest finds behind the planner tab of their own project.
 *
 * A guest project lives in the browser, and the planner saves to an account,
 * so the planner cannot open here yet (guest-can-draw). Before this the guest
 * met a padlock and "Ingen behörighet" — a dead end that read as a mistake.
 * Now they learn why and get the two ways on: an account (the project moves
 * with them) or the demo, where their drawing stays in this browser.
 */
export const GuestPlannerGate = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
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
        <p className="mb-6 text-muted-foreground">
          {t(
            "guestPlanner.body",
            "Ritningen sparas i ditt konto. Skapa ett gratis konto, så följer projektet med och du ritar direkt. Vill du prova först? I demot ritar du fritt, och det du ritar finns kvar i den här webbläsaren."
          )}
        </p>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <Button onClick={() => navigate("/auth")}>{t("guestPlanner.createAccount", "Skapa konto gratis")}</Button>
          <Button
            variant="outline"
            onClick={() => navigate(`/projects/${PUBLIC_DEMO_PROJECT_ID}?tab=spaceplanner&subtab=floorplan`)}
          >
            {t("guestPlanner.tryDemo", "Prova ritverktyget")}
          </Button>
        </div>
      </div>
    </div>
  );
};
