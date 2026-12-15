/**
 * Who may share the drawing as a link (beslut-fable-2026-12-14 § 3): the project's owner, or an admin invited as
 * co-owner (Carl 15 dec); never in the demo, never a link visitor or another invited member. Asks the same rule the
 * database holds the links to (user_owns_project), so the menu never offers what the database refuses.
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
      const [{ data: profile }, { data: project }, { data: owns }] = await Promise.all([
        supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle(),
        supabase.from('projects').select('project_type').eq('id', projectId).maybeSingle(),
        supabase.rpc('user_owns_project', { project_id: projectId }),
      ]);
      if (cancelled || !profile || !project || isDemoProject(project.project_type)) return;
      if (owns === true) setOwnerId(profile.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);
  return ownerId;
}
