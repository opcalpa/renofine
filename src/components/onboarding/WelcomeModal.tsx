import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { analytics, AnalyticsEvents } from "@/lib/analytics";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Home, Wrench, Loader2, ArrowLeft, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type UserType = "homeowner" | "contractor";
type Step = "language" | "userType";
/**
 * What opens when the welcome is done. "new" = the Nytt projekt card (onboarding betyg 1 nov: "Hur vill
 * du börja?" offered four ways that the card and the landing already have). The rest are kept for
 * callers that still pass them.
 */
export type QuickStartChoice = "new" | "guided" | "import" | "blank" | "explore";


const PRIMARY_LANGUAGES = [
  { code: "sv", native: "Svenska", flag: "\u{1F1F8}\u{1F1EA}" },
  { code: "en", native: "English", flag: "\u{1F1EC}\u{1F1E7}" },
  { code: "pl", native: "Polski", flag: "\u{1F1F5}\u{1F1F1}" },
  { code: "uk", native: "Українська", flag: "\u{1F1FA}\u{1F1E6}" },
];

const ADDITIONAL_LANGUAGES = [
  { code: "de", native: "Deutsch", flag: "\u{1F1E9}\u{1F1EA}" },
  { code: "fr", native: "Français", flag: "\u{1F1EB}\u{1F1F7}" },
  { code: "es", native: "Español", flag: "\u{1F1EA}\u{1F1F8}" },
  { code: "ro", native: "Română", flag: "\u{1F1F7}\u{1F1F4}" },
  { code: "lt", native: "Lietuvių", flag: "\u{1F1F1}\u{1F1F9}" },
  { code: "et", native: "Eesti", flag: "\u{1F1EA}\u{1F1EA}" },
];

const ALL_LANGUAGES = [...PRIMARY_LANGUAGES, ...ADDITIONAL_LANGUAGES];

/** The language is known when it was chosen before or the browser speaks one of ours: then it is not asked. */
const languageKnown = () => {
  const codes = new Set(ALL_LANGUAGES.map((l) => l.code));
  try {
    const saved = localStorage.getItem("i18nextLng");
    if (saved && codes.has(saved.slice(0, 2))) return true;
  } catch {
    // Blocked storage: the browser's language decides.
  }
  return (navigator.languages ?? [navigator.language]).some((l) => codes.has(l.slice(0, 2)));
};

interface WelcomeModalProps {
  open: boolean;
  profileId?: string | null;
  onComplete: (userType: UserType, quickStart?: QuickStartChoice) => void;
}

