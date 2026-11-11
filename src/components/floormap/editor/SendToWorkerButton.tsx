/**
 * "Skicka till hantverkare" on the drawing (kilen 11 nov): the drawing is sent where it is made. With no
 * tasks yet the click makes the whole job ("Arbeten enligt ritningen", no room = the whole plan on the
 * worker's link) and opens the send dialog with it picked; with tasks, the dialog lets the sender pick.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { InviteWizard } from '@/components/project/team/invite-wizard';
import { createWholeJobTask } from '@/components/project/team/invite-wizard/wholeJobTask';
import { explainNeedsAccount } from '@/lib/needsAccount';
import { PUBLIC_DEMO_PROJECT_ID } from '@/constants/publicDemo';
import { isPlannerHome } from './sync/plannerHomeEvents';

export function SendToWorkerButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [wizard, setWizard] = useState<{ taskIds: string[] } | null>(null);

  const start = async () => {
    if (isPlannerHome() || projectId === PUBLIC_DEMO_PROJECT_ID) {
      explainNeedsAccount();
      return;
    }
    setBusy(true);
    try {
      const { data: tasks, error } = await supabase
        .from('tasks')
        .select('id, room_id, status')
        .eq('project_id', projectId);
      if (error) throw error;
      if (tasks && tasks.length > 0) {
        // Picked for the sender: the whole-job tasks (no room) still open, or the only task there is.
        const open = tasks.filter((task) => task.status !== 'completed');
        const whole = open.filter((task) => !task.room_id).map((task) => task.id);
        setWizard({ taskIds: whole.length > 0 ? whole : tasks.length === 1 ? [tasks[0].id] : [] });
        return;
      }
      const task = await createWholeJobTask(projectId, t('inviteWizard.wholeJob.title', 'Arbeten enligt ritningen'));
      setWizard({ taskIds: [task.id] });
    } catch (err) {
      console.error('Send to worker failed:', err);
      toast.error(t('inviteWizard.wholeJob.failed', 'Kunde inte skapa jobbet. Försök igen.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={start}
        disabled={busy}
        title={t('floormap.sendToWorker.hint', 'Hantverkaren får en länk till ritningen och dina instruktioner, på sitt språk, utan konto')}
        data-testid="planner-send-to-worker"
      >
        <Send className="h-4 w-4" />
        <span className="hidden md:inline">{t('floormap.sendToWorker.label', 'Skicka till hantverkare')}</span>
      </Button>
      {wizard && (
        <InviteWizard
          open
          onOpenChange={(open) => !open && setWizard(null)}
          initialPersona="worker"
          skipStep1
          projectId={projectId}
          prefillWorker={{ taskIds: wizard.taskIds }}
        />
      )}
    </>
  );
}
