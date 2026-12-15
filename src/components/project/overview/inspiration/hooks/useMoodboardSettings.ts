/**
 * The moodboard's background and spacing, saved on the project so everyone sees the same board (BACKLOG
 * photos-kept-as-before-2026-12-15). Until now they were per person; what someone had set there is the start value
 * until the project has its own.
 */
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePersistedPreference } from "@/hooks/usePersistedPreference";

export interface MoodboardSettings {
  bg: string;
  gap: boolean;
  gapSize: number;
}

export function useMoodboardSettings(projectId: string) {
  const queryClient = useQueryClient();
  const [ownBg] = usePersistedPreference("moodboard-bg", "#f5f0eb");
  const [ownGap] = usePersistedPreference("moodboard-gap", true);
  const [ownGapSize] = usePersistedPreference("moodboard-gap-size", 8);
  const key = ["moodboard-settings", projectId];
  const { data } = useQuery({
    queryKey: key,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Partial<MoodboardSettings>> => {
      const { data: row } = await supabase.from("projects").select("moodboard_settings").eq("id", projectId).maybeSingle();
      return ((row?.moodboard_settings as Partial<MoodboardSettings> | null) ?? {});
    },
  });
  const settings: MoodboardSettings = {
    bg: data?.bg ?? ownBg,
    gap: data?.gap ?? ownGap,
    gapSize: data?.gapSize ?? ownGapSize,
  };

  const set = useCallback(
    (change: Partial<MoodboardSettings>) => {
      const next = { ...(queryClient.getQueryData<Partial<MoodboardSettings>>(["moodboard-settings", projectId]) ?? {}), ...change };
      queryClient.setQueryData(["moodboard-settings", projectId], next);
      // Only the owner may change the project; for anyone else the change stays on this screen.
      void supabase.from("projects").update({ moodboard_settings: next }).eq("id", projectId).then(({ error }) => {
        if (error) console.error("moodboard settings not saved", error);
      });
    },
    [projectId, queryClient],
  );

  return { settings, set, key };
}
