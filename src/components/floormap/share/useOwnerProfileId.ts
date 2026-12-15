/**
 * Who may share the drawing as a link (beslut-fable-2026-12-14 § 3): only the project's owner; never in the demo,
 * never a link visitor or an invited member. "Dela ritning" in the share menu (ShareMenu) asks this.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PUBLIC_DEMO_PROJECT_ID } from '@/constants/publicDemo';
import { isDemoProject } from '@/services/demoProjectService';

/** The owner's profile id when the signed-in user owns this (real, non-demo) project; null otherwise. */
export function useOwnerProfileId(projectId: string): string | null {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setOwnerId(null);
    if (projectId === PUBLIC_DEMO_PROJECT_ID) return;
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      const user = session.session?.user;
      if (!user || user.is_anonymous) return;
      const [{ data: profile }, { data: project }] = await Promise.all([
        supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle(),
        supabase.from('projects').select('owner_id, project_type').eq('id', projectId).maybeSingle(),
      ]);
      if (cancelled || !profile || !project || isDemoProject(project.project_type)) return;
      if (project.owner_id === profile.id) setOwnerId(profile.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);
  return ownerId;
}
