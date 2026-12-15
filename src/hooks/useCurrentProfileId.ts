import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Answered once per signed-in user: a row that opens must not wait for "who am I" before its buttons work.
const known = new Map<string, string>();

/**
 * Returns the current authenticated user's profile id (null until resolved or
 * when signed out). Comments and other author-scoped records store the profile
 * id in `created_by_user_id`, so ownership checks compare against this value.
 */
export function useCurrentProfileId(): string | null {
  const [profileId, setProfileId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return;
      const cached = known.get(user.id);
      if (cached) {
        if (active) setProfileId(cached);
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!profile) return;
      known.set(user.id, profile.id);
      if (active) setProfileId(profile.id);
    })();
    return () => {
      active = false;
    };
  }, []);

  return profileId;
}
