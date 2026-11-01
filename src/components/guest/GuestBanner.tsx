/**
 * GuestBanner Component
 * One quiet line for guests: where their work is saved, and the way to an account.
 * Warns via toast when storage usage reaches 90%.
 */

import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { HardDrive } from "lucide-react";
import { useGuestMode } from "@/hooks/useGuestMode";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface GuestBannerProps {
  className?: string;
  compact?: boolean;
}

export function GuestBanner({ className }: GuestBannerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { storageUsage, refreshStorageUsage } = useGuestMode();
  const hasWarnedRef = useRef(false);

  // Refresh storage usage on mount
  useEffect(() => {
    refreshStorageUsage();
  }, [refreshStorageUsage]);

  // Warn once via toast when storage reaches 90%
  useEffect(() => {
    if (storageUsage.percentage >= 90 && !hasWarnedRef.current) {
      hasWarnedRef.current = true;
      toast.warning(
        t('guest.limitWarning', "You're approaching the storage limit. Sign in for more space."),
        { duration: 8000 }
      );
    }
  }, [storageUsage.percentage, t]);

  // Quiet (PLG-domen 1 nov): the account is asked for where it has an answer (files in the card, "Spara
  // planen"), so this only marks the consequence and stays out of the way.
  return (
    <div className={cn("flex items-center justify-center gap-1.5 border-b px-4 py-1.5 text-xs text-muted-foreground", className)}>
      <HardDrive className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{t('guest.bannerQuiet', 'Sparas i den här webbläsaren.')}</span>
      <button type="button" className="shrink-0 underline underline-offset-2 hover:text-foreground" onClick={() => navigate("/auth?mode=signup")}>
        {t('guest.bannerCreate', 'Skapa konto')}
      </button>
    </div>
  );
}
