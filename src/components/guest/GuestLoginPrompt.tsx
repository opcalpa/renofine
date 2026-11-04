import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveGuestProjectsByEmail } from "@/services/guestAccount";
import { analytics, AnalyticsEvents } from "@/lib/analytics";

interface GuestLoginPromptProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the guest was about to do: the moment that makes the account worth it. */
  action?: "activate" | "share_rfq" | "save_quote" | "save_project";
  /** The guest project the page shows; the guest lands on its saved copy. */
  projectId?: string;
}

/**
 * The guest's wall (beslut 4 nov, PLG): an e-mail address is the whole sign-up, as "Spara min ritning". It
 * stands where something would otherwise be lost or cannot leave the browser: saving, starting the project,
 * sending it to builders. What the guest built (rooms, measurements, jobs) comes along.
 */
export function GuestLoginPrompt({ open, onOpenChange, action = "save_project", projectId }: GuestLoginPromptProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (open) analytics.capture(AnalyticsEvents.GUEST_WALL_SHOWN, { action });
  }, [open, action]);

  const titles: Record<NonNullable<GuestLoginPromptProps["action"]>, string> = {
    save_project: t("guest.wall.saveTitle", "Spara ditt projekt"),
    activate: t("guest.wall.activateTitle", "Spara projektet innan du startar det"),
    share_rfq: t("guest.wall.shareTitle", "Spara projektet innan du skickar det"),
    save_quote: t("guest.wall.quoteTitle", "Spara offerten"),
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const address = email.trim();
    setBusy(true);
    setLinkSentTo(null);
    const result = await saveGuestProjectsByEmail(address, projectId);
    setBusy(false);
    analytics.capture(AnalyticsEvents.GUEST_WALL_EMAIL_GIVEN, { action, outcome: result.status });
    if (result.status === "email-taken") {
      if (!result.linkSent) {
        toast.error(t("guest.wall.failed", "Det gick inte att spara. Försök igen om en stund."));
        return;
      }
      setLinkSentTo(address);
      return;
    }
    if (result.status === "failed") {
      console.error("Guest wall: save failed", result.message);
      toast.error(t("guest.wall.failed", "Det gick inte att spara. Försök igen om en stund."));
      return;
    }
    onOpenChange(false);
    toast.success(
      result.emailed
        ? t("guest.wall.savedEmailed", "Sparat i ditt nya konto. Vi har mejlat länken dit till {{email}}.", { email: address })
        : t("guest.wall.saved", "Sparat i ditt konto.")
    );
    navigate(result.projectId ? `/projects/${result.projectId}` : "/projects", { replace: true });
  };

  const signIn = () => {
    onOpenChange(false);
    navigate(`/auth?redirect=${encodeURIComponent(projectId ? `/projects/${projectId}` : "/projects")}`);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent size="sm">
        <form onSubmit={submit} data-testid="guest-wall">
          <DialogHeader>
            <DialogTitle>{titles[action]}</DialogTitle>
            <DialogDescription>
              {t(
                "guest.wall.body",
                "Vi skapar ett konto på adressen och mejlar dig en länk till projektet. Rummen, måtten och arbetena följer med. Inget lösenord behövs."
              )}
            </DialogDescription>
          </DialogHeader>
          <Input
            type="email"
            required
            autoFocus
            autoComplete="email"
            className="my-4"
            placeholder={t("demoSave.emailPlaceholder", "din@epost.se")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-testid="guest-wall-email"
          />
          {linkSentTo && (
            <p className="mb-4 text-sm text-muted-foreground" data-testid="guest-wall-link-sent">
              {t(
                "guest.wall.linkSent",
                "Adressen har redan ett konto. Vi har mejlat en inloggningslänk till {{email}}. Öppna den i den här webbläsaren, så följer projektet med.",
                { email: linkSentTo }
              )}
            </p>
          )}
          <DialogFooter className="items-center gap-2 sm:justify-between">
            <button
              type="button"
              onClick={signIn}
              className="whitespace-nowrap text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              {t("guest.wall.haveAccount", "Jag har ett konto")}
            </button>
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("guest.wall.submit", "Spara och mejla mig länken")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