export function WelcomeModal({ open, profileId, onComplete }: WelcomeModalProps) {
  const { t, i18n } = useTranslation();
  const hasPreselectedType = !profileId && !!localStorage.getItem("guest_user_type");
  // Only what cannot be known is asked (onboarding betyg 1 nov): a guest who chose a role on the landing in a
  // language we speak is asked nothing at all.
  const [step, setStep] = useState<Step | null>(() => (!languageKnown() ? "language" : hasPreselectedType ? null : "userType"));
  const [selectedLanguage, setSelectedLanguage] = useState<string>(i18n.language);
  const [selectedType, setSelectedType] = useState<UserType | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAllLanguages, setShowAllLanguages] = useState(false);

  // Pre-fill user type from guest selection (avoids asking twice)
  useEffect(() => {
    if (!profileId) {
      const guestType = localStorage.getItem("guest_user_type") as UserType | null;
      if (guestType) setSelectedType(guestType);
    }
  }, [profileId]);

  useEffect(() => {
    if (open) {
      analytics.capture(AnalyticsEvents.ONBOARDING_STARTED);
    }
  }, [open]);

  // Nothing to ask: done at once, straight to the card.
  useEffect(() => {
    if (open && step === null) void handleQuickStartChoice("new");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const selectedInAdditional = ADDITIONAL_LANGUAGES.some(l => l.code === selectedLanguage);

  const handleLanguageContinue = async () => {
    if (!selectedLanguage) return;

    await i18n.changeLanguage(selectedLanguage);
    localStorage.setItem("i18nextLng", selectedLanguage);

    if (profileId) {
      try {
        await supabase
          .from("profiles")
          .update({ language_preference: selectedLanguage })
          .eq("id", profileId);
      } catch (error) {
        console.error("Error saving language preference:", error);
      }
    }

    analytics.capture(AnalyticsEvents.ONBOARDING_STEP_COMPLETED, {
      step: "language",
      language: selectedLanguage,
    });

    // Feet and inches only where they are the norm; changed in the settings, never asked.
    const measurement = selectedLanguage === "en" && /^en-(US|LR|MM)$/i.test(navigator.language) ? "imperial" : "metric";
    localStorage.setItem("renofine_measurement_system", measurement);
    if (profileId) {
      try {
        await supabase.from("profiles").update({ measurement_system: measurement } as Record<string, unknown>).eq("id", profileId);
      } catch { /* ignore */ }
    }
    if (hasPreselectedType) await handleQuickStartChoice("new");
    else setStep("userType");
  };

  const handleUserTypeContinue = async () => {
    if (!selectedType) return;

    setSaving(true);
    try {
      if (profileId) {
        const { error } = await supabase
          .from("profiles")
          .update({
            onboarding_user_type: selectedType,
            ...(selectedType === "contractor" ? { is_professional: true } : {}),
          })
          .eq("id", profileId);

        if (error) throw error;
      } else {
        localStorage.setItem("guest_user_type", selectedType);
      }

      analytics.capture(AnalyticsEvents.ONBOARDING_STEP_COMPLETED, {
        step: "user_type",
        user_type: selectedType,
      });

      await handleQuickStartChoice("new");
    } catch (error) {
      console.error("Error saving user type:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStartChoice = async (choice: QuickStartChoice) => {
    setSaving(true);
    try {
      if (profileId) {
        const { error } = await supabase
          .from("profiles")
          .update({ onboarding_welcome_completed: true })
          .eq("id", profileId);

        if (error) throw error;
      } else {
        localStorage.setItem("guest_onboarding_completed", "true");
      }

      analytics.capture(AnalyticsEvents.ONBOARDING_COMPLETED, {
        user_type: selectedType,
        quick_start_choice: choice,
      });

      // The role chosen on the landing, read here too: on a welcome with nothing to ask, the effect that
      // copies it into state has not landed yet.
      onComplete(selectedType ?? ((localStorage.getItem("guest_user_type") as UserType | null) ?? "homeowner"), choice);
    } catch (error) {
      console.error("Error completing onboarding:", error);
    } finally {
      setSaving(false);
    }
  };

  const prevStep = (target: Step) => (
    <button
      onClick={() => setStep(target)}
      className="absolute left-0 top-0 p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
    >
      <ArrowLeft className="h-4 w-4" />
    </button>
  );

  const stepIndicator = (current: number, total: number) => (
    <div className="flex gap-1.5 justify-center mt-1">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={cn(
            "h-1 rounded-full transition-all",
            i === current ? "w-6 bg-[#2F5D4E]" : "w-1.5 bg-border"
          )}
        />
      ))}
    </div>
  );

  const asksLanguage = !languageKnown() || step === "language";
  const totalSteps = (asksLanguage ? 1 : 0) + (hasPreselectedType ? 0 : 1);
  const currentStepIndex = step === "userType" && asksLanguage ? 1 : 0;

  if (step === null) return null;

  return (
    <Dialog open={open}>
      <DialogContent
        className="sm:max-w-md p-0 gap-0 overflow-hidden border-0 shadow-lg"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Brand header */}
        <div className="flex flex-col items-center pt-8 pb-4 px-6">
          <img
            src="/brand/svg/mark/mark-green.svg"
            alt="Renofine"
            className="h-12 w-12 mb-4"
          />
          {totalSteps > 1 && stepIndicator(currentStepIndex, totalSteps)}
        </div>

        <div className="px-6 pb-6">
          {step === "language" && (
            <>
              <h2 className="font-display text-xl font-normal tracking-tight text-center mb-1">
                {t("welcome.chooseLanguage", "Choose your language")}
              </h2>
              <p className="text-sm text-muted-foreground text-center mb-5">
                {t("welcome.chooseLanguageDesc", "You can change this later in settings")}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(showAllLanguages || selectedInAdditional ? ALL_LANGUAGES : PRIMARY_LANGUAGES).map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => setSelectedLanguage(lang.code)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 p-3 rounded-lg border transition-all",
                      selectedLanguage === lang.code
                        ? "border-[#2F5D4E] bg-[#2F5D4E]/5"
                        : "border-border hover:border-[#2F5D4E]/30"
                    )}
                  >
                    <span className="text-2xl">{lang.flag}</span>
                    <span className="text-xs font-medium">{lang.native}</span>
                  </button>
                ))}
              </div>

              {!showAllLanguages && !selectedInAdditional && (
                <button
                  onClick={() => setShowAllLanguages(true)}
                  className="flex items-center justify-center gap-1 w-full mt-2 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ChevronDown className="h-3 w-3" />
                  {t("welcome.moreLanguages", "+6 more languages")}
                </button>
              )}

              <Button
                onClick={handleLanguageContinue}
                disabled={!selectedLanguage}
                className="w-full mt-4 bg-[#2F5D4E] hover:bg-[#2F5D4E]/90"
                size="lg"
              >
                {t("welcome.continue", "Continue")}
              </Button>
            </>
          )}

          {step === "userType" && (
            <>
              <div className="relative mb-1">
                {asksLanguage && prevStep("language")}
                <h2 className="font-display text-xl font-normal tracking-tight text-center">
                  {t("welcome.title")}
                </h2>
              </div>
              <p className="text-sm text-muted-foreground text-center mb-5">
                {t("welcome.subtitle")}
              </p>

              <div className="grid grid-cols-2 gap-3">
                {([
                  { type: "homeowner" as UserType, icon: Home, labelKey: "welcome.homeowner", descKey: "welcome.homeownerDesc" },
                  { type: "contractor" as UserType, icon: Wrench, labelKey: "welcome.contractor", descKey: "welcome.contractorDesc" },
                ]).map(({ type, icon: Icon, labelKey, descKey }) => (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type)}
                    className={cn(
                      "flex flex-col items-center gap-3 p-5 rounded-lg border transition-all",
                      selectedType === type
                        ? "border-[#2F5D4E] bg-[#2F5D4E]/5"
                        : "border-border hover:border-[#2F5D4E]/30"
                    )}
                  >
                    <div
                      className={cn(
                        "h-12 w-12 rounded-full flex items-center justify-center",
                        selectedType === type ? "bg-[#2F5D4E]/10" : "bg-muted"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-6 w-6",
                          selectedType === type ? "text-[#2F5D4E]" : "text-muted-foreground"
                        )}
                      />
                    </div>
                    <div className="text-center">
                      <p className="font-medium text-sm">{t(labelKey)}</p>
                      <p className="text-xs text-muted-foreground mt-1">{t(descKey)}</p>
                    </div>
                  </button>
                ))}
              </div>

              <Button
                onClick={handleUserTypeContinue}
                disabled={!selectedType || saving}
                className="w-full mt-4 bg-[#2F5D4E] hover:bg-[#2F5D4E]/90"
                size="lg"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  t("welcome.continue")
                )}
              </Button>
            </>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
}

export default WelcomeModal;
