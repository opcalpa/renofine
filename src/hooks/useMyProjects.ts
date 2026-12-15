/**
 * useMyProjects — the user's own and shared projects (and optionally their
 * latest quotes) for the header's "Mina Projekt" lists. Start ▾ and the
 * project name inside a project read the same list.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PUBLIC_DEMO_PROJECT_ID, PUBLIC_DEMO_PROJECT_TYPE } from "@/constants/publicDemo";
import { useAuthSession } from "@/hooks/useAuthSession";

export interface SimpleProject {
  id: string;
  name: string;
  project_type: string | null;
}

export interface SimpleQuote {
  id: string;
  title: string;
  project_name: string | null;
}

export function useMyProjects(enabled: boolean, withQuotes = false) {
  const { user } = useAuthSession();
  const [projects, setProjects] = useState<SimpleProject[]>([]);
  const [quotes, setQuotes] = useState<SimpleQuote[]>([]);

  useEffect(() => {
    if (!user || !enabled) return;

    let cancelled = false;
    (async () => {
      // Resolve profile.id so we can scope explicitly. RLS lets system_admins
      // see every project across the DB, which would turn "Mina Projekt" into
      // "All projects". Trust the user's scope, not the policy.
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      const profileId = profile?.id;
      if (!profileId || cancelled) return;

      // Own projects + shared with me. Exclude the global public demo since
      // its RLS exposes it to every logged-in user. `.neq` alone drops NULL
      // project_type rows, hence the OR with IS NULL.
      const publicDemoFilter = `project_type.is.null,project_type.neq.${PUBLIC_DEMO_PROJECT_TYPE}`;
      const [ownRes, sharesRes] = await Promise.all([
        supabase
          .from("projects")
          .select("id, name, project_type, created_at")
          .eq("owner_id", profileId)
          .is("deleted_at", null)
          .or(publicDemoFilter)
          .order("created_at", { ascending: false }),
        supabase
          .from("project_shares")
          .select("project_id")
          .eq("shared_with_user_id", profileId)
          // A drawing opened through a plan link is not one of my projects.
          .is("plan_link_id", null),
      ]);

      let sharedRows: SimpleProject[] = [];
      const sharedIds = (sharesRes.data || []).map((s) => s.project_id);
      if (sharedIds.length > 0) {
        const { data } = await supabase
          .from("projects")
          .select("id, name, project_type, created_at")
          .in("id", sharedIds)
          .is("deleted_at", null)
          .or(publicDemoFilter);
        sharedRows = (data || []) as SimpleProject[];
      }

      if (cancelled) return;
      const merged = [...(ownRes.data || []) as SimpleProject[]];
      for (const sp of sharedRows) {
        if (!merged.some((p) => p.id === sp.id)) merged.push(sp);
      }
      setProjects(merged);
      if (!withQuotes) return;

      // Quotes for the same project scope (own + shared). Limit 10, newest
      // updated first, skipping quotes whose project is the public demo.
      const projectIds = merged.map((p) => p.id);
      if (projectIds.length === 0) {
        setQuotes([]);
        return;
      }
      const { data: quotesData } = await supabase
        .from("quotes")
        .select("id, title, project:projects!quotes_project_id_fkey(name)")
        .in("project_id", projectIds)
        .neq("project_id", PUBLIC_DEMO_PROJECT_ID)
        .order("updated_at", { ascending: false })
        .limit(10);
      if (cancelled || !quotesData) return;
      setQuotes(quotesData.map((q) => ({
        id: q.id,
        title: q.title,
        project_name: (q.project as { name: string } | null)?.name || null,
      })));
    })();

    return () => { cancelled = true; };
  }, [user, enabled, withQuotes]);

  return { projects, quotes };
}
