/**
 * "Saknar du ett objekt?" — the library's intake from the people drawing
 * (object-library-intake-flow): what they looked for goes to the feedback
 * inbox as a suggestion, tagged so the next batch of objects starts there.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export function MissingObjectRequest({ query }: { query: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const start = () => {
    setText(query.trim());
    setOpen(true);
  };

  const send = async () => {
    const what = text.trim();
    if (!what) return;
    setSending(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.functions.invoke('send-feedback', {
      body: {
        message: `[Objektbiblioteket] Saknar: ${what}`,
        email: user?.email,
        type: 'suggestion',
        pageUrl: window.location.href,
        userAgent: navigator.userAgent,
        userId: user?.id,
      },
    });
    setSending(false);
    if (error) {
      console.error('Missing-object request failed:', error);
      toast.error(t('objectLibrary.missing.failed', 'Kunde inte skicka. Försök igen.'));
      return;
    }
    toast.success(t('objectLibrary.missing.sent', 'Tack! Vi lägger till det i biblioteket.'));
    setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" onClick={start} className="text-xs text-primary hover:underline" data-testid="library-missing-object">
        {t('objectLibrary.missing.ask', 'Saknar du ett objekt?')}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 text-left" data-testid="library-missing-form">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('objectLibrary.missing.placeholder', 'Vad saknas? Gärna mått, t.ex. "elementskydd 1 100 × 850"')}
        className="min-h-[64px] text-sm"
        autoFocus
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t('common.cancel', 'Avbryt')}
        </Button>
        <Button size="sm" onClick={send} disabled={sending || !text.trim()}>
          {t('objectLibrary.missing.send', 'Skicka')}
        </Button>
      </div>
    </div>
  );
}
