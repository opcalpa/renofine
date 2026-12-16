import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFloorMapStore } from "@/components/floormap/store";
import { clearDemoDraft, demoBaseline } from "@/components/floormap/editor/sync/demoDraft";
import { useEditorUiStore } from "@/components/floormap/editor/state/uiStore";
import { saveDemoDrawing } from "@/services/saveDemoDrawing";
import { demoPriceCount } from "@/lib/priceList";
import { visitorShapes } from "@/services/demoDrawingCopy";
import { sendSignInLink, setPendingDrawing } from "@/services/pendingDrawing";
import { analytics, AnalyticsEvents } from "@/lib/analytics";

interface SaveDrawingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The drawing is in her own project, just before she is taken there. */
  onSaved?: () => void;
}

/**
 * The one question a visitor is asked: where should we send your drawing?
 * An e-mail address is the whole sign-up (guest-can-draw, nivå 1), and the
 * dialog says so: it creates an account (F201). An address that already has
 * one gets a sign-in link, and the drawing waits in this browser (F202).
 */
export function SaveDrawingDialog({ open, onOpenChange, onSaved }: SaveDrawingDialogProps) {
  const { t } = useTranslation();
  // Read when the dialog opens: the prices typed under Artiklar in this browser.
  const prices = open ? demoPriceCount() : 0;
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setLinkSentTo(null);
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const onPlan = shapes.filter((s) => !s.planId || s.planId === currentPlanId);
    const own = visitorShapes(onPlan, demoBaseline());
    const address = email.trim();
    const result = await saveDemoDrawing(address, own);
    if (result.status === "email-taken") {
      setPendingDrawing(own);
      const sent = result.linkSent || (await sendSignInLink(address));
      setBusy(false);
      if (!sent) {
        toast.error(t("demoSave.failed", "Det gick inte att spara ritningen. Försök igen om en stund."));
        return;
      }
      setLinkSentTo(address);
      return;
    }
    setBusy(false);
    if (result.status === "failed") {
      console.error("Save demo drawing failed:", result.message);
      toast.error(t("demoSave.failed", "Det gick inte att spara ritningen. Försök igen om en stund."));
      return;
    }
    analytics.capture(AnalyticsEvents.PLANNER_GAVE_EMAIL, { shapes: own.length });
    clearDemoDraft();
    // The demo's unsaved-change counter must not follow into the new project:
    // there it made the first autosave write to the demo's plan (refused).
    // Only the counter — clearing the plan id made the demo reload its own plan.
    useEditorUiStore.setState({ dirtyCounter: 0, dirtyUrgent: false });
    onOpenChange(false);
    toast.success(
      result.emailed
        ? t("demoSave.savedEmailed", "Sparad i ditt nya konto. Vi har mejlat länken dit till {{email}}.", { email: address })
        : t("demoSave.saved", "Sparad i ditt konto.")
    );
    onSaved?.();
    navigate(`/projects/${result.projectId}?tab=spaceplanner&subtab=floorplan`);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent size="sm">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{t("demoSave.title", "Spara din ritning")}</DialogTitle>
            <DialogDescription>
              {t(
                "demoSave.body",
                "Vi skapar ett konto på adressen och mejlar dig en länk dit. Då når du ritningen från vilken enhet som helst. Inget lösenord behövs."
              )}
              {prices > 0 && (
                <span className="mt-2 block" data-testid="save-drawing-prices">
                  {t("demoSave.prices", { count: prices, defaultValue: "Priserna du skrivit ({{count}} st) följer med till din prislista." })}
                </span>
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
            data-testid="save-drawing-email"
          />
          {linkSentTo && (
            <p className="mb-4 text-sm text-muted-foreground" data-testid="save-drawing-link-sent">
              {t(
                "demoSave.linkSent",
                "Adressen har redan ett konto. Vi har mejlat en inloggningslänk till {{email}}. Öppna den i den här webbläsaren, så hamnar ritningen i kontot.",
                { email: linkSentTo }
              )}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("demoSave.submit", "Spara och mejla mig länken")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
