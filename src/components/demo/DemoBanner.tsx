import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { DemoViewRole, DemoPhase } from "@/hooks/useDemoPreferences";

interface DemoBannerProps {
  role: DemoViewRole | null;
  phase: DemoPhase;
  onPhaseChange: (phase: DemoPhase) => void;
  onRoleChange: (role: DemoViewRole) => void;
  infoText?: string;
  /** In the planner: the call to action keeps the visitor's drawing instead. */
  onSaveDrawing?: () => void;
  /** The visitor's own sheet: hers, not the demo, so no "Demo" mark on it. */
  ownSheet?: boolean;
}

const PHASES: { value: DemoPhase; labelKey: string }[] = [
  { value: "planning", labelKey: "demo.phases.planning" },
  { value: "quote_sent", labelKey: "demo.phases.quoteSent" },
  { value: "active", labelKey: "demo.phases.active" },
];

const ROLES: { value: DemoViewRole; labelKey: string }[] = [
  { value: "contractor", labelKey: "demo.roles.builder" },
  { value: "homeowner", labelKey: "demo.roles.homeowner" },
];

export function DemoBanner({ role, phase, onPhaseChange, onRoleChange, infoText, onSaveDrawing, ownSheet }: DemoBannerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const currentPhase = PHASES.find((p) => p.value === phase) ?? PHASES[0];
  const currentRole = ROLES.find((r) => r.value === role) ?? ROLES[0];

  return (
    <div className="bg-primary text-primary-foreground px-4 py-2">
      <div className="flex items-center justify-center gap-x-3 gap-y-1.5 text-sm">
        {/* "Demo" label + role dropdown */}
        <div className="flex items-center gap-1.5 font-medium">
          {!ownSheet && (
            <span className="border border-primary-foreground/60 rounded px-1.5 py-0.5 text-xs" data-testid="demo-banner-mark">
              Demo
            </span>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="inline-flex items-center gap-1 rounded-full bg-primary-foreground/20 text-primary-foreground px-2.5 py-0.5 text-xs font-medium hover:bg-primary-foreground/30 transition-colors"
                title={t('demo.roleHint', 'Byt mellan hur en hemägare och en byggfirma ser samma ritning. Byggfirman ser priser.')}
                data-testid="demo-role-trigger"
              >
                <span className="font-normal text-primary-foreground/80">{t('demo.viewAsLabel', 'Visa som')}</span>
                {t(currentRole.labelKey)}
                <ChevronDown className="h-3 w-3" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-44 p-1" align="center">
              {ROLES.map((r) => (
                <button
                  key={r.value}
                  onClick={() => onRoleChange(r.value)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors",
                    role === r.value
                      ? "bg-accent font-medium"
                      : "hover:bg-muted"
                  )}
                >
                  {role === r.value && <Check className="h-3.5 w-3.5 shrink-0" />}
                  {role !== r.value && <span className="w-3.5 shrink-0" />}
                  {t(r.labelKey)}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>

        {/* Phase selector removed — planning is now a permanent tab,
           so users can see all views without switching project phase */}

        {/* Sign up CTA */}
        <Button
          size="sm"
          className="h-7 text-xs bg-primary-foreground text-primary hover:bg-primary-foreground/90"
          onClick={onSaveDrawing ?? (() => navigate("/auth"))}
        >
          {onSaveDrawing
            ? t("demo.banner.saveDrawing", "Spara min ritning")
            : t("demo.banner.signUp", "Create account")}
        </Button>
        {/* Said where the save button is, not in a toast over the planner's tools (blind reviews 20 okt: four toasts at once). */}
        {onSaveDrawing && (
          <span className="hidden text-[11px] text-primary-foreground/80 md:inline" data-testid="demo-banner-browser-only">
            {t("demo.banner.browserOnly", "Finns bara i den här webbläsaren tills du sparar")}
          </span>
        )}

        {/* Info popover — replaces the blue info bar */}
        {infoText && (
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/30 transition-colors">
                <Info className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 text-sm" align="end">
              {infoText}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}
