/**
 * The link visitor's line mitt nere (beslut-fable-2026-12-15-foresla-andringar § 2): it appears with her first change,
 * says that the changes live in this browser and offers Spara ändringar; once she proposed them it says the owner sees
 * them. Spara ändringar asks name and e-mail and offers two things: propose in the owner's drawing, or keep a copy.
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { becomeUserByEmail, sendReturnLink } from '@/services/guestAccount';
import { saveDemoDrawing } from '@/services/saveDemoDrawing';
import { analytics, AnalyticsEvents } from '@/lib/analytics';
import { useFloorMapStore } from '../../store';
import { guestEditsNow, useGuestProposal, writeGuestEdits } from './guestProposal';
import { sendGuestEdits } from './useGuestEdits';
import { whose } from './names';

function useOwnerWords() {
  const { t, i18n } = useTranslation();
  const ownerName = useGuestProposal((s) => s.ownerName);
  return {
    owner: ownerName ?? t('proposals.guest.theOwner', 'Ägaren'),
    ownersDrawing: ownerName
      ? t('proposals.guest.ownersDrawing', '{{whose}} ritning', { whose: whose(ownerName, i18n.language) })
      : t('proposals.guest.theOwnersDrawing', 'ägarens ritning'),
  };
}

export function GuestChangesBar() {
  const { t } = useTranslation();
  const count = useGuestProposal((s) => s.count);
  const saved = useGuestProposal((s) => s.saved);
  const rejectedOnOpen = useGuestProposal((s) => s.rejectedOnOpen);
  const { owner } = useOwnerWords();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (rejectedOnOpen > 0) toast.info(t('proposals.guest.rejectedOnOpen', '{{owner}} sa nej till {{count}} av dina ändringar. De är borta härifrån.', { owner, count: rejectedOnOpen }));
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rejectedOnOpen]);

  if (saved === 'local' && count === 0) return null;
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[44] flex justify-center">
        <div className="pointer-events-auto flex min-h-[48px] items-center gap-3 rounded-xl border border-border bg-card py-1.5 pl-4 pr-1.5 text-sm shadow-lg" data-testid="guest-changes-bar">
          {saved === 'local' ? (
            <>
              <span>
                <span className="font-medium tabular-nums">{t('proposals.guest.count', { count, defaultValue: '{{count}} ändringar' })}</span>
                <span className="text-muted-foreground"> · {t('proposals.guest.onlyHere', 'finns bara i den här webbläsaren')}</span>
              </span>
              <Button size="sm" className="h-9" onClick={() => setOpen(true)} data-testid="guest-save-changes">
                {t('proposals.guest.save', 'Spara ändringar')}
              </Button>
            </>
          ) : (
            <span className="flex items-center gap-2 py-1.5 pr-3" data-testid="guest-changes-sent">
              <Check className="h-4 w-4 text-primary" />
              {count > 0
                ? t('proposals.guest.ownerSees', { owner, count, defaultValue: 'Sparat. {{owner}} ser {{count}} ändringar' })
                : t('proposals.guest.noneLeft', 'Sparat. Inget väntar på {{owner}}.', { owner })}
            </span>
          )}
        </div>
      </div>
      <SaveChangesDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

type Busy = null | 'propose' | 'copy';

function SaveChangesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { owner, ownersDrawing } = useOwnerWords();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [hasAccount, setHasAccount] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLinkSentTo(null);
    void supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setHasAccount(!!user && !user.is_anonymous);
      if (user?.email && !user.is_anonymous) setEmail(user.email);
    });
  }, [open]);

  const emailOk = hasAccount || /^\S+@\S+\.\S+$/.test(email.trim());

  /** An account for her, or the reason there is none: an address that already has one gets its sign-in link. */
  const account = async (): Promise<boolean> => {
    if (hasAccount) return true;
    const answer = await becomeUserByEmail(email.trim());
    if (answer.status === 'user') {
      if (name.trim()) await supabase.from('profiles').update({ name: name.trim() }).eq('id', answer.profileId);
      // The way back to these changes from any device.
      void sendReturnLink(email.trim(), window.location.pathname);
      return true;
    }
    if (answer.status === 'email-taken') {
      await sendReturnLink(email.trim(), window.location.pathname);
      setLinkSentTo(email.trim());
      return false;
    }
    toast.error(t('proposals.guest.accountFailed', 'Det gick inte att spara just nu. Försök igen om en stund.'));
    return false;
  };

  const propose = async () => {
    setBusy('propose');
    try {
      if (!(await account())) return;
      const g = useGuestProposal.getState();
      if (!g.planId) return;
      const author = name.trim() || t('proposals.guest.someone', 'Någon');
      const { edits, count } = guestEditsNow(g.baseline, useFloorMapStore.getState().shapes.filter((s) => !s.planId || s.planId === g.planId));
      // Only what reached the owner is said to be with the owner; a failed save stays in this browser.
      if (!(await sendGuestEdits(g.planId, edits, author))) return;
      writeGuestEdits(g.planId, edits, author);
      g.set({ saved: 'proposed', author, count });
      analytics.capture(AnalyticsEvents.PLAN_LINK_PROPOSED, { changes: count });
      onOpenChange(false);
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    setBusy('copy');
    try {
      const g = useGuestProposal.getState();
      if (!hasAccount && !emailOk) return;
      const shapes = useFloorMapStore.getState().shapes.filter((s) => s.type !== 'image' && (!s.planId || s.planId === g.planId));
      const projectName = t('proposals.guest.copyName', '{{drawing}} (min kopia)', { drawing: ownersDrawing });
      const result = await saveDemoDrawing(email.trim(), shapes, projectName);
      if (result.status === 'email-taken') {
        await sendReturnLink(email.trim(), window.location.pathname);
        setLinkSentTo(email.trim());
        return;
      }
      if (result.status === 'failed') {
        toast.error(t('proposals.guest.accountFailed', 'Det gick inte att spara just nu. Försök igen om en stund.'));
        return;
      }
      if (name.trim()) {
        const { data } = await supabase.auth.getUser();
        if (data.user) await supabase.from('profiles').update({ name: name.trim() }).eq('user_id', data.user.id).eq('name', '');
      }
      analytics.capture(AnalyticsEvents.PLAN_LINK_COPIED, {});
      onOpenChange(false);
      navigate(`/projects/${result.projectId}?tab=spaceplanner&subtab=floorplan`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent size="sm" data-testid="guest-save-dialog">
        <DialogHeader>
          <DialogTitle>{t('proposals.guest.dialogTitle', 'Spara dina ändringar')}</DialogTitle>
          {!hasAccount && <DialogDescription>{t('proposals.guest.dialogBody', 'Du får ett konto på adressen. Inget lösenord behövs.')}</DialogDescription>}
        </DialogHeader>
        {linkSentTo ? (
          <p className="text-sm leading-relaxed" data-testid="guest-save-link-sent">
            {t('proposals.guest.emailTaken', '{{email}} har redan ett konto. Vi har mejlat en länk dit: öppna den, så finns dina ändringar kvar.', { email: linkSentTo })}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 text-sm">
              <label className="flex flex-col gap-1.5">
                {t('proposals.guest.name', 'Namn')}
                <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" data-testid="guest-save-name" />
              </label>
              {!hasAccount && (
                <label className="flex flex-col gap-1.5">
                  {t('proposals.guest.email', 'E-post')}
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="din@epost.se" autoComplete="email" data-testid="guest-save-email" />
                </label>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Button className="h-11" disabled={!emailOk || !!busy} onClick={() => void propose()} data-testid="guest-save-propose">
                {busy === 'propose' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('proposals.guest.propose', 'Föreslå i {{drawing}}', { drawing: ownersDrawing })}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{t('proposals.guest.proposeHint', '{{owner}} godkänner dem en i taget.', { owner })}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Button variant="secondary" className="h-11" disabled={!emailOk || !!busy} onClick={() => void copy()} data-testid="guest-save-copy">
                {busy === 'copy' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('proposals.guest.copy', 'Spara egen kopia')}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{t('proposals.guest.copyHint', 'Bara du ser den.')}</p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** On a phone the link shows the drawing; this is the one line that says where it is changed. */
export function GuestPhoneHint() {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <Popover onOpenChange={() => setCopied(false)}>
      <PopoverTrigger asChild>
        <button type="button" className="h-9 shrink-0 px-2 text-xs text-muted-foreground" data-testid="guest-phone-hint">
          {t('proposals.guest.onComputer', 'Ändra på datorn')}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="z-[80] w-72">
        <p className="text-sm font-medium">{t('proposals.guest.onComputerTitle', 'Öppna länken på datorn')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('proposals.guest.onComputerBody', 'Där kan du flytta, ta bort och lägga till.')}</p>
        <Button
          className="mt-3 w-full"
          onClick={() => {
            void navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true));
          }}
          data-testid="guest-phone-copy"
        >
          {copied ? t('proposals.guest.copied', 'Kopierad ✓') : t('proposals.guest.copyLink', 'Kopiera länken')}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
