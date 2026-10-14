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
import { clearDemoDraft } from "@/components/floormap/editor/sync/demoDraft";
import { useEditorUiStore } from "@/components/floormap/editor/state/uiStore";
import { saveDemoDrawing } from "@/services/saveDemoDrawing";
import { analytics, AnalyticsEvents } from "@/lib/analytics";

interface SaveDrawingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The one question a visitor is asked: where should we send your drawing?
 * An e-mail address is the whole sign-up (guest-can-draw, nivå 1).
 */
export function SaveDrawingDialog({ open, onOpenChange }: SaveDrawingDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setTaken(false);
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const own = shapes.filter((s) => !s.planId || s.planId === currentPlanId);
    const result = await saveDemoDrawing(email.trim(), own);
    setBusy(false);
    if (result.status === "email-taken") {
      setTaken(true);
      return;
    }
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
        ? t("demoSave.savedEmailed", "Sparad! Vi har mejlat länken till {{email}}.", { email: email.trim() })
        : t("demoSave.saved", "Sparad i ditt konto.")
    );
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
                "Vi mejlar dig en länk, så når du ritningen från vilken enhet som helst. Inget lösenord behövs."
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
          {taken && (
            <p className="mb-4 text-sm text-muted-foreground">
              {t(
                "demoSave.emailTaken",
                "Den adressen har redan ett konto. Logga in, så finns ritningen kvar i den här webbläsaren."
              )}{" "}
              <button type="button" className="underline" onClick={() => navigate("/auth")}>
                {t("demoSave.signIn", "Logga in")}
              </button>
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("demoSave.submit", "Mejla mig länken")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
