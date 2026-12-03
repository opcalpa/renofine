/**
 * The one way to change the app's language: i18n now, and the profile's language_preference when signed in, which
 * useProfileLanguage reads back on the next page. Changing only i18n looked like it worked and was undone on the
 * next load (nattsvep: Space Planner and the public nav).
 */
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuthSession } from "@/hooks/useAuthSession";

export function useSetLanguage(): (code: string) => Promise<void> {
  const { i18n } = useTranslation();
  const { user } = useAuthSession();
  return useCallback(
    async (code: string) => {
      await i18n.changeLanguage(code);
      if (!user) return;
      const { error } = await supabase.from("profiles").update({ language_preference: code }).eq("user_id", user.id);
      if (error) console.error("Error updating language preference:", error);
    },
    [i18n, user]
  );
}
