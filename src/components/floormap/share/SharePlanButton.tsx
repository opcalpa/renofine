/**
 * "Dela" in the planner's top bar (beslut-fable-2026-12-14 § 3): the owner's way to send the drawing as a link.
 * Only the project's owner sees it: never in the demo, never for a link visitor or an invited member.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { PUBLIC_DEMO_PROJECT_ID } from '@/constants/publicDemo';
import { isDemoProject } from '@/services/demoProjectService';
import { SharePlanDialog } from './SharePlanDialog';

/** The owner's profile id when the signed-in user owns this (real, non-demo) project; null otherwise. */
function useOwnerProfileId(projectId: string): string | null {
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

export function SharePlanButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const ownerId = useOwnerProfileId(projectId);
  const [open, setOpen] = useState(false);
  if (!ownerId) return null;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setOpen(true)}
        title={t('planShare.buttonHint')}
        aria-label={t('planShare.button')}
        data-testid="planner-share-link"
      >
        <Link2 className="h-4 w-4" />
        <span className="hidden md:inline">{t('planShare.button')}</span>
      </Button>
      {open && <SharePlanDialog projectId={projectId} ownerProfileId={ownerId} onClose={() => setOpen(false)} />}
    </>
  );
}
