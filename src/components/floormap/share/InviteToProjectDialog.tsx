/**
 * "Bjud in till projektet" in the planner's share menu (Carl 17 dec): an email and one choice, Får rita or Bara
 * titta. The person gets an account, lands in the planner and sees no prices; every other choice is in Team.
 * The guest link ("Dela ritning") is the other row: no account, only looks.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { DuplicateContactError, submitDrawingInvite } from '@/components/project/team/invite-wizard/submitInvite';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Emails with a pending invitation to this project, lowercased (the duplicate check in submitInvite). */
async function pendingInvitationEmails(projectId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('project_invitations')
    .select('invited_email, email')
    .eq('project_id', projectId)
    .eq('status', 'pending');
  if (error) throw error;
  return new Set(
    (data ?? []).flatMap((row) => [row.invited_email, row.email]).filter((e): e is string => !!e).map((e) => e.trim().toLowerCase()),
  );
}

/**
 * The project's members by email, as Team lists them (display email, else the profile's). An invite to one of them is
 * refused: accepting it would overwrite their share with drawing-only access (code review 18 dec).
 */
async function memberEmails(projectId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('project_shares')
    .select('display_email, profiles:shared_with_user_id ( email )')
    .eq('project_id', projectId)
    .is('plan_link_id', null);
  if (error) throw error;
  return new Set(
    ((data ?? []) as unknown as { display_email: string | null; profiles: { email: string | null } | null }[])
      .flatMap((row) => [row.display_email, row.profiles?.email])
      .filter((e): e is string => !!e)
      .map((e) => e.trim().toLowerCase()),
  );
}

export function InviteToProjectDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [canDraw, setCanDraw] = useState(true);
  const [sending, setSending] = useState(false);
  const valid = EMAIL.test(email.trim());

  const send = async () => {
    if (!valid || sending) return;
    const address = email.trim();
    setSending(true);
    try {
      const result = await submitDrawingInvite(address, canDraw, {
        projectId,
        existingMemberEmails: await memberEmails(projectId),
        existingInvitationEmails: await pendingInvitationEmails(projectId),
      });
      if (result.emailSendFailed) toast.warning(t('floormap.planInvite.mailFailed', 'Inbjudan är sparad men mejlet gick inte iväg. Skicka den igen från Team.'));
      else toast.success(t('floormap.planInvite.sent', { email: address, defaultValue: `Inbjudan skickad till ${address}` }));
      onClose();
    } catch (error) {
      if (error instanceof DuplicateContactError && error.kind === 'active_member') {
        toast.error(t('floormap.planInvite.member', { email: address, defaultValue: `${address} är redan med i projektet. Ändra vad hen får göra under Team.` }));
      } else if (error instanceof DuplicateContactError) {
        toast.error(t('floormap.planInvite.duplicate', { email: address, defaultValue: `${address} har redan en inbjudan till projektet` }));
      } else {
        console.error('Planner invite failed:', error);
        toast.error(t('floormap.planInvite.failed', 'Inbjudan gick inte att skicka. Försök igen.'));
      }
    } finally {
      setSending(false);
    }
  };

  const choice = (value: boolean, label: string, testId: string) => (
    <button
      type="button"
      onClick={() => setCanDraw(value)}
      aria-pressed={canDraw === value}
      data-testid={testId}
      className={cn(
        'h-8 min-w-0 truncate rounded-md px-2 text-sm transition-colors',
        canDraw === value ? 'bg-background text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
    </button>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm" className="z-[90]" overlayClassName="z-[85]" data-testid="plan-invite-dialog">
        <DialogHeader>
          <DialogTitle>{t('floormap.planInvite.title', 'Bjud in till projektet')}</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Input
            type="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('floormap.planInvite.emailPlaceholder', 'namn@exempel.se')}
            aria-label={t('floormap.planInvite.emailLabel', 'E-post')}
            data-testid="plan-invite-email"
          />
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted/50 p-1" role="group">
            {choice(true, t('floormap.planInvite.canDraw', 'Får rita'), 'plan-invite-draw')}
            {choice(false, t('floormap.planInvite.viewOnly', 'Bara titta'), 'plan-invite-view')}
          </div>
          <Button type="submit" disabled={!valid || sending} className="gap-2" data-testid="plan-invite-send">
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('floormap.planInvite.send', 'Skicka inbjudan')}
          </Button>
          <button
            type="button"
            onClick={() => navigate(`/projects/${projectId}?tab=team`)}
            className="self-start text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            data-testid="plan-invite-more"
          >
            {t('floormap.planInvite.more', 'Fler val i Team')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
