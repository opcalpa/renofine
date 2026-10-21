import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

/**
 * A link to a project this visitor cannot open (CW-F02/F03). It used to flash an error toast and
 * drop them on the start page, so a shared drawing link read as broken. Now it says the two ways a
 * project can be out of reach (shared with another account, or kept in another browser) and gives
 * the way on for each.
 */
export const ProjectUnavailable = ({ signedIn }: { signedIn: boolean }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signInHere = `/auth?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&reason=link`;
  const otherAccount = async () => {
    await supabase.auth.signOut();
    navigate(signInHere);
  };
  return (
    <div className="container py-4 md:py-8">
      <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center" data-testid="project-unavailable">
        <FileQuestion className="mb-4 h-10 w-10 text-muted-foreground" strokeWidth={1.25} />
        <h2 className="mb-2 text-xl font-semibold">{t("projectUnavailable.title", "Projektet går inte att öppna här")}</h2>
        <p className="mb-6 text-muted-foreground">
          {signedIn
            ? t(
                "projectUnavailable.bodySignedIn",
                "Det är inte delat med kontot du är inloggad på. Be den som skickade länken att bjuda in din e-postadress, eller logga in med kontot länken skickades till."
              )
            : t(
                "projectUnavailable.bodyGuest",
                "Det finns inte i den här webbläsaren. Har länken skickats till din e-post, logga in med den adressen så öppnas projektet."
              )}
        </p>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <Button onClick={() => navigate(signedIn ? "/start" : signInHere)}>
            {signedIn ? t("projectUnavailable.toProjects", "Till mina projekt") : t("projectUnavailable.signIn", "Logga in")}
          </Button>
          <Button variant="outline" onClick={() => (signedIn ? void otherAccount() : navigate("/start"))}>
            {signedIn ? t("projectUnavailable.otherAccount", "Logga in med ett annat konto") : t("projectUnavailable.toProjects", "Till mina projekt")}
          </Button>
        </div>
      </div>
    </div>
  );
};
