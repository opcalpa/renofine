/**
 * A button pressed without an account (the example project, a signed-out tab) says why nothing
 * happened, instead of returning in silence: "+ Arbete" in the demo left the text in the field and
 * did nothing (blind review 22 okt). For actions a person takes, never for loading on mount.
 */
import i18n from '@/i18n/config';
import { toast } from 'sonner';

export function explainNeedsAccount(): void {
  toast.info(
    i18n.t('needsAccount.title', 'Exemplet går inte att ändra') as string,
    {
      id: 'needs-account',
      description: i18n.t('needsAccount.body', 'Skapa ett kostnadsfritt konto och gör samma sak i ett eget projekt.') as string,
      action: {
        label: i18n.t('needsAccount.cta', 'Skapa konto') as string,
        onClick: () => window.location.assign('/auth?reason=account'),
      },
    }
  );
}
