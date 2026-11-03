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
// A quote or invoice link reaches the same box (nattprov 3 nov: it said "Fakturan hittades inte" for a quote).
const DOCUMENT_COPY = {
  project: {
    title: ["projectUnavailable.title", "Projektet går inte att öppna här"],
    signedIn: ["projectUnavailable.bodySignedIn", "Det är inte delat med kontot du är inloggad på. Be den som skickade länken att bjuda in din e-postadress, eller logga in med kontot länken skickades till."],
    guest: ["projectUnavailable.bodyGuest", "Det finns inte i den här webbläsaren. Har länken skickats till din e-post, logga in med den adressen så öppnas projektet."],
  },
  quote: {
    title: ["projectUnavailable.quoteTitle", "Offerten går inte att öppna här"],
    signedIn: ["projectUnavailable.quoteBodySignedIn", "Den är inte skickad till kontot du är inloggad på, eller inte skickad än. Be firman skicka den till din e-postadress, eller logga in med adressen mejlet kom till."],
    guest: ["projectUnavailable.quoteBodyGuest", "Logga in med adressen mejlet kom till, så öppnas offerten."],
  },
  invoice: {
    title: ["projectUnavailable.invoiceTitle", "Fakturan går inte att öppna här"],
    signedIn: ["projectUnavailable.invoiceBodySignedIn", "Den är inte skickad till kontot du är inloggad på, eller inte skickad än. Be firman skicka den till din e-postadress, eller logga in med adressen mejlet kom till."],
    guest: ["projectUnavailable.invoiceBodyGuest", "Logga in med adressen mejlet kom till, så öppnas fakturan."],
  },
} as const;

export const ProjectUnavailable = ({
  signedIn,
  kind = "project",
}: {
  signedIn: boolean;
  kind?: keyof typeof DOCUMENT_COPY;
}) => {
  const copy = DOCUMENT_COPY[kind];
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
        <h2 className="mb-2 text-xl font-semibold">{t(copy.title[0], copy.title[1])}</h2>
        <p className="mb-6 text-muted-foreground">{signedIn ? t(copy.signedIn[0], copy.signedIn[1]) : t(copy.guest[0], copy.guest[1])}</p>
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
