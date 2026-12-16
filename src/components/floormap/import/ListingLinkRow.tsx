/**
 * Lägg in: "eller klistra in länken till annonsen" (BACKLOG listing-link-to-plan-2026-12-11). One field, one
 * button; what was fetched opens in the same sheet as dropped files, so nothing goes in before it is seen.
 */
import { useEffect, useState } from 'react';
import { useViewJump } from '../editor/viewJump';
import { useTranslation } from 'react-i18next';
import { Link2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListingError, linkIn, readListingLink, type ListingRead, type ListingRefusal } from './listingLink';

export function ListingLinkRow({ onRead }: { onRead: (read: ListingRead) => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<ListingRefusal | null>(null);

  const why: Record<ListingRefusal, string> = {
    bad_url: t('addSheet.linkBadUrl', 'Det där ser inte ut som en länk. Klistra in hela adressen till annonsen.'),
    refused: t('addSheet.linkRefused', 'Den sidan går inte att hämta från. Prova mäklarens egen sida, eller ta en skärmbild av planritningen och släpp den här.'),
    empty: t('addSheet.linkEmpty', 'Sidan har inga bilder som går att hämta. Ta en skärmbild av planritningen och släpp den här i stället.'),
    signin: t('addSheet.linkSignin', 'Att hämta från en länk går när du har ett konto. Utan konto: ta en skärmbild av planritningen och släpp den här.'),
    busy: t('addSheet.linkBusy', 'För många länkar på kort tid. Försök igen om en stund.'),
    failed: t('addSheet.linkFailed', 'Det gick inte att hämta sidan just nu. Försök igen, eller släpp en skärmbild av planritningen här.'),
  };

  const fetchIt = async (text: string) => {
    const url = linkIn(text);
    if (!url) return setRefusal('bad_url');
    setRefusal(null);
    setBusy(true);
    setProgress(null);
    try {
      onRead(await readListingLink(url, (done, of) => setProgress({ done, of })));
      setValue('');
    } catch (e) {
      setRefusal(e instanceof ListingError ? e.why : 'failed');
    } finally {
      setBusy(false);
    }
  };

  // A link given on Översikt: fetched as soon as Lägg in opens, as if pasted here.
  useEffect(() => {
    const link = useViewJump.getState().pendingLink;
    if (!link) return;
    useViewJump.setState({ pendingLink: null });
    setValue(link);
    void fetchIt(link);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <form
      className="flex flex-col gap-2 border-t pt-4"
      data-testid="listing-link"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void fetchIt(value);
      }}
    >
      <label htmlFor="listing-link-input" className="text-sm font-medium">
        {t('addSheet.linkLabel', 'Eller klistra in länken till mäklarens annons')}
      </label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="listing-link-input"
            type="text"
            inputMode="url"
            autoComplete="off"
            className="pl-9"
            placeholder={t('addSheet.linkPlaceholder', 'https://…')}
            value={value}
            disabled={busy}
            onChange={(e) => {
              setValue(e.target.value);
              setRefusal(null);
            }}
            onPaste={(e) => {
              // A pasted link is the whole answer: fetched at once, no second click.
              const text = e.clipboardData.getData('text');
              if (!value && linkIn(text)) {
                e.preventDefault();
                setValue(text.trim());
                void fetchIt(text);
              }
            }}
            data-testid="listing-link-input"
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy || !value.trim()} data-testid="listing-link-fetch">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('addSheet.linkFetch', 'Hämta')}
        </Button>
      </div>
      <p className={refusal ? 'text-sm text-destructive' : 'text-xs text-muted-foreground'} role={refusal ? 'alert' : undefined} data-testid="listing-link-status">
        {refusal
          ? why[refusal]
          : busy
            ? progress
              ? t('addSheet.linkFetching', 'Hämtar bilderna · {{done}} av {{of}}', progress)
              : t('addSheet.linkOpening', 'Öppnar sidan …')
            : t('addSheet.linkHint', 'Planritningen och bilderna hämtas från sidan. Du väljer vad som läggs in.')}
      </p>
    </form>
  );
}
